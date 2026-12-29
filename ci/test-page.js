'use strict';
// Essai de la vraie page en taille iPhone : données fictives, réseau extérieur coupé ou simulé.
// Demande Playwright et Chromium : node ci/test-page.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium, devices } = require('playwright');
const { MARK } = require('../mailbox');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/json', '.png': 'image/png' };
const item = (id, n, zone, lvl, qty = '', x = {}) => ({ id, n, zone, lvl, qty, d: '', p: false, note: '', upd: '2027-01-01T00:00:00Z', ...x });
const day = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let n = 0;
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
    fs.readFile(f, (e, b) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }).end(b)));
  }).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const base = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const outside = [], prompts = [], errors = [];
  let answer = null, gist = null;
  async function open(data) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    await ctx.addInitScript((d) => { if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(d)) localStorage.setItem('fl-' + k, typeof v === 'string' ? v : JSON.stringify(v)); }, data);
    await ctx.route((u) => !u.href.startsWith(base), (r) => {
      const u = r.request().url();
      if (/^(data|blob):/.test(u)) return r.continue();
      outside.push({ u, body: r.request().postData(), h: r.request().headers() });
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (u.includes('api.anthropic.com')) {
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': '*' } });
        prompts.push(r.request().postData());
        return r.fulfill({ headers: cors, json: { id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(typeof answer === 'function' ? answer(r.request().postData()) : answer) }], usage: { input_tokens: 1, output_tokens: 1 } } });
      }
      if (gist && u.includes('api.github.com')) {
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': '*', 'access-control-allow-headers': 'authorization,accept,x-github-api-version' } });
        const g = { id: 'g1', public: false, description: MARK, files: { 'sport.json': { content: JSON.stringify(gist) } } };
        return r.fulfill({ headers: cors, json: /gists\/g1/.test(u) ? g : [g] });
      }
      return r.abort();
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base);
    return page;
  }
  const shot = (p, name) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true });
  // Vue réelle de l'écran (sans pleine page), placée sur l'élément voulu.
  const view = async (p, name, sel) => { if (!process.env.SHOTS) return; await p.evaluate((s) => { document.querySelector('#toast').classList.remove('on'); const e = document.querySelector(s); scrollTo(0, e.getBoundingClientRect().top + scrollY - 12); }, sel); await p.waitForTimeout(400); await p.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
  const read = (p, k) => p.evaluate((x) => JSON.parse(localStorage.getItem('fl-' + x)), k);
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const go = async (p, t) => { await p.click('#t-' + t); await p.waitForSelector('#v-' + t + ':not([hidden])'); };
  const check = async (label, fn) => { n++; await fn(); console.log('OK   ', label); };
  // Stock au format de la v1.9 : aucun nouveau champ.
  const stock = [
    item('riz', 'Riz', 'plac', 'ok', '1 kg'), item('poulet', 'Poulet', 'frigo', 'ok', '400 g', { d: day(1) }),
    item('mais', 'Maïs', 'plac', 'ok'), item('semoule', 'Semoule', 'plac', 'ok'), item('miel', 'Miel', 'plac', 'ok'), item('soja', 'Sauce soja', 'plac', 'ok'),
    item('skyr', 'Skyr', 'frigo', 'ok', '450 g', { d: day(5) }), item('glace', 'Pain congelé', 'congel', 'ok', '', { d: day(-3) }),
  ];
  const key = 'sk-ant-factice';
  try {
    let p = await open({ stock, key, planning: {} });
    await check('Données de la v1.9 lues telles quelles, alerte de date, congélateur ignoré', async () => {
      const t = await p.textContent('#alerts');
      assert.match(t, /À finir vite.*Poulet \(demain\)/s);
      assert.ok(!t.includes('Pain congelé') && !t.includes('Skyr (5 j)'));
      assert.deepStrictEqual(await read(p, 'stock'), stock);
      assert.ok((await wide(p)) <= 0);
      await shot(p, '1-cuisiner');
    });
    await check('Délai d’alerte réglable, puis « C’est fini »', async () => {
      await go(p, 'reglages'); await p.selectOption('#dlcSel', '7'); await go(p, 'cuisiner');
      assert.match(await p.textContent('#alerts'), /Skyr \(5 j\)/);
      await p.click('#alerts [data-out=fini][data-oid=skyr]');
      assert.strictEqual((await read(p, 'stock')).find((s) => s.id === 'skyr').lvl, 'none');
    });
    await check('Carnet : recettes faisables et manquants ajoutés aux courses', async () => {
      await p.click('#carnet summary');
      assert.match(await p.textContent('#carnet .ci'), /Poulet laqué soja-miel, maïs et semoule.*Tout est en stock/s);
      await p.click('#carnet [data-cb] >> nth=0');
      assert.ok((await read(p, 'courses')).length > 0);
      assert.ok((await wide(p)) <= 0);
    });
    await check('Séance : jour réglable, invitation à choisir avant les courses', async () => {
      await go(p, 'courses'); await p.click('a[href="#prep"]');
      const d = String((new Date().getDay() + 1) % 7);
      await p.selectOption('#sessD', d); assert.strictEqual(await read(p, 'prepJour'), +d);
      await go(p, 'cuisiner'); assert.match(await p.textContent('#alerts'), /Choisis tes petits-déj et goûters de la semaine.*Préparation demain/s);
      for (const x of ['Beurre', 'Farine']) { await go(p, 'courses'); await p.fill('#ca-n', x); await p.click('#cadd button'); }
    });
    await check('Liste par rayon du drive', async () => {
      await go(p, 'courses');
      const r = await p.locator('#clist h3.ray').allTextContents();
      assert.ok(r.some((x) => x.startsWith('Crémerie et œufs')) && r.some((x) => x.startsWith('Épicerie sucrée')), r.join());
      assert.ok((await wide(p)) <= 0);
      await shot(p, '2-courses');
    });
    await check('Infos personnelles : absentes du code public, collées puis gardées sur le téléphone', async () => {
      const src = ['app.js', 'index.html', 'foodbus.js', 'stocklib.js', 'menulib.js', 'maisonlib.js', 'foyerlib.js', 'mailbox.js', 'README.md'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
      assert.ok(!/[ÀA] \d+(,\d+)?\/10/i.test(src) && !/\d{5} |\brue d/i.test(src.replace(/https?:\S+/g, '')), 'note ou adresse dans le code');
      const before = await read(p, 'stock');
      await go(p, 'reglages');
      await p.fill('#impTxt', JSON.stringify({ app: 'foodlab', profil: { a: 'Alix', b: 'Sam<b>', sport: 'nageuse', gouts: 'Alix aime le citron.', avis: { F01: 'Alix 8/10.', X99: 'inconnu' } }, mags: 'Drive Test — tout\nVrac Test — vrac et épices\nCacao Test — grué de cacao', planning: { 3: { act: 'perso', h: '19:00' }, 9: { act: 'x' } } }));
      await p.click('#impBtn');
      assert.deepStrictEqual(await read(p, 'stock'), before);
      assert.deepStrictEqual(await read(p, 'profil'), { a: 'Alix', b: 'Sam<b>', sport: 'nageuse', gouts: 'Alix aime le citron.', avis: { F01: 'Alix 8/10.' } });
      assert.deepStrictEqual(await read(p, 'planning'), { 3: { act: 'perso', h: '19:00' } });
      assert.strictEqual(await p.inputValue('#pfA'), 'Alix');
      assert.match(await p.textContent('#pfN'), /1 avis/);
      assert.ok((await wide(p)) <= 0);
      await shot(p, '6-prenoms');
      await go(p, 'courses');
      await go(p, 'cuisiner');
      assert.match(await p.textContent('#who'), /Alix et Sam<b>/);
      answer = { recettes: [] };
      await p.click('#go'); await p.waitForFunction(() => !document.querySelector('#go').disabled);
      const q = JSON.parse(prompts.at(-1)).messages[0].content;
      assert.match(q, /ACTIVITÉ SPORTIVE DE ALIX \(nageuse\)/);
      assert.match(q, /PROFILS : Alix aime le citron\./);
      assert.match(q, /F01 Boulettes[^\n]* — Alix 8\/10\./);
      prompts.length = 0;
    });
    // ---------- Ma semaine : choisir, acheter, réserver, préparer
    const wk = (titre, ...ing) => ({ titre, pourquoi: 'x', temps_min: 60, jour: 'Réchauffer 5 min.', ingredients: ing.map(([nom, quantite]) => ({ nom, quantite })) });
    p = await open({ stock: [...stock, item('ging', 'Gingembre', 'fl', 'ok', '30 g'), item('oeufs', 'Œufs', 'frigo', 'ok', '12'), item('beurre', 'Beurre', 'frigo', 'ok', '')], key, planning: {}, prepJour: new Date().getDay() });
    await check('Ma semaine : 3 choix, un choisi, ses courses ajoutées, changement d’avis sans trace', async () => {
      await p.click('#alerts [data-sem]'); await p.waitForSelector('#v-prep:not([hidden])');
      answer = { choix: [wk('Muffins au gingembre', ['Gingembre', '28 g'], ['Œufs', '6'], ['Farine T80', '560 g'], ['Beurre', '70 g'], ['Skyr', '400 g']), wk('Pancakes', ['Œufs', '4']), wk('Granola', ['Flocons d’avoine', '500 g'])] };
      await p.click('[data-sask=pdj]'); await p.waitForSelector('.prop[data-spick]');
      assert.strictEqual(await p.locator('.prop[data-spick]').count(), 3); assert.match(JSON.parse(prompts.at(-1)).messages[0].content, /exactement 3 choix de PETITS-DÉJEUNERS.*soit 7 portions/s);
      assert.match(await p.textContent('.prop[data-spick="0"]'), /1 article à acheter.*Farine T80/s); assert.match(await p.textContent('.prop[data-spick="1"]'), /tu as déjà tout/);
      await view(p, '28-semaine-choix', '#v-prep'); assert.ok((await wide(p)) <= 0);
      await p.click('.prop[data-spick="0"]'); assert.deepStrictEqual((await read(p, 'courses')).map((c) => [c.n, c.qty]), [['Farine T80', '1 paquet de 1 kg']]);
      await p.click('[data-schg=pdj]'); assert.deepStrictEqual(await read(p, 'courses'), []);
      await p.click('[data-sask=pdj]'); await p.waitForSelector('.prop[data-spick]'); await p.click('.prop[data-spick="0"]');
    });
    await check('Réserve à la quantité près : gingembre interdit aux repas, œufs en partie libres, beurre pas bloqué', async () => {
      await go(p, 'cuisiner'); await p.evaluate(() => document.querySelector('#opts').open = true); await p.click('[data-meal=diner]');
      const f = (titre, ...ingredients_stock) => ({ titre, duree_min: 20, pourquoi: 'x', ingredients_stock, manque: [], a_part: '', fiche: '' });
      answer = { recettes: [f('Poulet au gingembre', 'Poulet', 'Gingembre'), f('Omelette au poulet', 'Poulet', 'Œufs', 'Sel'), f('Riz sauté', 'Riz')] }; prompts.length = 0;
      await p.click('#go'); await p.waitForSelector('.prop');
      assert.deepStrictEqual(await p.locator('#props .prop h3').allTextContents(), ['Omelette au poulet', 'Riz sauté']); // il manque quelque chose : jamais proposé
      assert.strictEqual(prompts.length, 2); const q = JSON.parse(prompts.at(-1)).messages[0].content;
      assert.match(q, /REFUSÉES car il manque quelque chose : Poulet au gingembre \(Gingembre\)/);
      const av = q.split('STOCK DISPONIBLE')[1].split('À VÉRIFIER')[0];
      assert.ok(!/Gingembre/.test(av)); assert.match(q, /RÉSERVÉS AUX PRÉPARATIONS[^\n]*Gingembre/); assert.match(av, /Œufs[^\n]*utilise au plus 6/); assert.match(av, /Beurre[^\n]*très petites quantités/);
      answer = { titre: 'Omelette', portions: '1', duree: '20 min', ingredients: [{ nom: 'Œufs', quantite: '9', stock: 'oui' }, { nom: 'Gingembre', quantite: '5 g', stock: 'oui' }], a_part: [], etapes: ['a'], conseil_activite: '', astuce: '', conservation: '' };
      await p.click('#props .prop >> nth=0'); await p.waitForSelector('.recipe ul');
      assert.match(await p.textContent('.recipe ul'), /9 Œufs \(max 6 : le reste est réservé.*Gingembre \(réservé petits-déj/s);
      await go(p, 'stock'); assert.match(await p.textContent('[data-id=oeufs]'), /en partie réservé.*libre : 6/s);
      await p.click('[data-id=ging] [data-act=edit]'); await p.click('[data-id=ging] [data-act=res]'); assert.strictEqual((await read(p, 'stock')).find((s) => s.id === 'ging').r, false);
    });
    await check('Jour de la séance : étapes, stock baissé, semaine prête, réserve levée', async () => {
      await go(p, 'courses'); await p.click('#clist .ci input'); await p.click('#clist [data-act=tostock]');
      await go(p, 'cuisiner'); assert.match(await p.textContent('#alerts'), /C’est le jour : Muffins au gingembre/);
      await p.click('#alerts .ready [data-sem]'); answer = { temps: '1 h', materiel: 'mini-four', etapes: [{ titre: 'Mélanger', texte: 'Tout.' }, { titre: 'Cuire', texte: '20 min.' }] };
      await p.click('[data-srun=pdj]'); await p.waitForSelector('#v-prep [data-st]'); assert.ok(await p.isDisabled('[data-sfin]'));
      await p.click('#st-pdj0'); await p.click('#st-pdj1'); await view(p, '29-semaine-etapes', '#v-prep'); await p.click('[data-sfin]');
      await p.waitForSelector('#v-prep .use'); assert.ok((await wide(p)) <= 0); await p.click('#v-prep [data-uok]'); await p.waitForFunction(() => /440 g/.test(localStorage.getItem('fl-stock')) && !document.querySelector('#v-prep .use, #v-prep .wait'));
      const s = Object.fromEntries((await read(p, 'stock')).map((x) => [x.id, x.qty])); assert.deepStrictEqual([s.oeufs, s.skyr, s['farine-t80']], ['6', '50 g', '440 g']);
      const w = await read(p, 'semaine'); assert.deepStrictEqual([w.pdj.next, w.pdj.lot.titre, w.pdj.lot.j, w.hist], [null, 'Muffins au gingembre', 7, ['Muffins au gingembre']]);
      assert.match(await p.textContent('#v-prep'), /En ce moment · encore 7 jours/); await go(p, 'stock'); assert.ok(!/réservé/.test(await p.textContent('[data-id=oeufs]')));
    });
    await check('Menu avec le stock, manquants contrôlés avant le drive', async () => {
      await go(p, 'courses'); await p.click('[data-ps]');
      const g = (nom, en_stock) => ({ nom, quantite: '100 g', rayon: 'Frais', en_stock, magasin: '', conseil: '' });
      answer = { repas: [{ jour: 'lundi', moment: 'Dîner', titre: 'Riz au poulet', pourquoi: '', ingredients: [g('Riz', 'oui'), g('Poulet', 'oui'), g('Crème fraîche', 'non')] }, { jour: 'mardi', moment: 'Dîner', titre: 'Riz au miel', pourquoi: '', ingredients: [g('Riz', 'oui'), g('Miel', 'oui')] }] };
      await p.click('#cprep'); await p.waitForFunction(() => /Crème fraîche/.test(document.querySelector('#clist').textContent));
      assert.match(JSON.parse(prompts.at(-1)).messages[0].content, /MENU AVEC LE STOCK/);
      assert.ok(!/Riz au poulet|Riz au miel/.test(await p.textContent('#v-courses')) && !/Riz au/.test(await p.textContent('#v-stock'))); // v2.5 : plus de menu ici
      assert.strictEqual((await read(p, 'plan')).items.length, 2);
      assert.strictEqual(prompts.filter((x) => x.includes('MENU DÉJÀ PROPOSÉ')).length, 1);
      await p.click('#clist .ci:has-text("Crème fraîche") [data-act=rm]'); assert.match(await p.textContent('#plan'), /Il manque encore.*Crème fraîche/s);
      await p.click('#plan [data-act=drive]');
      assert.ok((await read(p, 'courses')).some((c) => c.n === 'Crème fraîche'));
      await shot(p, '4-menu');
    });
    // ---------- v2.2 : données fictives (Alix et Sam)
    const profil = { a: 'Alix', b: 'Sam', sport: '', gouts: '', avis: {} };
    const last = () => JSON.parse(prompts.at(-1)).messages[0].content;
    const oldMeals = [...Array(20)].map((_, i) => ({ rid: 'o' + i, t: '2026-12-01T10:00:00Z', titre: 'Plat ancien ' + i, repas: 'diner', activite: 'repos', h: '', note: i === 19 ? 9 : i === 18 ? 2 : null }));
    const spices = [item('paprika', 'Paprika', 'plac', 'low', '20 g'), item('cumin', 'Cumin', 'plac', 'unk'), item('persil', 'Persil frais', 'fl', 'ok')];
    const p2 = await open({ stock: [...stock, ...spices], key, profil, planning: {}, repas: oldMeals });
    await check('Épices : celles du stock sont reconnues sans rien changer', async () => {
      await go(p2, 'stock');
      assert.strictEqual(await p2.locator('#bcGo').count(), 0);
      assert.match(await p2.textContent('#spN'), /3 chez toi · 1 à racheter/);
      assert.ok(!(await p2.textContent('#slist')).includes('Paprika') && (await p2.textContent('#slist')).includes('Persil frais'));
      assert.deepStrictEqual(await read(p2, 'stock'), [...stock, ...spices]);
      await view(p2, '7-stock', 'header');
      await p2.click('a[href="#epices"]'); await p2.waitForSelector('#v-epices:not([hidden])');
      assert.strictEqual(await p2.getAttribute('#t-stock', 'aria-current'), 'page');
      assert.match(await p2.textContent('.sp:has-text("Cumin")'), /à vérifier/);
    });
    await check('Épices : états, ajout libre, retour en arrière et courses', async () => {
      const row = (t) => `.sp:has(.nm:text-matches("^${t}", "i"))`;
      await p2.click(row('Curcuma') + ' [data-ss=ok]');
      assert.strictEqual((await read(p2, 'stock')).find((s) => s.n === 'Curcuma').lvl, 'ok');
      await p2.click(row('Curcuma') + ' [data-ss=none]');
      await p2.click(row('Origan') + ' [data-ss=ok]');
      await p2.click(row('Cumin') + ' [data-ss=na]');
      const c = (await read(p2, 'stock')).find((s) => s.id === 'cumin');
      assert.ok(c.na && c.lvl === 'none');
      await p2.fill('#spNew', 'Mélange <grill>'); await p2.click('#spAdd button');
      assert.match(await p2.textContent('#spList'), /Ajoutées par toi.*Mélange <grill>/s);
      assert.match(await p2.textContent('#spBuy'), /Paprika, Curcuma \(fini\)/);
      assert.ok((await wide(p2)) <= 0);
      await view(p2, '8-epices', 'header');
      await p2.click('[data-spb="*"]');
      assert.deepStrictEqual((await read(p2, 'courses')).map((x) => x.n).sort(), ['Curcuma', 'Paprika']);
      assert.strictEqual(await p2.textContent('#spBuy'), '');
    });
    await check('Épices : quantité écrite à la main, état ajusté, bouton suivant toujours actif', async () => {
      const row = (t) => `.sp:has(.nm:text-matches("^${t}", "i"))`, q = await open({ key, profil, planning: {}, stock: [...stock, item('paprika', 'Paprika', 'plac', 'ok'), item('cumin', 'Cumin', 'plac', 'ok')] });
      const get = async (id) => { const s = (await read(q, 'stock')).find((x) => x.id === id); return [s.qty, s.lvl]; };
      await go(q, 'stock'); await q.click('a[href="#epices"]');
      const put = async (n, v) => { await q.fill(row(n) + ' [data-spq]', v); await q.locator(row(n) + ' [data-spq]').blur(); };
      await put('Paprika', '40 g'); assert.deepStrictEqual(await get('paprika'), ['40 g', 'ok']);
      await put('Paprika', '5 g'); assert.deepStrictEqual(await get('paprika'), ['5 g', 'low']);
      await put('Paprika', '2 pots'); assert.deepStrictEqual(await get('paprika'), ['2 pots', 'ok']);
      await put('Paprika', '0,5 pot'); assert.deepStrictEqual(await get('paprika'), ['0,5 pot', 'low']);
      await q.fill(row('Cumin') + ' [data-spq]', '35 g'); await q.click(row('Origan') + ' [data-ss=ok]');
      assert.deepStrictEqual(await get('cumin'), ['35 g', 'ok']);
      assert.ok((await read(q, 'stock')).some((s) => s.n === 'Origan'));
      await q.waitForTimeout(400); assert.strictEqual(await q.inputValue(row('Cumin') + ' [data-spq]'), '35 g');
      assert.ok((await wide(q)) <= 0); await view(q, '17-epices-quantite', 'header');
      await q.click(row('Cumin') + ' [data-ss=none]'); assert.deepStrictEqual(await get('cumin'), ['', 'none']);
      await go(q, 'stock'); await q.fill('#sq', 'paprika'); await q.click('[data-id=paprika] [data-act=edit]'); await q.fill('[data-id=paprika] [data-f=qty]', '45 g'); await q.locator('[data-id=paprika] [data-f=qty]').blur();
      assert.deepStrictEqual(await get('paprika'), ['45 g', 'ok']);
    });
    await check('Recette : épices et goûts de tous les plats envoyés ; épice jamais diminuée ; deux notes', async () => {
      await go(p2, 'cuisiner');
      answer = { recettes: [{ titre: 'Poulet paprika', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Poulet', 'Paprika'], manque: [], fiche: '' }] };
      await p2.click('#go'); await p2.waitForSelector('.prop');
      const q = last();
      assert.match(q, /en stock : Sauce soja, Origan, Mélange <grill>\. BIENTÔT FINIS[^:]*: Paprika \(20 g\)\. À vérifier : aucun\. FINIS : Curcuma/);
      assert.match(q, /GOÛTS DE ALIX[^\n]*aimés : Plat ancien 19 \(9\/10\)\. À ÉVITER : Plat ancien 18 \(2\/10\)/);
      answer = (b) => (b.includes('Mets à jour un stock') ? { maj: [{ id: 'poulet', reste: '100 g', niveau: 'low' }] } : { titre: 'Poulet paprika', portions: '1', duree: '20 min', ingredients: [{ nom: 'Poulet', quantite: '300 g', stock: 'oui' }, { nom: 'Paprika', quantite: '5 g', stock: 'oui' }], etapes: ['Cuire.'], conseil_activite: '', astuce: '', conservation: '' });
      await p2.click('.prop'); await p2.click('[data-r=cook]'); await p2.waitForSelector('#detail .use');
      assert.deepStrictEqual((await read(p2, 'stock')).find((x) => x.id === 'poulet').qty, '400 g'); // rien ne baisse avant la validation
      await p2.click('#detail [data-uok]'); await p2.waitForSelector('#detail .rates');
      assert.ok(!last().includes('paprika |'));
      const s = await read(p2, 'stock');
      assert.deepStrictEqual([s.find((x) => x.id === 'poulet').lvl, s.find((x) => x.id === 'paprika').lvl], ['low', 'low']);
      assert.match(await p2.textContent('#detail .rates'), /Note : Alix.*Note : Sam/s);
      await p2.selectOption('#detail [data-nt=note]', '8'); await p2.selectOption('#detail [data-nt=note2]', '3');
      const r = (await read(p2, 'repas'))[0];
      assert.deepStrictEqual([r.titre, r.note, r.note2], ['Poulet paprika', 8, 3]);
      assert.ok((await wide(p2)) <= 0);
      await view(p2, '9-notes', '#detail h4 + ol');
      await p2.click('[data-r=undo]');
      assert.strictEqual((await read(p2, 'stock')).find((x) => x.id === 'poulet').qty, '400 g');
      await go(p2, 'reglages');
      assert.match(await p2.textContent('#tastes'), /Alix.*Poulet paprika \(8\).*Sam.*À éviter : Poulet paprika \(3\)/s);
      await p2.click('#tastes summary');
      assert.ok((await wide(p2)) <= 0);
      await view(p2, '10-gouts', '#tastes');
    });
    await check('Après cuisine : prévu affiché, réel saisi, stock calculé sans IA, écart retenu, annulation', async () => {
      const ing = (nom, quantite) => ({ nom, quantite, stock: 'oui' });
      const q = await open({ key, profil, planning: {}, stock: [item('riz', 'Riz', 'plac', 'ok', '1 kg'), item('poulet', 'Poulet', 'frigo', 'ok', '600 g'), item('oeufs', 'Œufs', 'frigo', 'ok', '6'), item('miel', 'Miel', 'plac', 'ok', ''), item('creme', 'Crème', 'frigo', 'ok', '20 cl'), item('beurre', 'Beurre', 'frigo', 'ok', '250 g')] });
      answer = { recettes: [{ titre: 'Riz au poulet', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Riz', 'Poulet'], manque: [], fiche: '' }] };
      await q.click('#go'); await q.waitForSelector('.prop');
      answer = { titre: 'Riz au poulet', portions: '2', duree: '20 min', ingredients: [ing('Riz', '250 g'), ing('Poulet', '300 g'), ing('Œufs', '2'), ing('Crème', '10 cl')], etapes: ['Cuire.'], conseil_activite: '', astuce: '', conservation: '' };
      await q.click('.prop'); await q.click('[data-r=cook]'); await q.waitForSelector('#detail .use');
      assert.match(await q.textContent('#detail .use'), /Riz.*prévu : 250 g · stock : 1 kg.*Il restera 750 g/s);
      const n0 = prompts.length;
      await q.fill('#us-0', '180 g'); assert.match(await q.textContent('[data-ul="0"]'), /Il restera 820 g/);
      await q.click('[data-u0="2"]');
      await q.fill('[data-un]', 'Beurre'); await q.click('[data-ua]'); await q.fill('#us-4', '20 g');
      assert.strictEqual(await q.inputValue('#us-0'), '180 g');
      assert.ok((await wide(q)) <= 0); await view(q, '18-utilise', '#detail .use');
      await q.click('#detail [data-uok]'); await q.waitForSelector('#detail .rates');
      assert.strictEqual(prompts.length, n0);
      const st = async () => Object.fromEntries((await read(q, 'stock')).map((x) => [x.id, x.qty]));
      assert.deepStrictEqual(await st(), { riz: '820 g', poulet: '300 g', oeufs: '6', miel: '', creme: '100 ml', beurre: '230 g' });
      assert.strictEqual((await read(q, 'stock')).find((x) => x.id === 'creme').o, day(0));
      assert.deepStrictEqual((await read(q, 'repas'))[0].ec, [{ n: 'Riz', q: '250 g', v: '180 g' }, { n: 'Œufs', q: '2', v: '0' }]);
      await q.click('[data-r=undo]'); assert.strictEqual((await st()).riz, '1 kg');
      answer = { recettes: [] }; await q.click('#go'); await q.waitForFunction(() => !document.querySelector('#go').disabled);
      assert.match(last(), /QUANTITÉS RÉELLEMENT UTILISÉES[^\n]*Riz : 250 g prévu, 180 g utilisé \(Riz au poulet\)/);
    });
    const gg = (nom, rayon = 'Frais') => ({ nom, quantite: '100 g', rayon, en_stock: 'oui', magasin: '', conseil: '' });
    const rep = (k, titre, ...i) => ({ jour: day(k).slice(8) + '/' + day(k).slice(5, 7), moment: 'Dîner', titre, pourquoi: 'x', ingredients: i.map((x) => gg(x)) });
    await check('Menu : une seule correction demandée à l’IA', async () => {
      await go(p2, 'courses'); prompts.length = 0;
      const first = { repas: [rep(0, 'Plat ancien 3', 'Poulet', 'Carottes', 'Riz'), rep(1, 'Dinde au riz', 'Dinde', 'Riz'), rep(2, 'Saumon et épinards', 'Saumon', 'Épinards')] };
      answer = (b) => (b.includes('MENU DÉJÀ PROPOSÉ') ? { repas: [{ numero: 2, ...rep(5, 'Omelette aux champignons', 'Œufs', 'Champignons') }] } : first);
      await p2.click('#cprep'); await p2.waitForFunction(() => !document.querySelector('#cprep').disabled);
      assert.strictEqual(prompts.length, 2);
      const q = last();
      assert.match(q, /repas 1 : .*déjà vu.*repas 2 : .*deux fois de suite volaille.*repas 2 : .*pas de légume/s);
      const pl = await read(p2, 'plan');
      assert.deepStrictEqual(pl.items.map((x) => x.titre), ['Plat ancien 3', 'Omelette aux champignons', 'Saumon et épinards']);
      assert.strictEqual(pl.items[1].jour, first.repas[1].jour);
      assert.ok(pl.check.ko.some((x) => /Plat ancien 3/.test(x)) && pl.check.fix === 'fait');
      assert.ok((await wide(p2)) <= 0);
    });
    await check('3 derniers menus gardés et envoyés ; menu correct : aucun appel en plus', async () => {
      answer = (b) => { const k = prompts.length; return { repas: [rep(0, 'Gratin numéro ' + k, 'Poulet', 'Carottes'), rep(1, 'Poêlée numéro ' + k, 'Saumon', 'Brocoli')] }; };
      for (let i = 0; i < 4; i++) { const k = prompts.length; await p2.click('#cprep'); await p2.waitForFunction(() => !document.querySelector('#cprep').disabled); assert.strictEqual(prompts.length, k + 1); }
      assert.strictEqual((await read(p2, 'menus')).length, 3);
      assert.match(last(), /3 DERNIERS MENUS[^\n]*Gratin numéro/);
      assert.deepStrictEqual((await read(p2, 'plan')).check.ko, []);
    });
    await check('Export puis import sur un autre téléphone : épices, notes et menus retrouvés ; ancien export accepté', async () => {
      await p2.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error(); }; });
      await go(p2, 'reglages'); await p2.click('#expBtn');
      const code = await p2.inputValue('#impTxt'), q = await open({ planning: {} });
      await go(q, 'reglages'); await q.fill('#impTxt', code); await q.click('#impBtn');
      const a = await read(p2, 'stock'), b = await read(q, 'stock');
      assert.deepStrictEqual(b.map(({ upd, ...x }) => x), a.map(({ upd, ...x }) => x));
      assert.deepStrictEqual(await read(q, 'repas'), (await read(p2, 'repas')).map((x) => ({ ...x, note2: x.note2 ?? null })));
      assert.strictEqual((await read(q, 'menus')).length, 3);
      await go(q, 'reglages'); await q.fill('#impTxt', JSON.stringify({ app: 'foodlab', v: 1, stock, courses: [], repas: oldMeals })); await q.click('#impBtn');
      assert.strictEqual((await read(q, 'repas')).find((x) => x.rid === 'o19').note, 9);
    });
    const wd = (k) => new Date(day(k) + 'T12:00').getDay();
    await check('Charge réelle affichée et envoyée ; pause basket respectée ; la main gagne', async () => {
      const f = (k, x) => ({ date: day(k), time: null, act: 'perso', kind: 'Prépa', state: 'actual', minutes: 90, rpe: 6, load: 540, ...x });
      gist = { source_app: 'athlete_performance', records: [], food: { v: 1, pauses: [{ start: day(-1), end: day(6) }], days: [f(0, {}), f(-2, { rpe: null, load: null })] } };
      const q = await open({ stock, key, profil, planning: { [wd(0)]: { act: 'basket', h: '20:30' }, [wd(-1)]: { act: 'basket', h: '20:30' }, [wd(1)]: { act: 'basket', h: '20:30' } }, gh: 'github_pat_' + 'A'.repeat(30) });
      await q.waitForFunction(() => /grosse/.test(document.querySelector('#charge').textContent));
      const t = await q.textContent('#charge');
      assert.match(t, /Charge du jour : grosse · 90 min7 derniers jours : au moins légère \(2 séances\)Pause basket jusqu’au/);
      assert.match(await q.textContent('#stat'), /Sport · heure inconnue.*Séance perso/);
      assert.ok(!(await q.textContent('#alerts')).includes('ça s’est passé comment'));
      assert.ok((await wide(q)) <= 0);
      await view(q, '13-charge', 'header');
      answer = { recettes: [] };
      await q.click('#go'); await q.waitForFunction(() => !document.querySelector('#go').disabled);
      const m = last();
      assert.match(m, /AUJOURD’HUI [^\n]*séance perso, heure inconnue \(faite\)/);
      assert.match(m, /demain [^\n]*: repos/);
      assert.match(m, /CHARGE SPORTIVE[^\n]*grosse \(90 min\)[^\n]*riche en féculents/);
      assert.match(m, /PAUSE BASKET jusqu'au/);
      assert.ok(!/12:00|midi/.test(m.split('ACTIVITÉ SPORTIVE')[1].split('Heure actuelle')[0]));
      gist = null;
      const h = await open({ stock, planning: { [wd(0)]: { act: 'basket', h: '20:30' } }, sport: { src: 'food', pauses: [{ start: day(0), end: day(3) }], days: {} } });
      assert.match(await h.textContent('#stat'), /Repos/);
      await h.click('#opts summary'); await h.click('[data-st=rattrapage]');
      assert.match(await h.textContent('#stat'), /basket · 20 h 30/);
      assert.match(await h.textContent('#charge'), /Charge du jour : inconnue/);
    });
    // ---------- v2.3 : la maison, produits ouverts, noms composés, remarques
    const J = 'Bocal de tomates au basilic et au vinaigre';
    const p3 = await open({ key, planning: {}, stock: [item('coq', 'Coquillettes', 'plac', 'ok', '500 g'), item('bocal', J, 'plac', 'ok', '2', { note: '120 g égoutté' }), item('creme', 'Crème', 'frigo', 'ok', '20 cl', { d: day(20) }), item('lait', 'Lait', 'frigo', 'ok', '4 L'), item('prov', 'Bocal sauce tomate provençale', 'plac', 'ok', '1'), item('sopalin', 'Essuie-tout', 'plac', 'ok', '4 rouleaux')] });
    await check('Maison : réglage, estimation, achat, produit déplacé du stock', async () => {
      await go(p3, 'stock'); await p3.click('a[href="#maison"]'); await p3.waitForSelector('#v-maison:not([hidden])');
      const row = (id) => `[data-mz=${id}]`;
      assert.match(await p3.textContent(row('pq')), /Combien en as-tu.*4 rouleaux par semaine \(moyenne pour 2, à ajuster\)/s);
      await p3.fill(row('pq') + ' [data-mf=b]', '4'); await p3.locator(row('pq') + ' [data-mf=b]').blur(); await p3.waitForFunction(() => /encore 7 jours/.test(document.querySelector('[data-mz=pq]').textContent));
      assert.match(await p3.textContent('#mzTop'), /Bientôt à court à la maison.*Papier toilette/s);
      await p3.click('[data-mzm]');
      assert.ok(!(await read(p3, 'stock')).some((s) => s.id === 'sopalin'));
      assert.match(await p3.textContent(row('essuietout')), /≈ 4 rouleaux/);
      await view(p3, '14-maison', 'header'); assert.ok((await wide(p3)) <= 0);
      await p3.click('#mzTop [data-mzb]');
      const c = (await read(p3, 'courses')).find((x) => x.n === 'Papier toilette');
      assert.deepStrictEqual([c.qty, c.ray], ['12 rouleaux', 'Hygiène et maison']);
      await p3.click(row('pq') + ' [data-mzx=buy]');
      assert.match(await p3.textContent(row('pq')), /≈ 16 rouleaux · encore 4 semaines/);
      assert.ok(!(await read(p3, 'courses')).some((x) => x.n === 'Papier toilette'));
    });
    await check('Maison : code collé une seule fois, puis lait retiré du stock chaque jour', async () => {
      await go(p3, 'reglages'); await p3.fill('#impTxt', JSON.stringify({ app: 'foodlab', maison: [{ id: 'lait', w: 2100 }, { id: 'cafe', w: 250 }] })); await p3.click('#impBtn');
      await p3.waitForSelector('#v-maison:not([hidden])');
      assert.match(await p3.textContent('[data-mz=lait]'), /4 L · encore 13 jours.*2,1 L par semaine \(réglé par toi\)/s);
      assert.strictEqual((await read(p3, 'stock')).length, 5);
      const back = day(-3);
      await p3.evaluate((d) => { const m = JSON.parse(localStorage.getItem('fl-maison')); m.find((x) => x.id === 'lait').last = d; localStorage.setItem('fl-maison', JSON.stringify(m)); }, back);
      await p3.reload(); await p3.reload();
      const s = (await read(p3, 'stock')).find((x) => x.id === 'lait');
      assert.deepStrictEqual([s.qty, s.lvl], ['≈ 3,1 L', 'low']);
    });
    await check('Produit ouvert : date avancée, visible dans « À finir vite » ; quantité écrite → niveau', async () => {
      await go(p3, 'stock'); await p3.click('[data-id=creme] [data-act=edit]'); await p3.click('[data-id=creme] [data-act=open]');
      assert.match(await p3.textContent('[data-id=creme]'), /ouvert le .*à consommer d’ici 3 j/s);
      await view(p3, '15-ouvert', '[data-id=creme]');
      await p3.fill('[data-id=creme] [data-f=qty]', '5 cl'); await p3.click('[data-id=creme] [data-act=close]');
      const s = (await read(p3, 'stock')).find((x) => x.id === 'creme');
      assert.deepStrictEqual([s.lvl, s.o, s.d], ['low', day(0), day(20)]);
      assert.ok((await wide(p3)) <= 0);
      await go(p3, 'cuisiner'); assert.match(await p3.textContent('#alerts'), /Crème, ouvert \(3 j\)/);
    });
    await check('Demande à l’IA : remarque, ouverture et noms composés ; contrôle de l’appli', async () => {
      answer = { recettes: [{ titre: 'Pâtes', duree_min: 9, pourquoi: 'x', ingredients_stock: ['Pâtes', 'Basilic', 'Vinaigre', 'Tomates au basilic et au vinaigre'], manque: [], fiche: '' }] };
      await p3.click('#go'); await p3.waitForFunction(() => /rien trouvé/.test(document.querySelector('#props').textContent));
      const q = last(); assert.match(q, /REFUSÉES[^\n]*Pâtes \(Basilic, Vinaigre\)/);
      assert.match(q, /Bocal de tomates au basilic et au vinaigre \(Placards\) : Assez, 2, remarque : 120 g égoutté/);
      assert.match(q, /Crème \(Frigo\)[^\n]*OUVERT le/);
    });
    await check('Ticket : la maison séparée de la nourriture', async () => {
      answer = { magasin: 'Test', type: 'ticket', retrait: '', articles: [{ ticket: 'PQ', nom: 'Papier toilette', quantite: '2 x 12 rouleaux', zone: 'plac', stock_id: '', alimentaire: false, conservation_jours: 0 }, { ticket: 'SCE', nom: 'Sauce tomate basilic', quantite: '1 bocal', zone: 'plac', stock_id: '', alimentaire: true, conservation_jours: 0 }, { ticket: 'RIZ', nom: 'Riz', quantite: '1 kg', zone: 'plac', stock_id: '', alimentaire: true, conservation_jours: 0 }] };
      await go(p3, 'stock'); await p3.click('details.paste summary >> nth=0'); await p3.fill('#tkTxt', 'Papier toilette et riz, commande de test'); await p3.click('#tkPaste'); await p3.waitForSelector('#tkOk');
      assert.match(await p3.textContent('#tk'), /La maison · Papier toilette/); await p3.click('#tkOk');
      assert.ok(!(await read(p3, 'stock')).some((s) => s.n === 'Papier toilette') && (await read(p3, 'stock')).some((s) => s.n === 'Riz'));
      assert.deepStrictEqual((await read(p3, 'stock')).filter((s) => /sauce/i.test(s.n)).map((s) => [s.n, s.qty]), [['Bocal sauce tomate provençale', '1'], ['Sauce tomate basilic', '1 bocal']]);
      assert.strictEqual((await read(p3, 'maison')).find((x) => x.id === 'pq').add, 36);
    });
    await check('Sauvegarde : maison et produits ouverts retrouvés', async () => {
      await p3.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error(); }; });
      await go(p3, 'reglages'); await p3.click('#expBtn');
      const code = await p3.inputValue('#impTxt'), q = await open({ planning: {} });
      await go(q, 'reglages'); await q.fill('#impTxt', code); await q.click('#impBtn');
      const by = (l) => Object.fromEntries(l.map((x) => [x.id, [x.w, x.b, x.add, x.pack]]));
      assert.deepStrictEqual(by(await read(q, 'maison')), by(await read(p3, 'maison')));
      assert.strictEqual((await read(q, 'stock')).find((x) => x.id === 'creme').o, day(0));
    });
    await check('Goûts à deux (v2.4) : listes enregistrées, consigne, feta à part, repas seul', async () => {
      const q = await open({ stock: [...stock, item('feta', 'Feta', 'frigo', 'ok', '200 g')], key, profil, planning: {} });
      await go(q, 'reglages');
      assert.strictEqual(await q.textContent('#lkB'), 'Sam');
      assert.strictEqual(await q.locator('#pf-ouA').count(), 0); await q.fill('#pf-nonA', 'betterave'); await q.fill('#pf-tolB', 'Olives, feta de brebis'); await q.fill('#pf-nonB', 'Feta'); await q.click('#pfSave');
      const pr = await read(q, 'profil');
      assert.deepStrictEqual([pr.nonA, pr.nonB, pr.tolB, 'tolA' in pr], ['betterave', 'Feta', 'Olives, feta de brebis', false]);
      await view(q, '20-gouts', '#lkA');
      await go(q, 'cuisiner'); await q.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await q.click('[data-who=ge]');
      answer = { recettes: [{ titre: 'Poulet grillé', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Poulet', 'Riz'], manque: [], a_part: 'feta pour Alix', fiche: '' }, { titre: 'Riz à la feta', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Riz', 'Feta'], manque: [], a_part: '', fiche: '' }] };
      await q.click('#go'); await q.waitForSelector('.prop');
      assert.match(last(), /plat commun ne contient AUCUN de ces ingrédients : betterave, Feta/);
      assert.match(last(), /Alix : DÉTESTE betterave ; TOLÈRE rien de noté ; aime tout le reste/); assert.match(last(), /Sam : DÉTESTE Feta ; TOLÈRE Olives ; aime/); assert.match(last(), /jamais l'ingrédient principal/);
      assert.match(last(), /Alix peut manger Feta \(seulement Sam n'en veut pas\)/);
      const props = await q.textContent('#props');
      assert.ok(props.includes('À part : feta pour Alix') && props.includes('Attention, ingrédient refusé : Feta'));
      answer = { titre: 'Poulet grillé', portions: '2', duree: '20 min', ingredients: [{ nom: 'Poulet', quantite: '300 g', stock: 'oui' }], a_part: [{ pour: 'Alix', nom: 'Feta', quantite: '40 g', stock: 'oui', comment: 'Émiette-la dans son assiette' }], etapes: ['Cuire.'], conseil_activite: '', astuce: '', conservation: '' };
      await q.click('.prop'); await q.waitForSelector('.recipe [data-r=cook]');
      assert.match(await q.textContent('#detail'), /À part\s*Pour Alix : 40 g Feta\. Émiette-la/); assert.ok(await wide(q) <= 0);
      await view(q, '21-a-part', '.recipe');
      await q.click('[data-r=cook]'); assert.match(await q.textContent('#detail .use'), /Poulet.*Feta.*prévu : 40 g/s); await q.click('#detail [data-uno]'); // l’ingrédient à part est compté aussi
      await q.click('[data-who=g]'); answer = { recettes: [] }; await q.click('#go'); await q.waitForTimeout(300);
      assert.match(last(), /Repas pour Alix seulement/); assert.ok(!/plat commun ne contient/.test(last()) && !/Sam : DÉTESTE/.test(last()));
      await q.context().close();
    });
    // ---------- v2.5
    const lots = { pdj: { v: 'A', d: day(-1), adj: 0, s2: false, buy: '' }, gouter: { d: day(-1), adj: 0, buy: '' } };
    const p5 = await open({ key, profil, planning: {}, routines: lots, planN: 3, prepJour: new Date().getDay(), who: '"ge"', stock: [
      item('jus', 'Jus de citron', 'frigo', 'low', '1 bouteille', { o: day(-6) }), item('anana', 'Ananas', 'frigo', 'ok', '1', { d: day(0), note: 'date estimée', upd: day(-2) + 'T10:00:00Z' }),
      item('riz', 'Riz', 'frigo', 'ok', '1 kg'), item('fond', 'Fond de veau', 'plac', 'low', '1'), item('jambon', 'Jambon', 'frigo', 'ok', '4 tranches', { d: day(-1) }), item('creme', 'Crème', 'frigo', 'ok', '20 cl', { o: day(-3) }), item('vide', 'Quinoa', 'plac', 'none'), item('fond2', 'Semoule', 'plac', 'unk')],
      courses: [{ id: 'c1', n: 'Beurre', qty: '20 g', ray: 'Frais', done: false, src: 'plan' }, { id: 'c2', n: 'Riz basmati', qty: '250 g', ray: 'Épicerie', done: false, src: 'plan' }, { id: 'c3', n: 'Beurre doux perso', qty: '20 g', ray: 'Frais', done: false }] });
    const S5 = async (id) => (await read(p5, 'stock')).find((x) => x.id === id);
    await check('2.5, première ouverture : rangement refait, ananas et jus de citron plus jetés trop tôt, ancienne liste corrigée', async () => {
      assert.deepStrictEqual([(await S5('riz')).zone, (await S5('anana')).zone, (await S5('anana')).d], ['plac', 'fl', day(6)]);
      const a = await p5.textContent('#alerts');
      assert.ok(!/Ananas|Jus de citron/.test(a), a);
      assert.deepStrictEqual((await read(p5, 'courses')).map((c) => [c.n, c.qty]), [['Beurre', '1 plaquette de 250 g'], ['Beurre doux perso', '20 g']]);
    });
    await check('Échéance : prévenu, toujours utilisable, puis J+1, jeter, annuler', async () => {
      assert.match(await p5.textContent('#alerts'), /à toi de décider.*Jambon.*mieux vaut jeter.*Crème.*Ouvert depuis 3 jours/s);
      await view(p5, '22-echeance', '#alerts'); assert.ok((await wide(p5)) <= 0);
      answer = { recettes: [{ titre: 'Quiche', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Jambon', 'Crème'], manque: [], a_part: '', fiche: '' }] };
      await p5.click('#go'); await p5.waitForSelector('.prop');
      assert.strictEqual(await p5.locator('.prop .miss').count(), 0);
      assert.match(last(), /propose exactement 3 recettes/); assert.match(last(), /Jambon \(Frigo\)[^\n]*DATE PASSÉE, gardé par le foyer : utilisable/);
      assert.ok(!/priorité ces produits[^\n]*Jambon/.test(last()) && /priorité ces produits[^\n]*Crème/.test(last()));
      await p5.click('#alerts [data-out="1"][data-oid=creme]');
      assert.strictEqual((await S5('creme')).x, day(1)); assert.match(await p5.textContent('#alerts'), /À finir vite.*Crème, ouvert \(demain\)/s);
      await p5.click('#alerts [data-out=jete][data-oid=jambon]');
      await go(p5, 'stock'); assert.ok(!/Jambon|Quinoa/.test(await p5.textContent('#slist')));
      await p5.click('#toast button'); assert.match(await p5.textContent('#slist'), /Jambon/); assert.strictEqual((await S5('jambon')).d, day(-1));
      await p5.click('[data-id=jambon] [data-act=edit]'); await p5.click('[data-id=jambon] [data-lvl=none]'); assert.ok(!/Jambon/.test(await p5.textContent('#slist')));
      await p5.click('[data-id=creme] [data-act=edit]'); await p5.click('[data-id=creme] [data-out="2"]'); assert.strictEqual((await S5('creme')).x, day(3));
      await p5.click('#gone summary'); await p5.click('[data-back=vide]'); assert.match(await p5.textContent('#slist'), /Quinoa/);
    });
    await check('Ajout : rangé tout seul ; la main garde le dernier mot', async () => {
      for (const n of ['Courgettes', 'Lentilles', 'Yaourts', 'Glace vanille']) { await p5.fill('#sa-n', n); await p5.click('#sadd button'); }
      const z = Object.fromEntries((await read(p5, 'stock')).map((s) => [s.n, s.zone]));
      assert.deepStrictEqual([z.Courgettes, z.Lentilles, z.Yaourts, z['Glace vanille']], ['fl', 'plac', 'frigo', 'congel']);
      await p5.selectOption('#e-z', 'frigo'); assert.strictEqual((await read(p5, 'stock')).find((s) => s.n === 'Glace vanille').zm, true);
      assert.ok((await wide(p5)) <= 0); await view(p5, '23-stock', '#slist');
    });
    await check('Courses : tailles vendues, stock déduit, invités, rien de déjà là', async () => {
      await go(p5, 'courses'); await p5.click('[data-pinv="1"]'); await p5.click('[data-pinv="1"]');
      const g = (nom, quantite, en_stock = 'non') => ({ nom, quantite, rayon: 'Frais', en_stock, magasin: '', conseil: '', pour: '' });
      answer = { repas: [{ ...rep(0, 'Poulet au riz et brocoli'), ingredients: [g('Filets de poulet', '280 g'), g('Riz basmati', '200 g', 'partiel'), g('Beurre', '20 g'), g('Fond de veau', '1 c. à soupe'), g('Jus de citron', '2 c. à soupe'), g('Brocoli', '300 g')] }, { ...rep(1, 'Saumon, semoule et courgettes'), ingredients: [g('Saumon', '250 g'), g('Semoule', '150 g'), g('Beurre', '30 g'), g('Œufs', '2'), g('Courgettes', '400 g'), g('Riz', '1 kg')] }] };
      await p5.click('#cprep'); await p5.waitForFunction(() => /Saumon/.test(document.querySelector('#clist').textContent));
      const c = Object.fromEntries((await read(p5, 'courses')).filter((x) => x.src === 'plan').map((x) => [x.n, x.qty]));
      assert.deepStrictEqual(c, { 'Filets de poulet': '300 g', 'Riz basmati': '1 paquet de 500 g', Beurre: '1 plaquette de 250 g', Brocoli: '1', Saumon: '250 g', 'Œufs': '1 boîte de 6' });
      assert.match(prompts.at(-1), /INVITÉS : 2 personne\(s\) en plus au PREMIER repas/); assert.strictEqual((await read(p5, 'planI')).n, 0);
      const t = await p5.textContent('#v-courses');
      assert.match(t, /À vérifier chez toi.*Semoule/s); assert.match(t, /Déjà chez toi.*Fond de veau.*Jus de citron/s); assert.ok(!/Poulet au riz|Saumon, semoule/.test(t));
      assert.match(t, /il manque 50 g/); assert.ok((await wide(p5)) <= 0); await view(p5, '24-courses', '#clist');
      const before = c; await p5.click('#cprep'); await p5.waitForTimeout(200); await p5.waitForFunction(() => !document.querySelector('#cprep').disabled); // refaire la liste ne cumule rien
      assert.deepStrictEqual(Object.fromEntries((await read(p5, 'courses')).filter((x) => x.src === 'plan').map((x) => [x.n, x.qty])), before);
      await p5.click('[data-sk=Semoule]'); assert.strictEqual((await read(p5, 'courses')).find((x) => x.n === 'Semoule').qty, '1 paquet de 500 g');
      await p5.click('#clist .ci:has-text("Riz basmati") input'); await p5.click('#clist .ci:has-text("Riz basmati") [data-act=tostock]');
      assert.strictEqual((await S5('riz')).qty, '1,5 kg');
    });
    await check('Petits-déj et repas sur la même liste : les besoins s’ajoutent une seule fois, et se retirent', async () => {
      const q = await open({ key, profil, planning: {}, stock: [item('b', 'Beurre', 'frigo', 'low', '20 g')], prepJour: new Date().getDay() });
      await q.click('#alerts [data-sem]'); answer = { choix: [wk('Brioche', ['Beurre', '70 g'], ['Farine', '500 g'])] }; await q.click('[data-sask=pdj]'); await q.waitForSelector('.prop[data-spick]'); await q.click('.prop[data-spick]');
      answer = { repas: [{ ...rep(0, 'Saumon et brocoli'), ingredients: [{ ...gg('Saumon'), quantite: '250 g' }, { ...gg('Beurre'), quantite: '220 g' }, { ...gg('Brocoli'), quantite: '1' }] }] };
      const B = async () => (await read(q, 'courses')).filter((x) => x.n === 'Beurre').map((x) => [x.qty, x.nb, x.nr]);
      assert.deepStrictEqual(await B(), [['1 plaquette de 250 g', 50, 50]]); await go(q, 'courses');
      for (let i = 0; i < 2; i++) { await q.click('#cprep'); await q.waitForTimeout(200); await q.waitForFunction(() => !document.querySelector('#cprep').disabled); assert.deepStrictEqual(await B(), [['1 plaquette de 500 g', 270, 50]]); }
      assert.ok((await wide(q)) <= 0); await view(q, '27-petitdej', '#rout');
      await q.click('a[href="#prep"]'); await q.click('[data-schg=pdj]'); assert.deepStrictEqual(await B(), [['1 plaquette de 250 g', 220, 0]]); assert.ok(!(await read(q, 'courses')).some((x) => x.n === 'Farine'));
    });
    await check('Trois choix dont le plat aux courses faites ; invités dans les portions ; faim et restes demandés', async () => {
      await p5.evaluate(() => { const s = JSON.parse(localStorage.getItem('fl-stock')); for (const n of ['Filets de poulet', 'Beurre', 'Brocoli']) s.push({ id: 'n' + n, n, zone: 'frigo', lvl: 'ok', qty: '500 g', d: '', p: false, note: '' }); localStorage.setItem('fl-stock', JSON.stringify(s)); localStorage.setItem('fl-v', '1'); });
      await p5.reload(); await go(p5, 'cuisiner'); await p5.click('#opts summary'); await p5.click('[data-meal=diner]'); await p5.click('[data-inv="1"]'); await p5.fill('#invT', 'allergie aux noix');
      await view(p5, '25-invites', '.gen');
      answer = { recettes: [...Array(6)].map((_, i) => ({ titre: 'Idée ' + i, duree_min: 20, pourquoi: 'x', ingredients_stock: ['Riz'], manque: [], a_part: '', fiche: '' })) };
      await p5.click('#go'); await p5.waitForSelector('.prop');
      assert.strictEqual(await p5.locator('.prop').count(), 3);
      assert.match(await p5.textContent('.prop >> nth=0'), /Poulet au riz et brocoli.*Courses déjà faites/s);
      assert.match(last(), /propose exactement 3 recettes/); assert.match(last(), /POUR : Alix et Sam \+ 1 invité \(3 portions\)\. INVITÉS[^\n]*allergie aux noix/); assert.match(last(), /QUANTITÉS[^\n]*environ 390 g de viande/);
      answer = { titre: 'Poulet au riz et brocoli', portions: '3', duree: '20 min', ingredients: [{ nom: 'Riz', quantite: '200 g', stock: 'oui' }], a_part: [], etapes: ['Cuire.'], conseil_activite: '', astuce: '', conservation: '' };
      await p5.click('.prop >> nth=0'); await p5.waitForSelector('[data-r=cook]'); assert.match(last(), /courses ont été faites pour ces ingrédients[^\n]*Filets de poulet 280 g/);
      await p5.click('[data-r=cook]'); await p5.click('#detail [data-uok]'); await p5.waitForSelector('#detail .fb');
      assert.ok((await read(p5, 'plan')).items[0].done); assert.strictEqual((await read(p5, 'inv')).n, 0);
      await p5.reload(); assert.match(await p5.textContent('#alerts'), /Après manger : Poulet au riz et brocoli.*Alix : encore faim.*Sam : encore faim.*des restes/s);
      assert.strictEqual(await p5.locator('[data-more]').count(), 0); await p5.click('[data-ap=a][data-v="-2"]');
      answer = { idees: [{ titre: 'Tartine', minutes: 3, comment: 'Pain et beurre.' }] }; await p5.click('[data-more]'); await p5.waitForSelector('.tip2'); assert.match(await p5.textContent('.tip2'), /Tartine · 3 min/); assert.match(last(), /Alix a encore très faim après ce repas/); await view(p5, '30-encore-faim', '#alerts');
      await p5.click('[data-ap=a][data-v="1"]'); assert.strictEqual(await p5.locator('.tip2').count(), 0); await p5.click('[data-ap=b][data-v="2"]'); await p5.click('.fb [data-rs="2"]');
      await view(p5, '26-apres-repas', '#alerts'); assert.ok((await wide(p5)) <= 0);
      const s = (await read(p5, 'stock')).find((x) => x.rs); assert.deepStrictEqual([s.n, s.qty, s.zone, s.o], ['Reste : Poulet au riz et brocoli', '2 portions', 'frigo', day(0)]);
      assert.match(await p5.textContent('#alerts'), /À finir vite.*Reste : Poulet au riz et brocoli \(3 j\)/s);
      await p5.fill('[data-rq]', '300 g'); await p5.locator('[data-rq]').blur(); await p5.waitForFunction(() => /Reste.*300 g/s.test(localStorage.getItem('fl-stock')));
      assert.deepStrictEqual([(await read(p5, 'stock')).find((x) => x.rs).qty, (await read(p5, 'repas'))[0].rest], ['300 g', 0.8]); await p5.click('.fb [data-rs="2"]');
      await p5.click('[data-fbk]'); assert.ok(!/Après manger/.test(await p5.textContent('#alerts')));
      const r = (await read(p5, 'repas'))[0]; assert.deepStrictEqual([r.ap, r.rest, r.pers, r.inv], [{ a: 1, b: 2 }, 2, 3, 1]);
      answer = { recettes: [{ titre: 'Riz sauté de restes', duree_min: 9, pourquoi: 'x', ingredients_stock: ['Reste : Poulet au riz et brocoli', 'Riz'], manque: [], a_part: '', fiche: '' }] };
      await p5.click('#go'); await p5.waitForFunction(() => /Riz sauté de restes/.test(document.querySelector('#props').textContent));
      assert.match(last(), /RESTES DÉJÀ CUISINÉS[^\n]*\n- Reste : Poulet au riz et brocoli/); assert.match(last(), /au moins une recette doit réutiliser/); assert.strictEqual(await p5.locator('.prop .miss').count(), 0);
      await go(p5, 'stock'); await p5.click('summary:text("Ajouter un reste")'); await p5.fill('#rs-n', 'Gratin'); await p5.fill('#rs-q', '250 g'); await p5.click('#rsadd button'); assert.match(await p5.textContent('#slist'), /Reste : Gratin.*250 g/s);
    });
    await check('Routine fixe : liste 2 jours avant les courses, étapes cochées, rien le reste du temps', async () => {
      const wd2 = (k) => new Date(day(k) + 'T12:00').getDay(), base = { key, profil, planning: {}, stock, planN: 7, prepJour: wd2(3) };
      const far = await open({ ...base, coursesJour: wd2(4) }); assert.ok(!/prépare ta semaine/.test(await far.textContent('#alerts')));
      const q = await open({ ...base, coursesJour: wd2(2) });
      assert.match(await q.textContent('#alerts'), /Courses [a-z]+ : prépare ta semaine.*Regarde ton stock.*Choisis petits-déj et goûters.*Prépare la liste/s); await view(q, '31-routine', '#alerts');
      await q.click('#alerts [data-sem]'); answer = { choix: [wk('Muffins', ['Farine', '200 g'])] };
      for (const k of ['pdj', 'gouter']) { await q.click(`[data-sask=${k}]`); await q.click(`.prop[data-k=${k}]`); }
      await go(q, 'cuisiner'); assert.match(await q.textContent('#alerts'), /✓ Choisis petits-déj/); await q.click('#alerts [data-go=prep]');
      answer = { repas: [rep(2, 'Saumon et brocoli', 'Saumon', 'Brocoli', 'Riz')] }; await q.click('#cprep'); await q.waitForFunction(() => /Saumon/.test(document.querySelector('#clist').textContent));
      const m = last(); assert.match(m, /en commençant le jour des courses/); assert.match(m, /FRAÎCHEUR/); assert.ok((await wide(q)) <= 0); await view(q, '32-courses', '#v-courses');
      await go(q, 'cuisiner'); assert.match(await q.textContent('#alerts'), /liste prête/);
      await go(q, 'courses'); await q.selectOption('#shopD', String(wd2(5))); assert.strictEqual(await read(q, 'coursesJour'), wd2(5));
    });
    await check('Appétit appris envoyé à l’IA et affiché dans Réglages ; sauvegarde complète', async () => {
      const m = (i, a) => ({ rid: 'q' + i, t: '2026-12-01T10:00:00Z', titre: 'Plat ' + i, repas: 'diner', note: null, note2: null, who: 'ge', pers: 2, inv: 0, pf: { a: 1, b: 1 }, ap: { a, b: 2 }, rest: 0, fbk: true });
      const q = await open({ key, profil, planning: {}, who: '"ge"', stock: [...stock, item('rs1', 'Reste : Gratin', 'frigo', 'ok', '1 portion', { rs: true, pl: 'Gratin', o: day(-1), od: 3, x: day(2), zm: true })], repas: [m(1, 0), m(2, -2), m(3, 0)], semaine: { pdj: { lot: { titre: 'Muffins', jour: '', d: day(-1), j: 7, adj: 0 } }, hist: ['Muffins'] } });
      await q.click('#opts summary'); await q.click('[data-meal=diner]'); answer = { recettes: [] }; await q.click('#go'); await q.waitForFunction(() => !document.querySelector('#go').disabled);
      assert.match(last(), /Alix : portions normales d’après ses repas ; Sam : portions 20 % plus petites/);
      await go(q, 'reglages'); assert.match(await q.textContent('#tastes'), /Vos portions.*Sam : portions 20 % plus petites/s);
      await q.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error(); }; }); await q.click('#expBtn'); const code = await q.inputValue('#impTxt'), z = await open({ planning: {} });
      await go(z, 'reglages'); await z.fill('#impTxt', code); await z.click('#impBtn');
      const s = (await read(z, 'stock')).find((x) => x.id === 'rs1'); assert.deepStrictEqual([s.rs, s.x, s.zm, s.od], [true, day(2), true, 3]); assert.deepStrictEqual((await read(z, 'repas'))[0].ap, { a: 0, b: 2 }); assert.strictEqual((await read(z, 'semaine')).pdj.lot.titre, 'Muffins');
    });
    await check('Aucune erreur de page, aucun autre site contacté', () => {
      assert.deepStrictEqual(errors, []);
      assert.ok(outside.every((x) => /api\.anthropic\.com|api\.github\.com/.test(x.u)));
    });
    console.log('\n' + n + ' contrôles réussis.');
  } finally { await browser.close(); srv.close(); }
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });
