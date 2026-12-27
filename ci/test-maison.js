'use strict';
// Règles de « La maison » et lecture fine du stock (v2.3), sans réseau : node ci/test-maison.js
const assert = require('assert');
const M = require('../maisonlib'), S = require('../stocklib'), ML = require('../menulib');
let n = 0;
const check = (l, f) => { f(); n++; console.log('OK   ', l); };
const T = '2027-01-31', pq = () => M.start(M.byId('pq'), '2027-01-01');
check('Reste estimé, jamais négatif, achats comptés', () => {
  let i = M.recount(pq(), 12, '2027-01-01');
  assert.strictEqual(M.left(i, '2027-01-08'), 8);
  i = M.buy(i, 12, '2027-01-08');
  assert.strictEqual(M.left(i, '2027-01-15'), 16);
  assert.strictEqual(M.left(i, '2027-12-31'), 0);
  assert.strictEqual(M.left(M.buy(i, 12, '2027-12-31'), '2027-12-31'), 12);
  assert.strictEqual(M.left(pq(), T), null);
});
check('Rythme appris après 14 jours seulement', () => {
  const i = M.recount(pq(), 12, '2027-01-01');
  assert.deepStrictEqual([M.recount(i, 10, '2027-01-08').w, M.recount(i, 10, '2027-01-08').src], [4, 'est']);
  const r = M.recount(i, 6, '2027-01-15');
  assert.deepStrictEqual([r.w, r.src], [3, 'mes']);
  assert.strictEqual(M.recount(r, 4, '2027-01-29').w, 2);
});
check('Quantités achetées', () => {
  const c = (t, id) => M.count(t, M.byId(id));
  assert.deepStrictEqual([c('2 x 12 rouleaux', 'pq'), c('12 rouleaux', 'pq'), c('2', 'pq'), c('', 'pq'), c('1 bidon de 3 L', 'lessive'), c('40 lavages', 'lessive'), c('750 ml', 'vaisselle'), c('2 x 500 ml', 'vaisselle'), c('30 tablettes', 'tablettes')], [24, 12, 24, 12, 40, 40, 1, 2, 30]);
});
check('Reconnaissance : la maison, jamais un aliment', () => {
  const id = (x) => (M.match(x) || {}).id || null;
  assert.deepStrictEqual(['Papier toilette', 'PQ', 'Tablettes lave-vaisselle', 'Liquide vaisselle', 'Sacs poubelle 50 L', 'Croquettes chat'].map(id), ['pq', 'pq', 'tablettes', 'vaisselle', 'sacs', 'croquettes']);
  for (const x of ['Croquettes de poisson', 'Tablette de chocolat', 'Lait', 'Vinaigre blanc', 'Pâté', 'Sel fin', 'Thon', 'Café', 'Papillons', 'Cotons-tiges de bœuf'.slice(0, 0) || 'Riz']) assert.strictEqual(id(x), null, x);
});
check('Usage quotidien : une fois par jour, reste reporté', () => {
  let i = { ...M.start(M.byId('lait'), '2027-01-01'), w: 1000 }, tot = 0;
  for (let d = 2; d <= 15; d++) { const r = M.drip(i, '2027-01-' + String(d).padStart(2, '0')); i = r.i; tot += r.use; assert.strictEqual(M.drip(i, i.last).use, 0); }
  assert.ok(Math.abs(tot - 2000) <= 10, tot);
});
check('Code collé : champs inconnus ou faux ignorés', () => {
  assert.strictEqual(M.clean(null, T), null);
  const i = M.clean({ id: 'lait', w: 2000, b: -1, last: '2099-01-01', zz: 1 }, T);
  assert.deepStrictEqual([i.w, i.src, i.b, i.last, i.zz], [2000, 'toi', null, T, undefined]);
});
const J = 'Bocal de tomates au basilic et au vinaigre';
check('Nom composé : un seul produit', () => {
  assert.ok(S.score(J, 'Tomates') && !S.score(J, 'Basilic') && !S.score(J, 'Vinaigre'));
  assert.strictEqual(S.score(J, 'Tomates au basilic et au vinaigre'), 1000);
  assert.ok(!ML.spiceFits({ n: J, zone: 'plac' }, 'Basilic') && !ML.isSpice({ n: J, zone: 'plac' }));
  assert.ok(S.composed(J, 'Tomates') && !S.composed(J, 'Tomates au basilic et au vinaigre') && !S.composed('Riz', 'Riz'));
  assert.ok(!S.score('Yaourt à la vanille', 'Vanille') && !S.score('Tarte aux pommes', 'Pommes'));
});
check('Bocaux de sauce : provençale et basilic restent deux produits', () => {
  const P = 'Bocale sauce tomate provençale', B = 'Bocal sauce tomate basilic';
  for (const x of [P, B]) assert.ok(S.score(x, 'Sauce tomate') && S.composed(x, 'Sauce tomate') && !S.score(x, 'Basilic') && !ML.isSpice({ n: x, zone: 'plac' }) && S.openDays(x) === 3, x);
  assert.ok(!S.score(P, B) && !S.score(B, P) && !S.score(P, 'Herbes de Provence') && !S.score(J, 'Sauce tomate basilic'));
  assert.strictEqual(S.score(B, 'Sauce tomate basilic'), 1000);
  assert.strictEqual(S.unbox('Pot au feu'), 'Pot au feu');
});
check('Pâtes par sorte, et faux amis séparés', () => {
  for (const x of ['Coquillettes', 'Capellini', 'Penne', 'Pâtes complètes']) assert.ok(S.score(x, 'Pâtes'), x);
  assert.ok(S.score('Pâtes', 'Spaghetti') && !S.score('Coquillettes', 'Spaghetti'));
  for (const [a, b] of [['Pâte feuilletée', 'Pâtes'], ['Pâté', 'Pâtes'], ['Pommes', 'Pommes de terre'], ['Pommes de terre', 'Pommes'], ['Lait de coco', 'Lait'], ['Lait', 'Chocolat au lait'], ['Riz soufflé', 'Riz']]) assert.strictEqual(S.score(a, b), 0, a + ' / ' + b);
  assert.ok(S.score('Filets de poulet', 'Poulet') && S.score('Noix de cajou nature', 'Noix de cajou') && S.score('Lait demi-écrémé', 'Lait'));
});
check('Remarques et formats', () => {
  const a = (qty, note) => S.amount({ qty, note });
  for (const x of [['2 boîtes de 120g', ''], ['', '2 boites de 120g'], ['2', '120g egoutté'], ['2 boîtes', '120 g égoutté'], ['2', '2 boîtes de 120 g']]) assert.deepStrictEqual(a(...x), { v: 240, u: 'g' }, x.join());
  assert.deepStrictEqual(a('120g egoutté', ''), { v: 120, u: 'g' });
  assert.strictEqual(a('2 paquets', ''), null);
});
check('Niveau et produit ouvert', () => {
  assert.deepStrictEqual([S.level('Coquillettes', S.qty('100 g')), S.level('Coquillettes', S.qty('500 g')), S.level('Œufs', S.qty('3')), S.level('Riz', S.qty('0')), S.level('Riz', null)], ['low', 'ok', 'low', 'none', null]);
  assert.strictEqual(S.limit({ n: 'Lait', zone: 'frigo', d: '2027-03-01', o: '2027-01-01' }), '2027-01-04');
  assert.strictEqual(S.limit({ n: 'Lait', zone: 'frigo', d: '2027-01-02', o: '2027-01-01' }), '2027-01-02');
  assert.strictEqual(S.limit({ n: 'Riz', zone: 'plac', d: '', o: '2027-01-01' }), '');
  assert.strictEqual(S.limit({ n: 'Riz', zone: 'plac', d: '', o: '2027-01-01', od: 30 }), '2027-01-31');
  assert.strictEqual(S.openDays('Pain au lait'), null);
});
check('Quantité réellement utilisée : calcul exact, ou rien d’inventé', () => {
  const u = (t, k) => S.used(t, k);
  assert.deepStrictEqual([u('250 g', 'g'), u('2 c. à soupe', 'ml'), u('1 c. à café', 'g'), u('3 œufs', 'u'), u('½ oignon', 'u'), u('0', 'g'), u('rien', 'u'), u('20 cl', 'g'), u('3 tomates (300 g)', 'g'), u('200 g + 50 g', 'g')], [250, 30, 5, 3, 0.5, 0, 0, 200, 300, 250]);
  for (const [t, k] of [['au goût', 'g'], ['300 g', 'u'], ['1 gousse', 'g'], ['', 'g']]) assert.strictEqual(u(t, k), null, t);
  const r = (n, qty, t, note = '') => S.rest({ n, qty, note }, t);
  assert.deepStrictEqual(r('Riz', '1 kg', '250 g'), { qty: '750 g', lvl: 'ok' });
  assert.deepStrictEqual(r('Riz', '100 g', '250 g'), { qty: '', lvl: 'none' });
  assert.deepStrictEqual(r('Pois chiches', '2', '1 boîte', '120 g égoutté'), { qty: '120 g', lvl: 'ok' });
  assert.deepStrictEqual(r('Pois chiches', '2 boîtes de 120 g', '1 boîte'), { qty: '120 g', lvl: 'ok' });
  assert.deepStrictEqual(r('Thon', '3 boîtes', '1 boîte'), { qty: '2 boîtes', lvl: 'ok' });
  assert.deepStrictEqual(r('Riz', '', '0'), { same: true });
  assert.strictEqual(r('Riz', '', '250 g'), null);
  assert.strictEqual(r('Riz', '1 kg', '1 sachet'), null);
});
console.log('\n' + n + ' contrôles réussis.');
