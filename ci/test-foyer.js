'use strict';
// Rangement, tailles vendues, appétit : node ci/test-foyer.js
const assert = require('assert');
const F = require('../foyerlib');
const S = require('../stocklib');
let n = 0;
const check = (l, f) => { n++; f(); console.log('OK   ', l); };
const it = (nm, lvl, qty, x) => ({ n: nm, lvl, qty, zone: 'plac', ...x });
check('Rangement par le nom, inconnu dit comme tel', () => {
  const t = { frigo: ['Beurre', 'Filets de poulet', 'Jambon blanc', 'Crème fraîche', 'Œufs', 'Pâte feuilletée', 'Saumon', 'Pâté de campagne', 'Tofu'], fl: ['Ananas', 'Citrons', 'Pommes de terre', 'Haricots verts', 'Champignons de Paris', 'Ail', 'Petits pois', 'Raisin', 'Poivrons'],
    plac: ['Riz basmati', 'Fond de veau', 'Jus de citron', 'Lait de coco', 'Compote de pommes', 'Raisins secs', 'Gingembre moulu', 'Coquillettes', 'Thon', 'Haricots rouges', 'Beurre de cacahuète', 'Ananas en boîte', 'Pain au lait', 'Tomates pelées', 'Purée de noisettes', 'Bouillon de poulet', 'Nouilles de riz'], congel: ['Épinards surgelés', 'Glace vanille', 'Steak haché surgelé'] };
  for (const [z, l] of Object.entries(t)) for (const x of l) assert.strictEqual(F.zoneOf(x), z, x);
  assert.strictEqual(F.zoneOf('Truc'), null);
});
check('Conservation : ananas 8 jours, jus de citron ouvert 30 jours, bocal sec sans alerte', () => {
  assert.deepStrictEqual([F.keepDays('Ananas'), F.keepDays('Fraises'), F.keepDays('Riz')], [8, 3, null]);
  assert.deepStrictEqual([S.openDays('Jus de citron'), S.openDays('Jus d’orange'), S.openDays('Boîte de thé'), S.openDays('Boîte de tomates')], [30, 3, null, 3]);
  assert.strictEqual(S.limit({ n: 'Crème', zone: 'frigo', o: '2027-01-01', x: '2027-01-09' }), '2027-01-09');
  assert.ok(F.risky({ n: 'Jambon', zone: 'frigo' }) && !F.risky({ n: 'Ananas', zone: 'fl' }) && !F.risky({ n: 'Riz', zone: 'plac' }) && F.risky({ n: 'Reste : riz', zone: 'frigo', rs: true }));
});
check('Achats : une taille qui existe', () => {
  const q = (nm, needs, s, sp) => { const d = F.decide(nm, needs, s, sp); return d.st === 'buy' ? d.qty : d.st; };
  const t = [['Beurre', ['20 g'], '1 plaquette de 250 g'], ['Beurre', ['300 g', '250 g'], '3 plaquettes de 250 g'], ['Lait demi-écrémé', ['1,82 L'], '2 bouteilles de 1 L'], ['Œufs', ['2', '5 œufs'], '1 boîte de 12'], ['Ail', ['3 gousses'], '1 tête'], ['Oignon', ['1 gros oignon', '½'], '2'], ['Filets de poulet', ['2 filets (290 g)'], '300 g'], ['Pois chiches', ['2 boîtes'], '1 boîte de 530 g'], ['Huile d’olive', ['1 filet'], '1 bouteille de 750 ml'], ['Pâte feuilletée', ['1 rouleau', '1'], '2 rouleaux'], ['Persil', ['quelques brins'], '1 botte'], ['Produit inconnu', ['20 g'], '1 paquet'], ['Riz', ['350 à 400 g'], '1 paquet de 500 g']];
  for (const [a, b, r] of t) assert.strictEqual(q(a, b, null), r, a);
  assert.strictEqual(q('Curry', ['1 c. à café'], null, true), '1 pot');
  assert.deepStrictEqual(S.qty('1 boîte de 6'), { v: 6, u: 'u' });
});
check('Achats : ce qui est chez toi n’est pas racheté, seul le manque l’est', () => {
  const st = (nm, needs, s) => F.decide(nm, needs, s).st;
  assert.strictEqual(st('Riz basmati', ['250 g'], it('Riz', 'ok', '1 kg')), 'ok');
  assert.strictEqual(st('Fond de veau', ['1 c. à soupe'], it('Fond de veau', 'low', '1')), 'ok');
  assert.strictEqual(st('Jus de citron', ['2 c. à soupe'], it('Jus de citron', 'low', '1 bouteille')), 'ok');
  assert.strictEqual(st('Jus de citron', ['2 c. à soupe'], it('Jus de citron', 'low', 'grosse bouteille')), 'check');
  assert.strictEqual(st('Semoule', ['200 g'], it('Semoule', 'unk', '')), 'check');
  assert.strictEqual(st('Crème', ['20 cl'], it('Crème', 'low', '')), 'buy');
  assert.strictEqual(st('Crème', ['20 cl'], it('Crème', 'none', '')), 'buy');
  const d = F.decide('Riz', ['800 g', '900 g'], it('Riz', 'ok', '1 kg'));
  assert.deepStrictEqual([d.qty, d.nb], ['1 paquet de 1 kg', 700]);
  assert.ok(S.score('Riz long', 'Riz basmati') && !S.score('Riz soufflé', 'Riz basmati'));
});
const m = (a, x) => ({ repas: 'diner', ap: { a }, pf: { a: 1 }, pers: 1, ...x });
check('Appétit : rien avant 3 réponses, un soir isolé ne compte pas, les restes si', () => {
  const f = (l) => F.appetite(l, 'a').f;
  assert.strictEqual(f([m(2), m(2)]), 1);
  assert.strictEqual(f([m(-2), m(0), m(0), m(0)]), 1);
  assert.strictEqual(f([m(1), m(1), m(1)]), 0.9);
  assert.strictEqual(f([m(-1), m(-1), m(-1)]), 1.1);
  assert.strictEqual(f([m(0, { pers: 2, rest: 0.5 }), m(0, { pers: 2, rest: 0.5 }), m(0, { pers: 2, rest: 0.5 })]), 0.75);
  assert.strictEqual(f([m(0, { rest: 1, inv: 2 }), m(0), m(0)]), 1);
  assert.strictEqual(f([m(0, { pf: { a: 0.9 } }), m(0, { pf: { a: 0.9 } }), m(1), m(1)]), 0.9); // se stabilise
  assert.strictEqual(f([...Array(8)].map(() => m(2, { pf: { a: 0.6 } }))), 0.6);
  assert.strictEqual(F.appetite([{ ...m(2), repas: 'gouter' }], 'a').n, 0);
});
console.log('\n' + n + ' contrôles réussis.');
