'use strict';
// Food Lab 2.3 : produits de la maison et aliments consommés hors recettes. Règles sans réseau et sans IA.
// Les rythmes sont des moyennes prudentes pour 2 personnes, à ajuster : ils s'affichent comme « estimation ».
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./stocklib'));
  else root.MaisonLib = factory(root.StockLib);
})(typeof self !== 'undefined' ? self : this, function (SL) {
  const norm = SL.norm;
  const LEAD = 10; // jours restants à partir desquels on propose d'en racheter
  // [id, nom, unité au singulier, unité au pluriel, usage par semaine à 2 (null = trop variable), taille d'un paquet, reconnaissance]
  const CATS = [
    ['Cuisine et vaisselle', [
      ['tablettes', 'Tablettes lave-vaisselle', 'tablette', 'tablettes', 3.2, 40, /(tablette|pastille|capsule|dose)s? .*(lave )?vaisselle/],
      ['vaisselle', 'Liquide vaisselle', 'bouteille', 'bouteilles', 0.08, 1, /(liquide|produit) vaisselle/],
      ['selregen', 'Sel régénérant', 'paquet', 'paquets', 0.1, 1, /sel (regenerant|(pour )?lave vaisselle)/],
      ['rincage', 'Liquide de rinçage', 'bouteille', 'bouteilles', 0.02, 1, /liquide (de )?rincage/],
      ['eponges', 'Éponges', 'éponge', 'éponges', 0.5, 3, /eponge/],
      ['essuietout', 'Essuie-tout', 'rouleau', 'rouleaux', 0.75, 4, /essuie tout|sopalin/],
      ['sacs', 'Sacs poubelle', 'sac', 'sacs', 3, 20, /sac (a )?poubelle/],
      ['cuisson', 'Papier cuisson', 'rouleau', 'rouleaux', 0.1, 1, /papier (de )?cuisson|papier sulfurise/],
      ['film', 'Film ou papier alu', 'rouleau', 'rouleaux', 0.04, 1, /film (alimentaire|etirable)|papier alu/],
      ['sacscongel', 'Sacs congélation', 'sac', 'sacs', null, 30, /(sac|sachet) (de )?congelation/],
    ]],
    ['Toilettes et salle de bain', [
      ['pq', 'Papier toilette', 'rouleau', 'rouleaux', 4, 12, /papier (toilette|hygienique|wc)|^pq$/],
      ['mouchoirs', 'Mouchoirs', 'paquet', 'paquets', 2, 15, /mouchoir/],
      ['dentifrice', 'Dentifrice', 'tube', 'tubes', 0.2, 1, /dentifrice/],
      ['brosses', 'Brosses à dents', 'brosse', 'brosses', 0.17, 2, /brosse a dent|brosse dent/],
      ['douche', 'Gel douche', 'flacon', 'flacons', 0.5, 1, /gel douche|savon douche/],
      ['shampoing', 'Shampoing', 'flacon', 'flacons', 0.2, 1, /shampo+ing/],
      ['savon', 'Savon pour les mains', 'flacon', 'flacons', 0.33, 1, /savon/],
      ['deo', 'Déodorant', 'flacon', 'flacons', 0.25, 1, /deodorant/],
      ['rasoirs', 'Rasoirs ou lames', 'lame', 'lames', null, 4, /rasoir|lame de rasage/],
      ['cotons', 'Cotons', 'paquet', 'paquets', null, 1, /coton/],
      ['protections', 'Protections hygiéniques', 'pièce', 'pièces', null, 20, /protection hygienique|serviette hygienique|tampon/],
    ]],
    ['Linge et ménage', [
      ['lessive', 'Lessive', 'dose', 'doses', 3.5, 40, /lessive/],
      ['adoucissant', 'Adoucissant', 'dose', 'doses', null, 40, /adoucissant/],
      ['multi', 'Nettoyant multi-usage', 'bouteille', 'bouteilles', 0.08, 1, /nettoyant|multi usage|multi surface/],
      ['wc', 'Gel WC', 'bouteille', 'bouteilles', 0.1, 1, /gel wc|bloc wc/],
      ['vinaigre', 'Vinaigre ménager', 'bouteille', 'bouteilles', 0.15, 1, /vinaigre (blanc )?menager/],
    ]],
    ['Animaux', [
      ['litiere', 'Litière', 'sac', 'sacs', null, 1, /litiere/],
      ['croquettes', 'Croquettes', 'sac', 'sacs', null, 1, /^croquette$|croquette.* (chat|chien|chaton)/],
      ['patee', 'Pâtée', 'sachet', 'sachets', null, 12, /patee/],
    ]],
    // Reliés au stock alimentaire : l'appli baisse la quantité du stock chaque jour, en plus des recettes.
    ['Aliments utilisés hors recettes', [
      ['lait', 'Lait', 'ml', 'ml', null, 1000], ['cafe', 'Café', 'g', 'g', null, 250], ['the', 'Thé', 'u', 'u', null, 25],
      ['eau', 'Eau en bouteille', 'ml', 'ml', null, 9000], ['jus', 'Jus de fruits', 'ml', 'ml', null, 1000], ['beurre', 'Beurre', 'g', 'g', null, 250],
      ['oeufs', 'Œufs', 'u', 'u', null, 12], ['yaourts', 'Yaourts', 'u', 'u', null, 8], ['cereales', 'Céréales', 'g', 'g', null, 500], ['pain', 'Pain', 'u', 'u', null, 1],
    ], true],
  ].map(([cat, l, food]) => ({ cat, food: !!food, l: l.map(([id, n, u1, u, w, pack, re]) => ({ id, n, u1, u, w, pack, re, food: !!food })) }));
  const FLAT = CATS.flatMap((c) => c.l);
  const FIRST = ['pq', 'tablettes', 'vaisselle', 'lait'];
  const byId = (id) => FLAT.find((x) => x.id === id) || null;
  const start = (x, today) => ({ id: x.id, n: x.n, u1: x.u1, u: x.u, w: x.w, src: x.w == null ? '' : 'est', pack: x.pack, food: !!x.food, b: null, bt: '', add: 0, last: today, acc: 0 });
  const first = (today) => FIRST.map((id) => start(byId(id), today));
  // Produit de la maison reconnu par son nom (jamais un aliment), sinon produit ajouté à la main.
  function match(name, items) {
    const n = norm(name);
    if (!n) return null;
    const own = (items || []).find((i) => !i.food && !byId(i.id) && norm(i.n) === n);
    return own || FLAT.find((x) => x.re && x.re.test(n)) || null;
  }
  const between = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5)) : 0);
  // Reste estimé = dernier comptage + achats − usage depuis le comptage. null = jamais compté.
  const raw = (i, today) => i.b + (i.add || 0) - ((i.w || 0) * between(i.bt, today)) / 7;
  const left = (i, today) => (i.b == null ? null : Math.max(0, raw(i, today)));
  const daysFor = (v, w) => (v == null || !w ? null : Math.floor((v / w) * 7 + 1e-9));
  // Comptage à la main : si au moins 14 jours sont passés, le vrai rythme remplace peu à peu l'estimation.
  function recount(i, val, today) {
    const d = between(i.bt, today),
      used = i.b == null ? 0 : i.b + (i.add || 0) - val,
      o = { ...i, b: val, bt: today, add: 0 };
    if (d >= 14 && used > 0) {
      const m = (used / d) * 7;
      o.w = Math.round((i.src === 'mes' && i.w ? (i.w + m) / 2 : m) * 1000) / 1000;
      o.src = 'mes';
    }
    return o;
  }
  function buy(i, q, today) {
    if (i.b == null || raw(i, today) < 0) return { ...i, b: q, bt: today, add: 0 };
    return { ...i, add: (i.add || 0) + q };
  }
  // « 2 x 12 rouleaux » → 24 ; « 1 bidon de 3 L » → 1 paquet ; « 2 » → 2 paquets.
  function count(text, i) {
    const t = ' ' + String(text || '').toLowerCase().replace(/,/g, '.').replace(/(\d+(?:\.\d+)?)\s*(ml|cl|kg|l|g|m|cm|litres?)(?![a-zà-ÿ])/g, ' ') + ' ';
    const nums = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((x) => x > 0);
    if (!nums.length) return i.pack || 1;
    const all = nums.reduce((a, x) => a * x, 1);
    const words = { dose: 'dose|lavage', tablette: 'tablette|pastille|capsule|lavage|dose' }[i.u1] || norm(i.u1 || '');
    const unit = words && new RegExp('(^| )(' + words + ')( |$)').test(norm(t));
    return nums.length > 1 || unit ? all : all * (i.pack || 1);
  }
  const num = (v) => String(Math.round(v * (v < 10 ? 10 : 1)) / (v < 10 ? 10 : 1)).replace('.', ',');
  const show = (v, i) => (i.food ? SL.fmt(v, i.u) : num(v) + ' ' + (v >= 2 ? i.u : i.u1));
  const time = (d) => (d < 14 ? d + ' jour' + (d > 1 ? 's' : '') : d < 70 ? Math.round(d / 7) + ' semaines' : Math.round(d / 30) + ' mois');
  function pace(i) {
    if (!i.w) return '';
    return i.food || i.w >= 1 ? show(i.w, i) + ' par semaine' : '1 ' + i.u1 + ' tient environ ' + time(Math.round(7 / i.w));
  }
  // Aliment suivi : ce qu'il faut retirer du stock depuis le dernier passage (le reste est reporté).
  function drip(i, today) {
    const d = between(i.last, today);
    if (!i.w || !d) return { i: { ...i, last: today }, use: 0 };
    const want = (i.w * d) / 7 + (i.acc || 0),
      step = i.u === 'u' ? 1 : 10,
      use = Math.floor(want / step + 1e-9) * step;
    return { i: { ...i, last: today, acc: Math.round((want - use) * 1000) / 1000 }, use };
  }
  // Lecture d'une sauvegarde ou d'un code de réglages : rien d'autre que ces champs.
  function clean(x, today, old) {
    if (!x || typeof x !== 'object') return null;
    const c = byId(String(x.id || '')),
      n = String(x.n || (c && c.n) || '').trim().slice(0, 80);
    if (!n) return null;
    const pos = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 && v < 1e6 ? v : null),
      day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') && v <= today ? v : '');
    const o = old || (c ? start(c, today) : { id: 'x-' + (norm(n).replace(/ /g, '-') || 'x'), n, u1: 'unité', u: 'unités', w: null, src: '', pack: 1, food: false, b: null, bt: '', add: 0, last: today, acc: 0 });
    const r = { ...o, n };
    if (!c && !old) for (const k of ['u1', 'u']) if (typeof x[k] === 'string' && x[k].trim()) r[k] = x[k].trim().slice(0, 20);
    if (pos(x.w)) (r.w = x.w), (r.src = ['est', 'mes'].includes(x.src) ? x.src : 'toi');
    if (pos(x.pack)) r.pack = x.pack;
    if (pos(x.b) != null) (r.b = x.b), (r.bt = day(x.bt) || today), (r.add = pos(x.add) || 0);
    if (day(x.last)) r.last = x.last;
    if (pos(x.acc)) r.acc = x.acc;
    if (typeof x.off === 'boolean') r.off = x.off;
    return r;
  }
  return { LEAD, CATS, byId, start, first, match, between, left, daysFor, recount, buy, count, show, num, time, pace, drip, clean };
});
