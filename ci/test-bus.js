'use strict';
// Boîte aux lettres côté Food Lab, sans réseau. Lancer depuis la racine : node ci/test-bus.js
const assert = require('assert');
const M = require('../mailbox');
const F = require('../foodbus');
const { fakeGitHub } = require('./fakegithub');

const TOKEN = 'github_pat_' + 'A'.repeat(30);
let n = 0;
const check = async (label, fn) => {
  n++;
  await fn();
  console.log('OK   ', label);
};
const sess = (id, when, state, sport, extra = {}) => ({
  schema_version: '0.1',
  record_id: id,
  profile_id: 'p',
  occurred_at: when,
  updated_at: when,
  timezone: 'Europe/Paris',
  revision: 1,
  category: 'activity.session',
  source_app: 'athlete_performance',
  state,
  provenance: 'reported',
  uncertainty: null,
  payload: { sport, duration: 90, intensity: 6 },
  units: { duration: 'min', intensity: 'RPE_0_10' },
  ...extra,
});
const PLAN = { 2: { act: 'basket', h: '20:30' }, 5: { act: 'basket', h: '20:30' } }; // mardi, vendredi
const TODAY = '2026-12-19'; // samedi
const sport = {
  source_app: 'athlete_performance',
  destination: 'sleep_lab',
  records: [
    sess('a', '2026-12-15T20:30:00+01:00', 'planned', 'basketball'), // mardi
    sess('b', '2026-12-15T20:35:00+01:00', 'actual', 'basketball'), // fait
    sess('c', '2026-12-18T20:30:00+01:00', 'planned', 'basketball'), // vendredi, pas fait → sauté
    sess('d', '2026-12-20T10:00:00+01:00', 'planned', 'match'), // dimanche, hors planning → rattrapage
    sess('e', '2026-12-22T20:30:00+01:00', 'cancelled', 'basketball'), // mardi prochain annulé
    sess('f', '2026-12-19T18:00:00+01:00', 'actual', 'recovery'), // récupération : ignorée
    sess('g', '2026-11-01T20:30:00+01:00', 'actual', 'basketball'), // trop ancien
  ],
};
const night = (date, payload, revision = 1) => ({
  category: 'sleep.summary',
  source_app: 'sleep_lab',
  occurred_at: date + 'T07:30:00+01:00',
  revision,
  payload: { duration: 450, quality: 3, energy: 3, fatigue: 3, recovery: 'endormissement 20 min', ...payload },
});

(async () => {
  await check('Clé GitHub : format reconnu', () => {
    assert.ok(M.checkToken(TOKEN));
    assert.ok(M.checkToken('ghp_' + 'b'.repeat(36)));
    assert.ok(!M.checkToken('sk-ant-123'));
    assert.ok(!M.checkToken(''));
  });
  await check('Boîte : créée en secret au premier usage, puis retrouvée sans doublon', async () => {
    const gh = fakeGitHub(TOKEN);
    const a = await M.readAll(gh.fetch, TOKEN, null);
    assert.strictEqual(gh.gists.size, 1);
    const g = [...gh.gists.values()][0];
    assert.strictEqual(g.public, false);
    assert.strictEqual(g.description, M.MARK);
    const b = await M.readAll(gh.fetch, TOKEN, null);
    assert.strictEqual(b.id, a.id);
    assert.strictEqual(gh.gists.size, 1);
    assert.strictEqual(b.athlete_performance, null);
  });
  await check('Boîte : chaque appli écrit seulement son fichier', async () => {
    const gh = fakeGitHub(TOKEN);
    const { id } = await M.readAll(gh.fetch, TOKEN, null);
    await M.write(gh.fetch, TOKEN, id, 'athlete_performance', sport);
    await M.write(gh.fetch, TOKEN, id, 'sleep_lab', { source_app: 'sleep_lab', records: [] });
    const r = await M.readAll(gh.fetch, TOKEN, id);
    assert.deepStrictEqual(r.athlete_performance, sport);
    assert.deepStrictEqual(r.sleep_lab.records, []);
    assert.ok(gh.calls.every((c) => !c.startsWith('DELETE')));
  });
  await check('Boîte : clé refusée → message clair', async () => {
    const gh = fakeGitHub(TOKEN);
    await assert.rejects(M.readAll(gh.fetch, 'ghp_' + 'x'.repeat(36), null), (e) => e.code === 'auth');
    await assert.rejects(
      M.readAll(async () => {
        throw Error('offline');
      }, TOKEN, null),
      (e) => e.code === 'network',
    );
  });
  await check('Heure de Paris, hiver et été', () => {
    assert.deepStrictEqual(F.paris('2026-12-15T19:35:00Z'), { date: '2026-12-15', time: '20:35' });
    assert.deepStrictEqual(F.paris('2026-07-01T22:30:00Z'), { date: '2026-07-02', time: '00:30' });
  });
  await check('Séances AP → statuts Food Lab (fait, sauté, rattrapage, annulé)', () => {
    const d = F.sportDays(sport, TODAY, PLAN);
    assert.deepStrictEqual(d['2026-12-15'], { st: 'fait', act: 'basket', h: '20:35' });
    assert.deepStrictEqual(d['2026-12-18'], { st: 'saute', act: 'basket', h: '20:30' });
    assert.deepStrictEqual(d['2026-12-20'], { st: 'rattrapage', act: 'match', h: '10:00' });
    assert.deepStrictEqual(d['2026-12-22'], { st: 'annule', act: 'basket', h: '20:30' });
    assert.strictEqual(d['2026-12-19'], undefined);
    assert.strictEqual(d['2026-11-01'], undefined);
  });
  await check('Saisie manuelle jamais remplacée ; jours de la boîte mis à jour', () => {
    const manual = { '2026-12-18': { st: 'fait', act: 'basket', h: '20:30', upd: 'x' } };
    const r = F.applySport(manual, PLAN, sport, TODAY, 'T');
    assert.deepStrictEqual(r.days['2026-12-18'], manual['2026-12-18']);
    assert.strictEqual(r.days['2026-12-15'].src, 'ap');
    assert.ok(!r.changed.includes('2026-12-18'));
    const again = F.applySport(r.days, PLAN, sport, TODAY, 'T2');
    assert.deepStrictEqual(again.changed, []);
  });
  await check('Séance supprimée dans AP : le jour rempli par la boîte se libère', () => {
    const r = F.applySport({}, PLAN, sport, TODAY, 'T');
    const less = { ...sport, records: sport.records.filter((x) => x.record_id !== 'e') };
    const r2 = F.applySport(r.days, PLAN, less, TODAY, 'T');
    assert.strictEqual(r2.days['2026-12-22'], undefined);
    assert.ok(r2.changed.includes('2026-12-22'));
  });
  await check('Fichier absent ou étranger : rien ne change', () => {
    const days = { k: { st: 'fait' } };
    assert.strictEqual(F.applySport(days, PLAN, null, TODAY, 'T').days, days);
    assert.strictEqual(F.applySport(days, PLAN, { source_app: 'autre', records: [] }, TODAY, 'T').days, days);
  });
  await check('Nuit difficile détectée et consigne ajoutée aux recettes', () => {
    const file = { source_app: 'sleep_lab', records: [night('2026-12-18', {}), night(TODAY, { duration: 320, quality: 2 })] };
    const n = F.lastNight(file, TODAY);
    assert.strictEqual(n.bad, true);
    assert.deepStrictEqual(n.reasons, ['moins de 6 h de sommeil', 'qualité 2/5']);
    assert.match(F.sleepRule(n), /NUIT DIFFICILE/);
    const ok = F.lastNight({ source_app: 'sleep_lab', records: [night(TODAY, { recovery: 'endormissement 70 min' })] }, TODAY);
    assert.deepStrictEqual(ok.reasons, ['plus d’1 h pour s’endormir']);
    assert.strictEqual(F.sleepRule({ bad: false }), '');
    assert.strictEqual(F.lastNight(file, '2026-12-25'), null);
  });
  const fd = (date, x = {}) => ({ date, time: '20:30', act: 'basket', kind: 'Collectif', state: 'planned', minutes: 90, rpe: 6, load: 540, ...x });
  const withFood = (days, pauses = [], records = sport.records) => ({ ...sport, records, food: { v: 1, pauses, days } });
  await check('Bloc « food » prioritaire ; absent ou autre version : records comme avant', () => {
    assert.deepStrictEqual(F.sportDays(withFood([fd('2026-12-22')], [], []), TODAY, PLAN), { '2026-12-22': { st: 'prevu', act: 'basket', h: '20:30' } });
    const before = F.sportDays(sport, TODAY, PLAN);
    for (const food of [null, 'x', { v: 2, days: [] }, { v: 1 }]) assert.deepStrictEqual(F.sportDays({ ...sport, food }, TODAY, PLAN), before);
    assert.strictEqual(F.sportDays(withFood([]), TODAY, PLAN)['2026-12-22'].st, 'annule'); // annulation toujours lue
  });
  await check('Séance sans heure : jamais midi, dans les deux formats', () => {
    assert.strictEqual(F.sportDays(withFood([fd(TODAY, { time: null, act: 'perso' })], [], []), TODAY, PLAN)[TODAY].h, '');
    const r = [sess('h', TODAY + 'T12:00:00+01:00', 'planned', 'strength', { uncertainty: 'time_unknown' })];
    assert.strictEqual(F.sportDays({ ...sport, records: r }, TODAY, PLAN)[TODAY].h, '');
  });
  await check('Pause basket : pas de basket supposé, séance faite, perso et saisie à la main gardés', () => {
    const p = [{ start: '2026-12-20', end: '2027-01-03' }];
    const f = withFood([fd('2026-12-22'), fd('2026-12-23', { act: 'perso' }), fd('2026-12-20', { act: 'basket', state: 'actual' })], p, []);
    const d = F.sportDays(f, TODAY, PLAN);
    assert.strictEqual(d['2026-12-22'], undefined);
    assert.strictEqual(d['2026-12-23'].act, 'perso');
    assert.strictEqual(d['2026-12-20'].st, 'fait');
    assert.ok(F.inPause(p, '2027-01-03') && !F.inPause(p, '2027-01-04') && !F.inPause(undefined, TODAY));
    const hand = { '2026-12-22': { st: 'rattrapage', act: 'basket', h: '19:00' } };
    assert.deepStrictEqual(F.applySport(hand, PLAN, f, TODAY, 'T').days['2026-12-22'], hand['2026-12-22']);
  });
  await check('Données douteuses écartées sans casser', () => {
    const bad = [null, 3, fd('2026-13-40'), fd('2026-12-22', { act: 'danse' }), fd('2026-12-22', { state: 'x' }), fd('2027-03-01'), fd('2026-12-22', { act: 'perso', kind: 'Récupération' })];
    const i = F.sportInfo(withFood(bad, [null, { start: 'x', end: 'y' }, { start: '2026-12-30', end: '2026-12-01' }], []), TODAY);
    assert.deepStrictEqual(i, { src: 'food', pauses: [], days: {} });
    const j = F.sportInfo(withFood([fd(TODAY, { time: '25:99', minutes: '90', rpe: 99, load: -5 })], [], []), TODAY).days[TODAY];
    assert.deepStrictEqual([j.min, j.load, j.inc], [null, 0, 1]);
    assert.strictEqual(F.sportInfo({ source_app: 'autre', food: { v: 1, days: [] } }, TODAY), null);
  });
  await check('Charge : durée × difficulté, mots simples, inconnue jamais inventée', () => {
    const l = (x) => F.dayLoad('basket', F.sportInfo(withFood([fd(TODAY, x)], [], []), TODAY).days[TODAY]);
    assert.deepStrictEqual([l({}).lvl, l({}).min, l({}).plan], ['grosse', 90, true]);
    assert.strictEqual(l({ rpe: 4, load: 360 }).lvl, 'moyenne');
    assert.strictEqual(l({ minutes: 30, rpe: 4, load: 120 }).lvl, 'légère');
    assert.strictEqual(l({ rpe: null, load: null }).lvl, 'inconnue');
    assert.strictEqual(F.dayLoad('repos', null).lvl, 'repos');
    assert.strictEqual(F.dayLoad('basket', null).lvl, 'inconnue');
    const old = F.sportInfo(sport, TODAY); // ancienne appli Sport : charge tirée de records
    assert.strictEqual(old.days['2026-12-15'].load, 540);
    assert.strictEqual(old.days['2026-12-18'], undefined); // prévue mais pas faite
  });
  await check('7 jours et consigne : qualitative, sans calories', () => {
    const g = { lvl: 'grosse', load: 540, min: 90 }, u = { lvl: 'inconnue', load: 0, min: null }, r = { lvl: 'repos', load: 0, min: null };
    assert.strictEqual(F.weekLoad([r, r]).lvl, 'repos');
    assert.strictEqual(F.weekLoad([u, r]).lvl, 'inconnue');
    assert.deepStrictEqual(F.weekLoad([g, g, u]), { lvl: 'moyenne', n: 3, part: true });
    assert.strictEqual(F.weekLoad([g, g, g, g]).lvl, 'grosse');
    const t = F.loadRule(g, F.weekLoad([g, u]), r);
    assert.match(t, /aujourd'hui grosse \(90 min\).*au moins légère.*riche en féculents/);
    assert.match(F.loadRule(r, F.weekLoad([r]), r), /repos.*plus léger/);
    assert.match(F.loadRule(u, F.weekLoad([u]), r), /inconnue.*ne l’invente pas/);
    assert.ok(!/calorie|kcal/i.test(t));
  });
  await check('Perso fait le matin, basket prévu le soir : le soir compte encore', () => {
    const f = withFood([fd(TODAY, { act: 'perso', state: 'actual', time: '10:00', minutes: 30, rpe: 4, load: 120 }), fd(TODAY)], [], []);
    assert.deepStrictEqual(F.sportDays(f, TODAY, PLAN)[TODAY], { st: 'rattrapage', act: 'basket', h: '20:30' });
    assert.strictEqual(F.sportInfo(f, TODAY).days[TODAY].load, 660);
  });
  console.log('\n' + n + ' contrôles réussis.');
})().catch((e) => {
  console.error('ÉCHEC', e);
  process.exit(1);
});
