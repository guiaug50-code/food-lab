'use strict';
// Food Lab 2.0 : règles de stock sans réseau (réserves petits-déj et goûters, séance, menu, rayons, codes-barres).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StockLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .replace(/œ/g, 'oe')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’'`-]/g, ' ')
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w))
      .join(' ');
  const has = (text, key) => (' ' + text + ' ').includes(' ' + key + ' ');

  // Ingrédient d'un lot → mots à trouver dans le nom du produit. « base » : produit courant de la cuisine,
  // jamais réservé en entier d'office (sinon plus d'œufs ni de beurre pour les repas).
  const KEYS = [
    ['farine t80', ['farine t80', 'farine semi complete']],
    ['farine t55', ['farine t55', 'farine t45', 'farine de ble', '=farine'], true],
    ['flocon', ['flocon d avoine', 'avoine']],
    ['levure chimique', ['levure chimique']],
    ['levure boulangere', ['levure boulangere', 'levure seche']],
    ['puree de noisette', ['puree de noisette']],
    ['chocolat noir', ['chocolat noir']],
    ['graine de chia', ['chia']],
    ['graine de courge', ['graine de courge']],
    ['graine de sesame', ['sesame']],
    ['lin moulu', ['lin']],
    ['amande effilee', ['amande effilee']],
    ['amande nature', ['amande nature', 'amande entiere', '=amande']],
    ['noix de cajou', ['cajou']],
    ['cerneaux de noix', ['cerneaux de noix', '=noix']],
    ['riz souffle', ['riz souffle']],
    ['edamame', ['edamame']],
    ['pois chiche grille', ['pois chiche grille']],
    ['grue de cacao', ['grue de cacao', 'eclat de feve de cacao']],
    ['skyr', ['skyr']],
    ['kefir', ['kefir']],
    ['mangue', ['mangue']],
    ['ananas', ['ananas']],
    ['kiwi', ['kiwi']],
    ['myrtille', ['myrtille']],
    ['banane', ['banane']],
    ['pomme golden', ['=pomme', 'pomme golden', 'pomme granny'], true],
    ['gingembre', ['gingembre'], true],
    ['oeuf', ['oeuf'], true],
    ['beurre', ['=beurre', 'beurre doux', 'beurre demi sel'], true],
    ['lait', ['=lait', 'lait demi ecreme', 'lait entier', 'lait ecreme'], true],
    ['sucre', ['=sucre', 'sucre blanc', 'sucre en poudre', 'sucre roux'], true],
    ['miel', ['miel'], true],
    ['vanille', ['vanille'], true],
    ['paprika', ['paprika'], true],
  ].map(([k, words, base]) => ({ k: norm(k), words: words.map((w) => (w[0] === '=' ? '=' + norm(w.slice(1)) : norm(w))), base: !!base }));
  const keyOf = (lotName) => {
    const n = norm(lotName);
    return KEYS.find((x) => has(n, x.k)) || { k: n, words: [n], base: false };
  };
  const fits = (key, stockName) => {
    const n = norm(stockName);
    if (key.k === 'gingembre' && / (moulu|poudre) /.test(' ' + n + ' ')) return false; // l'épice ne remplace pas le frais
    return key.words.some((w) => (w[0] === '=' ? n === w.slice(1) : has(n, w)));
  };
  const RANK = { ok: 3, low: 2, unk: 1, none: 0 };

  // Réserve : choix à la main (s.r = true ou false) d'abord, sinon tout produit propre aux lots.
  function isReserved(s, lots) {
    if (!s) return false;
    if (typeof s.r === 'boolean') return s.r;
    return lots.some((l) => {
      const k = keyOf(l[0]);
      return !k.base && fits(k, s.n);
    });
  }
  // Quantité simple « 1,4 kg », « 560 g », « 14 », « 2 x 500 g » → { v, u } ; sinon null.
  function qty(q) {
    const parts = String(q || '').split('+').map(one);
    if (parts.some((x) => !x) || parts.some((x) => x.u !== parts[0].u)) return null;
    return { v: parts.reduce((t, x) => t + x.v, 0), u: parts[0].u };
  }
  function one(q) {
    const t = String(q || '')
      .toLowerCase()
      .replace(/,/g, '.')
      .replace(/[≈~]/g, '')
      .replace(/\(.*?\)/g, ' ')
      .trim();
    const m = /^(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|litres?|l|cl|ml|)(?![a-zà-ÿ])/.exec(t);
    if (!m) return null;
    const rest = t.slice(m[0].length).trim();
    let u = m[3] || '',
      v = (m[1] ? +m[1] : 1) * +m[2];
    if (!u && rest) return null; // « 2 paquets », « 4 sachets » : pas comparable
    if (u === 'kg') (v *= 1000), (u = 'g');
    if (/^l/.test(u)) (v *= 1000), (u = 'ml');
    if (u === 'cl') (v *= 10), (u = 'ml');
    return { v, u: u || 'u' };
  }
  // Un ingrédient de lot est-il chez toi ? oui | verifier | non
  function itemState(lot, stock, todayKey) {
    const key = keyOf(lot[0]);
    const found = stock.filter((s) => fits(key, s.n) && s.r !== false).sort((a, b) => (RANK[b.lvl] || 0) - (RANK[a.lvl] || 0));
    const live = found.filter((s) => s.lvl !== 'none' && !(s.d && todayKey && s.d < todayKey));
    if (!live.length) return { n: lot[0], q: lot[1], st: 'non' };
    const need = qty(lot[1]);
    if (need) {
      const qs = live.map((s) => qty(s.qty));
      if (qs.every((x) => x && x.u === need.u)) {
        const sum = qs.reduce((a, x) => a + x.v, 0);
        return { n: lot[0], q: lot[1], st: sum >= need.v ? 'oui' : 'non', have: live.map((s) => s.qty).join(' + ') };
      }
    }
    return { n: lot[0], q: lot[1], st: live[0].lvl === 'ok' ? 'oui' : 'verifier' };
  }
  const optional = (lot) => /facultatif|au goût/.test(lot[1] || '');
  function lotState(lot, stock, todayKey) {
    const all = lot.map((l) => ({ ...itemState(l, stock, todayKey), ray: l[2], opt: optional(l) }));
    const missing = all.filter((x) => x.st === 'non' && !x.opt),
      check = all.filter((x) => x.st === 'verifier' && !x.opt);
    return { all, missing, check, ready: !missing.length && !check.length };
  }
  // Prochaine séance au jour choisi (0 = dimanche), aujourd'hui compris : nombre de jours.
  const daysTo = (weekday, from) => (((weekday - from) % 7) + 7) % 7;
  // Un lot est à préparer si les portions ne tiennent pas jusqu'à la séance de la semaine suivante.
  const lotDue = (left, toSession) => !left || left < toSession + 7;

  // Ce qui manque pour une liste d'ingrédients [{ n, q }]. find : recherche du stock de l'appli.
  function shortage(ing, find, reserved, basics) {
    const missing = [],
      check = [],
      have = [];
    for (const g of ing || []) {
      const k = norm(g.n || '');
      if (!k || (basics || []).includes(k)) continue;
      const s = find(g.n);
      if (!s || s.lvl === 'none' || (reserved && reserved(s))) missing.push(s && s.lvl !== 'none' ? { ...g, res: true } : g);
      else if (s.lvl === 'low' || s.lvl === 'unk') check.push(g);
      else have.push(g);
    }
    return { missing, check, have };
  }

  const DRIVE = ['Fruits et légumes', 'Boucherie et poisson', 'Charcuterie', 'Crémerie et œufs', 'Boulangerie', 'Surgelés', 'Épicerie salée', 'Épicerie sucrée et petit-déj', 'Boissons', 'Hygiène et maison', 'Autre'];
  function driveRay(name, ray) {
    const n = norm(name),
      t = (re) => re.test(' ' + n + ' ');
    if (ray === 'Surgelés' || t(/ surgele/)) return 'Surgelés';
    if (t(/ (papier toilette|essuie tout|lessive|savon|shampo|dentifrice|eponge|sac poubelle|liquide vaisselle) /)) return 'Hygiène et maison';
    if (t(/ (sauce|bouillon|conserve|coulis|concentre|epice|vinaigre|huile|curry|chip) /)) return 'Épicerie salée';
    if (t(/ (lait de coco|creme de coco) /)) return 'Épicerie salée';
    if (t(/ (eau|jus|soda|sirop|biere|vin|cafe|the|limonade) /) && !t(/ jus de (citron|viande) /)) return 'Boissons';
    if (t(/ (jambon|lardon|bacon|chorizo|saucisson|rillette|pate de campagne|foie gra) /)) return 'Charcuterie';
    if (t(/ (puree de|beurre de cacahuete|flocon|avoine|farine|sucre|cassonade|miel|chocolat|cacao|confiture|levure|vanille|chia|lin|riz souffle|amande|noisette|noix|cajou|sesame|graine|granola|biscuit|speculoo) /)) return 'Épicerie sucrée et petit-déj';
    if (t(/ (pain|brioche|baguette|tortilla|wrap) /)) return 'Boulangerie';
    if (t(/ (poulet|dinde|boeuf|porc|veau|agneau|canard|steak|chipolata|merguez|saucisse|saumon|colin|cabillaud|thon frai|crevette|poisson|truite|lieu) /)) return 'Boucherie et poisson';
    if (t(/ (oeuf|lait|beurre|creme|yaourt|skyr|kefir|fromage|parmesan|comte|cheddar|emmental|mozzarella|burrata|feta|reblochon|mascarpone|ricotta|pate feuilletee|pate brisee) /)) return 'Crémerie et œufs';
    if (ray === 'Fruits et légumes') return ray;
    if (ray === 'Frais') return 'Crémerie et œufs';
    if (ray === 'Épicerie') return 'Épicerie salée';
    return 'Autre';
  }

  // Code-barres alimentaire : EAN-13, EAN-8 ou UPC-A avec chiffre de contrôle juste.
  function barcode(x) {
    let c = String(x || '').replace(/\D/g, '');
    if (c.length === 12) c = '0' + c;
    if (c.length !== 13 && c.length !== 8) return null;
    const d = [...c].map(Number),
      last = d.pop();
    const sum = d.reverse().reduce((a, v, i) => a + v * (i % 2 ? 1 : 3), 0);
    return (10 - (sum % 10)) % 10 === last ? c : null;
  }
  // Seule donnée envoyée : le numéro du code-barres, à la base publique Open Food Facts.
  const FIELDS = 'product_name_fr,product_name,generic_name_fr,quantity,categories_tags';
  const productUrl = (code) => 'https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=' + FIELDS;
  function product(json) {
    const p = json && json.status !== 0 && json.product;
    if (!p) return null;
    const n = String(p.product_name_fr || p.product_name || p.generic_name_fr || '').trim().slice(0, 80);
    if (!n) return null;
    const cat = (Array.isArray(p.categories_tags) ? p.categories_tags : []).join(' ');
    const zone = /frozen/.test(cat)
      ? 'congel'
      : /canned|dried|legumes-seeds/.test(cat)
        ? 'plac'
        : /fresh-(fruits|vegetables)/.test(cat)
          ? 'fl'
          : /dairies|yogurts|cheeses|meats|fishes|fresh|eggs|butters/.test(cat)
            ? 'frigo'
            : 'plac';
    return { n, qty: String(p.quantity || '').trim().slice(0, 60), zone };
  }
  return { norm, KEYS, keyOf, fits, isReserved, qty, itemState, lotState, daysTo, lotDue, shortage, DRIVE, driveRay, barcode, productUrl, product };
});
