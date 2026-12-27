'use strict';
// Règles de stock de Food Lab 2.0, sans réseau, données fictives : node ci/test-stock.js
const assert = require('assert');
const L = require('../stocklib');
const M = require('../menulib');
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
  assert.deepStrictEqual(L.qty('4 sachets de 11 g'), { v: 44, u: 'g' }); // v2.3 : le format est multiplié
  for (const x of ['', '2 paquets', '½ pot', '500 g + 2']) assert.strictEqual(L.qty(x), null, x);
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
// ---------- v2.2 : goûts, épices, contrôle du menu
check('Goûts : par personne, sur tous les plats, moyenne si noté plusieurs fois', () => {
  const r = [...Array(60)].map((_, i) => ({ titre: 'Plat ' + (i + 10), note: null }));
  r.push({ titre: 'Gratin', note: 9, note2: 3 }, { titre: 'gratins', note: 6 }, { titre: 'Soupe', note: 2 }, { titre: 'Vieux', note: '9' });
  const t = M.tastes(r);
  assert.deepStrictEqual(t.a.aimes, [{ titre: 'Gratin', n: 2, moy: 7.5 }]);
  assert.deepStrictEqual(t.a.eviter.map((x) => x.titre), ['Soupe']);
  assert.deepStrictEqual(t.b.eviter.map((x) => x.titre), ['Gratin']);
  assert.strictEqual(M.keepMeals(r, 10).length, 13);
});
check('Épices reconnues, plats et produits frais laissés dans le stock', () => {
  const ok = { 'Paprika doux': 'paprika', 'Paprika fumé de la Vera': 'paprikaf', 'Moutarde de Dijon': 'moutarde', 'Vinaigre de riz': 'vriz', 'Gingembre moulu': 'gingembre', 'Pâte de curry rouge': 'patecurry' };
  for (const [k, v] of Object.entries(ok)) assert.strictEqual(M.spiceId(k, 'plac'), v, k);
  for (const k of ['Curry de poulet', 'Persil frais', 'Gingembre', 'Pâtes', 'Riz', 'Ail', 'Miel', 'Graines de sésame']) assert.strictEqual(M.spiceId(k, 'plac'), null, k);
  assert.strictEqual(M.spiceId('Basilic', 'fl'), null);
  for (const c of M.SPICES) for (const x of c.l) assert.strictEqual(M.spiceId(x.n, 'plac'), x.id, x.n);
  assert.ok(!M.isSpice(p('Cumin', 'ok', '', { zone: 'plac', ep: false })) && M.isSpice(p('Mélange', 'ok', '', { ep: true })));
});
check('Une épice ne remplace pas un autre ingrédient', () => {
  const s = (n) => p(n, 'ok', '', { zone: 'plac' });
  assert.ok(!M.spiceFits(s('Vinaigre de riz'), 'Riz') && !M.spiceFits(s('Riz'), 'Vinaigre de riz') && !M.spiceFits(s('Ail en poudre'), 'Ail') && !M.spiceFits(s('Curry'), 'Pâte de curry') && !M.spiceFits(s('Coriandre moulue'), 'Coriandre fraîche'));
  assert.ok(M.spiceFits(s('Paprika'), 'Paprika doux') && M.spiceFits(s('Riz'), 'Riz basmati') && M.spiceFits(s('Bouillon cube'), 'Bouillon de poulet'));
  assert.strictEqual(L.itemState(['Gingembre frais', '28 g'], [s('Gingembre moulu')], T).st, 'non');
});
check('Écran épices : chaque épice du stock apparaît une fois, rien n’est perdu', () => {
  const st = [p('Paprika'), p('Paprika doux'), p('Cumin', 'unk'), p('Maison', 'ok', '', { ep: true }), p('Riz')];
  const ids = M.spiceRows(st).flatMap((c) => c.rows).filter((x) => x.s).map((x) => x.s.id);
  assert.deepStrictEqual(ids.sort(), ['Cumin', 'Maison', 'Paprika', 'Paprika doux']);
});
const meal = (jour, moment, titre, ...i) => ({ jour, moment, titre, ing: i.map((n) => ({ n })) });
check('Protéine, légume et féculent : reconnus sans se faire piéger', () => {
  const f = (t, ...i) => { const m = meal('', '', t, ...i); return [M.protein(m), M.vegetable(m), M.starch(m)]; };
  assert.deepStrictEqual(f('Riz sauté', 'Riz', 'Œufs', 'Bouillon de poulet', 'Petits pois'), ['œufs', true, true]);
  assert.deepStrictEqual(f('Pâtes au concentré de tomate', 'Pâtes', 'Concentré de tomate', 'Oignon', 'Ail'), [null, false, true]);
  assert.deepStrictEqual(f('Steak de porc', 'Steaks de porc', 'Chou'), ['porc', true, false]);
  assert.deepStrictEqual(f('Bol maïs et lentilles', 'Maïs', 'Lentilles', 'Radis'), ['légumes secs', true, true]);
  assert.strictEqual(f('Nouilles', 'Nouilles aux œufs', 'Tofu')[0], 'tofu');
  assert.strictEqual(f('Poulet au chorizo', 'Chorizo', 'Poulet')[0], 'volaille');
});
check('Dates du menu lues sans deviner', () => {
  assert.strictEqual(M.mealDate('mardi 12/01', T), '2027-01-12');
  assert.strictEqual(M.mealDate('jeudi 31/12', T), '2026-12-31');
  assert.strictEqual(M.mealDate('mardi', T), '2027-01-12');
  assert.strictEqual(M.mealDate('demain', T), '2027-01-11');
  assert.strictEqual(M.mealDate('bientôt', T), null);
  assert.strictEqual(M.mealDate('31/02', T), null);
});
const GOOD = [meal('lundi 11/01', 'Dîner', 'Poulet au citron', 'Poulet', 'Riz', 'Courgettes'), meal('mardi 12/01', 'Déjeuner', 'Saumon et lentilles', 'Saumon', 'Lentilles', 'Carottes'), meal('mardi 12/01', 'Dîner', 'Omelette du soir', 'Œufs', 'Épinards')];
const CTX = { today: T, history: ['Tajine'], sessions: [{ date: '2027-01-11', time: '20:30' }] };
check('Menu correct : tout est vérifié', () => {
  const r = M.checkMenu(GOOD, CTX);
  assert.deepStrictEqual([r.ko, r.flou, r.ok.length], [[], [], 4]);
});
check('Menu à revoir : chaque défaut est trouvé', () => {
  const bad = [GOOD[0], meal('mardi 12/01', 'Déjeuner', 'Dinde rôtie', 'Dinde', 'Beurre'), meal('mercredi 13/01', 'Dîner', 'Tajine maison', 'Agneau', 'Carottes')];
  assert.deepStrictEqual(M.checkMenu(bad, CTX).ko.map((x) => x.k + x.i), ['repete2', 'proteine1', 'legume1', 'recup1']);
  const lunch = M.checkMenu([meal('lundi 11/01', 'Dîner', 'Poulet courgette', 'Poulet', 'Courgettes')], { ...CTX, sessions: [{ date: '2027-01-11', time: '10:00' }] });
  assert.deepStrictEqual(lunch.ko.map((x) => x.k), ['recup']);
});
check('Contrôle honnête : ce qui n’est pas lisible est dit, la collation ne compte pas comme repas', () => {
  const r = M.checkMenu([meal('un jour', 'Dîner', 'Surprise', 'Truc', 'Carottes')], CTX);
  assert.deepStrictEqual([r.ko.length, r.flou.length], [0, 2]);
  assert.ok(!r.ok.some((x) => /protéine|récup/.test(x)));
  const c = M.checkMenu([GOOD[0], meal('lundi 11/01', 'Après la séance', 'Skyr et banane', 'Skyr', 'Banane'), meal('mardi 12/01', 'Déjeuner', 'Salade de thon', 'Thon', 'Salade')], CTX);
  assert.deepStrictEqual(c.ko, []);
});
check('Correction : seuls les repas valides sont remplacés, jour et moment gardés', () => {
  const m = [{ jour: 'a', moment: 'b', titre: 'x', ingredients: [] }, { jour: 'c', moment: 'd', titre: 'y', ingredients: [] }];
  const r = M.mergeFix(m, [{ numero: 2, jour: 'z', moment: 'z', titre: 'Neuf', ingredients: [{ nom: 'Riz' }] }, { numero: 9, titre: 'q', ingredients: [{}] }, { numero: 1, titre: '', ingredients: [{}] }, null]);
  assert.strictEqual(r[0], m[0]);
  assert.deepStrictEqual(r[1], { jour: 'c', moment: 'd', titre: 'Neuf', ingredients: [{ nom: 'Riz' }] });
  assert.strictEqual(M.mergeFix(m, undefined).length, 2);
});
check('Goûts à deux : refus écartés du plat commun, version de l’autre à part', () => {
  assert.deepStrictEqual(M.list(' Feta, betterave ;feta\n Olives '), ['feta', 'betterave', 'Olives']);
  assert.deepStrictEqual([M.refused('Feta AOP émiettée', ['feta']), M.refused('Fétuque', ['feta']), M.refused('Olive noire', ['Olives'])], ['feta', '', 'Olives']);
  const s = M.shared(['betterave', 'foie'], ['feta', 'foie']);
  assert.deepStrictEqual([s.commun, s.partA, s.partB], [['betterave', 'foie', 'feta'], ['feta'], ['betterave']]);
  const G = [{ nom: 'Alix', non: ['betterave'] }, { nom: 'Sam', non: ['feta'] }];
  const one = (x) => M.checkMenu([{ jour: 'lundi 11/01', moment: 'Dîner', titre: 'Salade de poulet', ing: [{ n: 'Poulet' }, { n: 'Courgettes' }, { n: 'Riz' }, x] }], { ...CTX, sessions: [], gouts: G }).ko.filter((k) => k.k === 'gout').length;
  assert.deepStrictEqual([one({ n: 'Feta AOP' }), one({ n: 'Feta AOP', pour: 'Alix' }), one({ n: 'Feta AOP', pour: 'Sam' }), one({ n: 'Persil' })], [1, 0, 1, 0]);
});
console.log('\n' + n + ' contrôles réussis.');
