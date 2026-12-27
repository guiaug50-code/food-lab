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

  // Nom principal d'un produit : « Bocal de tomates au basilic et au vinaigre » → « tomates ».
  // Ce qui suit « au, à la, avec… » parfume le produit : ce n'est ni du basilic ni du vinaigre.
  const unbox = (s) => String(s).trim().replace(/^(bocal|bocaux|bo[iî]tes?|pots?|sachets?|paquets?|briques?|bouteilles?|conserves?|plaquettes?|tubes?|barquettes?)\s+(de\s+|d['’]\s*)/i, '');
  const head = (s) => unbox(s).split(/\s+(?:aux?|[àa] la|[àa] l['’]|avec|sans|go[uû]t|saveur|parfum)(?=\s|[a-zà-ÿœ])/i)[0].trim() || unbox(s);
  const composed = (name, asked) => norm(head(name)) !== norm(unbox(name)) && norm(unbox(name)) !== norm(unbox(asked));
  // Deux produits qui partagent un mot sans être la même chose (lait / lait de coco, pomme / pomme de terre).
  const OTHER = Object.entries({
    pomme: ['pomme de terre', 'jus de pomme', 'compote de pomme'],
    pate: ['pate feuilletee', 'pate brisee', 'pate sablee', 'pate a pizza', 'pate a tartiner', 'pate a tarte', 'pate de curry', 'pate curry', 'pate de miso', 'pate de campagne', 'pate d amande'],
    lait: ['lait de coco', 'lait concentre', 'lait d amande', 'lait d avoine', 'lait de soja', 'lait de riz', 'confiture de lait'],
    creme: ['creme de coco', 'creme de marron', 'creme dessert', 'creme de tartre', 'creme de riz'],
    beurre: ['beurre de cacahuete', 'beurre de cacao'],
    noix: ['noix de cajou', 'noix de coco', 'noix de muscade', 'noix de pecan'],
    riz: ['riz souffle', 'nouille de riz', 'vinaigre de riz', 'galette de riz', 'farine de riz', 'feuille de riz', 'lait de riz', 'creme de riz'],
    olive: ['huile d olive'], sesame: ['huile de sesame'], colza: ['huile de colza'], cidre: ['vinaigre de cidre'], citron: ['jus de citron'],
    poulet: ['bouillon de poulet'], boeuf: ['bouillon de boeuf'], legume: ['bouillon de legume'], fromage: ['fromage blanc'], amande: ['lait d amande', 'puree d amande', 'pate d amande'],
    noisette: ['puree de noisette', 'huile de noisette'], cacahuete: ['beurre de cacahuete'], moutarde: ['graine de moutarde'], coco: ['lait de coco', 'creme de coco'], soja: ['lait de soja', 'sauce soja'],
  }).map(([k, l]) => [norm(k), l.map(norm)]);
  const clash = (a, b) => OTHER.some(([k, l]) => (a === k && l.some((x) => has(b, x))) || (b === k && l.some((x) => has(a, x))));
  // Pâtes rangées par sorte : une recette qui demande « des pâtes » accepte n'importe laquelle.
  const SHAPE = / (coquillette|capellini|spaghetti|spaghettini|penne|fusilli|farfalle|tagliatelle|linguine|macaroni|rigatoni|torsade|torti|tortis|coude|conchiglie|orecchiette|pappardelle|fettuccine|vermicelle|bucatini|casarecce|trofie|gemelli|papillon|mezze|orzo|cavatappi|cheveux d ange) /;
  const isShape = (s) => SHAPE.test(' ' + norm(s) + ' ');
  const plainPasta = (s) => /^pate($| )/.test(norm(s)) && !/p[âa]t[ée]e?s?(\s|$)/i.test(String(s).replace(/p[âa]tes?(?=\s|$)/gi, '')) && !OTHER.find((x) => x[0] === 'pate')[1].some((x) => has(norm(s), x));
  // Note de ressemblance entre un produit du stock et un ingrédient demandé (0 = ce n'est pas lui).
  function score(stockName, asked, alias) {
    const pt = /p[âa]té/i;
    if (pt.test(stockName) !== pt.test(asked)) return 0; // « pâté » n'est pas « pâtes »
    const k = norm(asked),
      x = norm(stockName);
    if (!k || !x) return 0;
    if (x === k || norm(unbox(stockName)) === norm(unbox(asked))) return 1000;
    let best = 0;
    const kh = norm(head(asked)),
      xh = norm(head(stockName));
    if (!clash(xh, kh)) {
      if (x.length > 2 && has(kh, x)) best = x.length;
      else if (xh !== norm(unbox(stockName)) && xh.length > 2 && has(kh, xh)) best = xh.length / 2;
      if (k.length > 2 && (has(xh, k) || (x + ' ').startsWith(k + ' '))) best = Math.max(best, k.length / 2);
    }
    if ((plainPasta(asked) && isShape(stockName)) || (isShape(asked) && plainPasta(stockName) && !isShape(stockName))) best = Math.max(best, 3);
    for (const a of alias || []) best = Math.max(best, a === k ? 1000 : a.length > 2 && has(kh, a) ? a.length : k.length > 2 && has(a, k) ? k.length / 2 : 0);
    return best;
  }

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
    const n = norm(head(stockName));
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
    // « 2 boîtes de 120 g », « 3 pots (125 g) » → le total.
    const p = /^(\d+(?:\.\d+)?)\s*(?:(?:petite?s?|grande?s?|gros(?:se)?s?)\s+)?[a-zà-ÿœ]{3,}\.?\s*(?:de\s+|d['’]\s*|x\s*)?\(?\s*(\d+(?:\.\d+)?)\s*(kg|g|litres?|l|cl|ml)(?![a-zà-ÿ])/.exec(String(q || '').toLowerCase().replace(/,/g, '.').replace(/[≈~]/g, '').trim());
    if (p) {
      const z = one(p[2] + ' ' + p[3]);
      return z && { v: +p[1] * z.v, u: z.u };
    }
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
  // Quantité d'un produit en lisant aussi sa remarque : « 2 » + « 120 g égoutté » → 240 g.
  function amount(s) {
    const a = qty(s.qty),
      b = qty(s.note);
    if (a && a.u !== 'u') return a;
    if (b && b.u !== 'u') {
      if (!String(s.qty || '').trim()) return b;
      const k = a ? a.v : +(/^\s*(\d+)/.exec(s.qty) || [])[1];
      const whole = /^\s*\d+\s*([x×]|[a-zà-ÿœ]{3,}\s*(de|d['’]|\())/i.test(s.note); // la remarque donne déjà le total
      return k ? { v: whole ? b.v : k * b.v, u: b.u } : a;
    }
    return a;
  }
  const fmt = (v, u) => {
    const r = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
    return u === 'u' ? r(v) : v >= 1000 ? r(v / 1000) + (u === 'g' ? ' kg' : ' L') : Math.round(v) + ' ' + u;
  };
  // Niveau tiré d'une quantité écrite à la main : sous un repas pour deux environ, c'est « Un peu ».
  const LOW = [
    [/ (pate|riz|semoule|quinoa|boulgour|lentille|farine|pomme de terre) /, { g: 250 }],
    [/ (poulet|dinde|boeuf|porc|veau|saumon|colin|cabillaud|crevette|poisson|steak) /, { g: 250, u: 1 }],
    [/ (fromage|parmesan|comte|emmental|cheddar|beurre) /, { g: 80 }],
    [/ oeuf /, { u: 4 }], [/ (lait|jus|eau) /, { ml: 500 }], [/ (creme|huile|vinaigre|sauce) /, { ml: 100, g: 100 }],
  ];
  function level(name, a) {
    if (!a) return null;
    if (a.v <= 0) return 'none';
    const n = ' ' + norm(isShape(name) ? 'pâtes' : name) + ' ',
      f = LOW.find(([re, o]) => re.test(n) && o[a.u] != null);
    return a.v < (f ? f[1][a.u] : { g: 100, ml: 150, u: 2 }[a.u]) ? 'low' : 'ok';
  }
  // Une fois ouvert : nombre de jours conseillé au frais, prudent. L'emballage a toujours raison.
  const OPEN = [
    [/ (lait|jus|creme|kefir|lait de coco|creme de coco) /, 3, / (creme de marron|lait concentre|lait en poudre|creme dessert) /],
    [/ (jambon|lardon|bacon|dinde fumee|blanc de poulet|charcuterie|pate de campagne|rillette|saumon fume|truite fumee) /, 3],
    [/ (pesto|houmou|guacamole|tzatziki|tarama) /, 3],
    [/ (skyr|yaourt|fromage blanc|fromage frai|ricotta|mascarpone|mozzarella|burrata|feta|cottage) /, 3],
    [/ (sauce tomate|coulis|couli|passata|concentre de tomate|pulpe de tomate|bouillon liquide|soupe|compote) /, 3],
    [/ (tofu|tempeh|salade|roquette|mache|jeune pousse) /, 3],
  ];
  function openDays(name, zone) {
    if (zone === 'congel') return null;
    const n = ' ' + norm(head(name)) + ' ';
    const f = OPEN.find(([re, , no]) => re.test(n) && !(no && no.test(n)));
    if (f) return f[1];
    return /^(bocal|bocaux|bo[iî]tes?|conserves?)\s/i.test(String(name).trim()) ? 3 : null;
  }
  // Date à respecter : la plus proche entre la date écrite et « ouvert le » + jours conseillés.
  function limit(s) {
    const n = s.o ? (s.od > 0 ? s.od : openDays(s.n, s.zone)) : null;
    if (!n || s.zone === 'congel') return s.d || '';
    const d = new Date(s.o + 'T12:00');
    d.setDate(d.getDate() + n);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return s.d && s.d < k ? s.d : k;
  }
  // Un ingrédient de lot est-il chez toi ? oui | verifier | non
  function itemState(lot, stock, todayKey) {
    const key = keyOf(lot[0]);
    const found = stock.filter((s) => fits(key, s.n) && s.r !== false).sort((a, b) => (RANK[b.lvl] || 0) - (RANK[a.lvl] || 0));
    const live = found.filter((s) => s.lvl !== 'none' && !(s.d && todayKey && s.d < todayKey));
    if (!live.length) return { n: lot[0], q: lot[1], st: 'non' };
    const need = qty(lot[1]);
    if (need) {
      const qs = live.map(amount);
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
      else if (s.lvl === 'low' || s.lvl === 'unk' || composed(s.n, g.n)) check.push(g);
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
  // Bases sœurs, interrogées seulement si la base alimentaire ne connaît pas le code : maison, hygiène, animaux.
  const otherUrls = (code) => ['openproductsfacts', 'openbeautyfacts', 'openpetfoodfacts'].map((h) => 'https://world.' + h + '.org/api/v2/product/' + code + '.json?fields=' + FIELDS);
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
  return { head, unbox, composed, score, isShape, amount, fmt, level, openDays, limit, otherUrls, norm, KEYS, keyOf, fits, isReserved, qty, itemState, lotState, daysTo, lotDue, shortage, DRIVE, driveRay, barcode, productUrl, product };
});
