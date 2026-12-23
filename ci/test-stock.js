'use strict';
// Règles de stock de Food Lab 2.0, sans réseau, données fictives : node ci/test-stock.js
const assert = require('assert');
const L = require('../stocklib');
let n = 0;
const check = (label, fn) => {
  n++;
  fn();
  console.log('OK   ', label);
};
const LOT = [['Farine T80', '560 g', 'Épicerie'], ['Œufs', '14', 'Frais'], ['Skyr nature', '1,4 kg', 'Frais'], ['Kiwis', '7', 'Fruits et légumes'], ['Riz soufflé nature', '280 g', 'Épicerie'], ['Sucre', '56 g (facultatif)', 'Épicerie']];
const p = (n, lvl = 'ok', qty = '', x = {}) => ({ id: n, n, lvl, qty, d: '', ...x });
const T = '2027-01-10';
check('Réserve : produits propres aux lots, jamais les produits de base ni les voisins', () => {
  for (const x of ['Farine T80', 'Skyr', 'Kiwi', 'Riz soufflé']) assert.ok(L.isReserved(p(x), LOT), x);
  for (const x of ['Farine', 'Œufs', 'Riz basmati', 'Sucre', 'Poulet']) assert.ok(!L.isReserved(p(x), LOT), x);
});
check('Réserve : le choix à la main gagne toujours', () => {
  assert.ok(!L.isReserved(p('Skyr', 'ok', '', { r: false }), LOT));
  assert.ok(L.isReserved(p('Œufs', 'ok', '', { r: true }), LOT));
});
check('Quantités comparables, et rien d’inventé sinon', () => {
  assert.deepStrictEqual(L.qty('1,4 kg'), { v: 1400, u: 'g' });
  assert.deepStrictEqual(L.qty('2 x 500 g'), { v: 1000, u: 'g' });
  assert.deepStrictEqual(L.qty('500 g + 500 g'), { v: 1000, u: 'g' });
  assert.deepStrictEqual(L.qty('1 L'), { v: 1000, u: 'ml' });
  assert.deepStrictEqual(L.qty('6'), { v: 6, u: 'u' });
  for (const x of ['', '2 paquets', '½ pot', '4 sachets de 11 g', '500 g + 2']) assert.strictEqual(L.qty(x), null, x);
});
const full = [p('Farine T80', 'ok', '1 kg'), p('Œufs', 'ok', '18'), p('Skyr', 'ok', '1,5 kg'), p('Kiwis', 'ok', '8'), p('Riz soufflé', 'ok')];
check('Lot complet : tout est là, le facultatif ne bloque pas', () => assert.ok(L.lotState(LOT, full, T).ready));
check('Lot : trop peu, périmé, épuisé ou à vérifier', () => {
  const st = L.lotState(LOT, [p('Farine T80', 'ok', '300 g'), p('Œufs', 'none'), p('Skyr', 'ok', '2 kg', { d: '2027-01-09' }), p('Kiwis', 'unk'), p('Riz soufflé')], T);
  assert.deepStrictEqual(st.missing.map((x) => x.n), ['Farine T80', 'Œufs', 'Skyr nature']);
  assert.deepStrictEqual(st.check.map((x) => x.n), ['Kiwis']);
  assert.ok(!st.ready);
});
check('Séance : jour fixe et moment de préparer', () => {
  assert.strictEqual(L.daysTo(0, 0), 0);
  assert.strictEqual(L.daysTo(0, 6), 1);
  assert.strictEqual(L.daysTo(3, 4), 6);
  assert.ok(L.lotDue(null, 3) && L.lotDue(0, 3) && L.lotDue(9, 3));
  assert.ok(!L.lotDue(10, 3));
});
check('Manquants : absent, épuisé ou réservé ; peu ou inconnu = à vérifier', () => {
  const st = [p('Riz'), p('Skyr'), p('Tomate', 'low'), p('Oignon', 'none')];
  const find = (x) => st.find((s) => L.norm(s.n) === L.norm(x));
  const r = L.shortage(['Riz', 'Skyr', 'Tomates', 'Oignon', 'Poulet', 'Sel'].map((n) => ({ n })), find, (s) => L.isReserved(s, LOT), ['sel']);
  assert.deepStrictEqual(r.missing.map((x) => x.n), ['Skyr', 'Oignon', 'Poulet']);
  assert.ok(r.missing[0].res);
  assert.deepStrictEqual(r.check.map((x) => x.n), ['Tomates']);
  assert.deepStrictEqual(r.have.map((x) => x.n), ['Riz']);
});
check('Rayons du drive', () => {
  const t = { 'Filets de poulet': 'Boucherie et poisson', Lardons: 'Charcuterie', 'Crème fraîche': 'Crémerie et œufs', 'Lait de coco': 'Épicerie salée', Farine: 'Épicerie sucrée et petit-déj', 'Pain complet': 'Boulangerie', 'Jus de pomme': 'Boissons', 'Bouillon de poulet': 'Épicerie salée', 'Purée d’amande': 'Épicerie sucrée et petit-déj' };
  for (const [k, v] of Object.entries(t)) assert.strictEqual(L.driveRay(k, ''), v, k);
  assert.strictEqual(L.driveRay('Myrtilles', 'Surgelés'), 'Surgelés');
  assert.strictEqual(L.driveRay('Courgettes', 'Fruits et légumes'), 'Fruits et légumes');
  assert.strictEqual(L.driveRay('Truc', 'Frais'), 'Crémerie et œufs');
  assert.strictEqual(L.driveRay('Truc', undefined), 'Autre');
  for (const k of Object.values(t)) assert.ok(L.DRIVE.includes(k));
});
check('Code-barres : chiffre de contrôle', () => {
  assert.strictEqual(L.barcode('3017620422003'), '3017620422003');
  assert.strictEqual(L.barcode('036000291452'), '0036000291452');
  assert.strictEqual(L.barcode('96385074'), '96385074');
  for (const x of ['3017620422004', '123', '', null]) assert.strictEqual(L.barcode(x), null);
});
check('Fiche produit : nom, quantité, zone, et seul le numéro dans l’adresse', () => {
  assert.deepStrictEqual(L.product({ status: 1, product: { product_name_fr: 'Skyr nature', quantity: '450 g', categories_tags: ['en:dairies'] } }), { n: 'Skyr nature', qty: '450 g', zone: 'frigo' });
  assert.strictEqual(L.product({ product: { product_name: 'Petits pois', categories_tags: ['en:frozen-vegetables'] } }).zone, 'congel');
  assert.strictEqual(L.product({ status: 0 }), null);
  assert.strictEqual(L.product(null), null);
  assert.match(L.productUrl('3017620422003'), /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/3017620422003\.json\?fields=[a-z_,]+$/);
});
console.log('\n' + n + ' contrôles réussis.');
