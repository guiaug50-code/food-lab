'use strict';
// Food Lab 2.5 : rangement automatique, conservation, tailles réellement vendues, appétit appris. Sans réseau et sans IA.
// Tailles, poids à la pièce et durées sont des repères courants, pas des données de magasin.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./stocklib'));
  else root.FoyerLib = factory(root.StockLib);
})(typeof self !== 'undefined' ? self : this, function (SL) {
  const norm = SL.norm;
  const W = (t) => new RegExp(' (' + t.split(',').map((x) => norm(x)).join('|') + ')(?= )');
  const pad = (s) => ' ' + norm(s) + ' ';

  // ---------- RANGEMENT : 'frigo' | 'congel' | 'fl' | 'plac', ou null si le nom ne dit rien.
  const MEAT = 'poulet,dinde,volaille,canard,magret,pintade,coquelet,boeuf,steak,bavette,entrecote,viande,porc,veau,agneau,gigot,merguez,chipolata,saucisse,boudin,escalope,filet mignon,côtelette,rôti';
  const FISH = 'saumon,colin,cabillaud,truite,lieu,merlu,dorade,daurade,bar,sole,lotte,poisson,crevette,gamba,moule,calamar,saint jacques,seiche,poulpe,crabe';
  const HAM = 'jambon,lardon,bacon,chorizo,pancetta,guanciale,rillettes,pâté,foie gras,charcuterie';
  const MILKY = 'lait,crème,beurre,yaourt,skyr,kéfir,fromage,fromage blanc,parmesan,comté,emmental,gruyère,cheddar,mozzarella,burrata,feta,ricotta,mascarpone,reblochon,raclette,chèvre,camembert,brie,roquefort,halloumi,cottage,petit suisse';
  const R_FROZEN = W('surgelé,surgelée,surgelés,surgelées,congelé,congelée,glace,sorbet,crème glacée,glaçon');
  const R_DRYFORM = W('sec,sèche,séché,séchée,poudre,moulu,moulue,lyophilisé,déshydraté,en boîte,en conserve,en bocal,pelée,concassée,concentré,confit,au sirop,uht');
  const R_START = W('sauce,jus,huile,vinaigre,bouillon,fond,fumet,soupe,velouté,coulis,confiture,compote,sirop,farine,fécule,pâte de curry,pâte curry,pâte de miso,pâte à tartiner,beurre de cacahuète,beurre de cacao,purée de noisette,purée d amande,purée de cajou,lait de coco,crème de coco,crème de marron,lait concentré,lait en poudre,crème de tartre,nouille,galette de riz,chips,pesto,pop corn,graine,flocon,levure');
  const R_FRESH = W(MEAT + ',' + FISH + ',' + HAM + ',' + MILKY + ',oeuf,tofu,tempeh,houmous,guacamole,tzatziki,tarama,pâte feuilletée,pâte brisée,pâte sablée,pâte à pizza,gnocchi,ravioli,reste');
  const R_FL = W('ananas,banane,pomme,poire,pêche,nectarine,abricot,prune,cerise,fraise,framboise,myrtille,mûre,cassis,groseille,raisin,kiwi,mangue,papaye,litchi,grenade,fruit de la passion,melon,pastèque,orange,clémentine,mandarine,citron,citron vert,pamplemousse,figue,avocat,tomate,concombre,courgette,aubergine,poivron,carotte,brocoli,chou,chou fleur,poireau,champignon,épinard,salade,laitue,roquette,mâche,jeunes pousses,endive,haricot vert,petit pois,radis,betterave,navet,panais,céleri,fenouil,artichaut,asperge,courge,potiron,potimarron,butternut,blette,oignon,échalote,ail,pomme de terre,patate douce,gingembre,persil,coriandre,ciboulette,menthe,basilic,aneth,estragon,piment frais,pak choi,topinambour,rutabaga');
  const R_PLAC = W('riz,pâte,coquillette,spaghetti,penne,macaroni,semoule,couscous,quinoa,boulgour,lentille,pois chiche,haricot rouge,haricot blanc,pois cassé,maïs,thon,sardine,maquereau,anchois,sucre,cassonade,miel,chocolat,cacao,café,thé,infusion,biscuit,spéculoos,céréale,granola,avoine,amande,noisette,noix,cajou,pistache,cacahuète,sésame,chia,lin,pain,brioche,tortilla,wrap,biscotte,olive,cornichon,câpre,moutarde,ketchup,mayonnaise,eau,soda,vin,bière,polenta,sarrasin,edamame,vanille,caramel');
  const isShape = SL.isShape;
  function zoneOf(name) {
    const full = pad(name),
      h = pad(SL.head(name));
    if (R_FROZEN.test(full)) return 'congel';
    const tin = /^\s*(bocal|bocaux|conserve|bo[iî]te)/i.test(name);
    if (tin && !W('oeuf,fromage,camembert,reblochon').test(full)) return 'plac';
    if (R_DRYFORM.test(full) && !W('jambon,tomate confite fraîche').test(full)) return 'plac';
    if (new RegExp('^' + R_START.source).test(h)) return 'plac';
    if (isShape(name) || /^ pate $/.test(h) || / p[âa]tes /i.test(' ' + name + ' ')) return /fra[iî]ch/i.test(name) ? 'frigo' : 'plac';
    // Le premier mot reconnu décide : « Salade de thon » → salade, « Pain au lait » → pain.
    let best = null,
      at = 1e9;
    for (const [z, re] of [['frigo', R_FRESH], ['fl', R_FL], ['plac', R_PLAC]]) {
      const m = re.exec(h);
      if (m && (m.index < at || (m.index === at && m[0].length > best.l))) (at = m.index), (best = { z, l: m[0].length });
    }
    return best && best.z;
  }
  // Rangement sûr : le lait et les œufs peuvent être au placard ou au frigo selon les foyers.
  const sure = (name) => !/^ (lait|oeuf|pain|brioche|chocolat)/.test(pad(SL.head(name)));
  // Une fois ouvert, ce produit de placard va au frigo.
  const cold = (name) => SL.openDays(name, 'plac') != null;
  // Produits à risque une fois la DLC passée.
  const R_RISK = W(MEAT + ',' + FISH + ',' + HAM + ',reste');
  const risky = (s) => !!s && (!!s.rs || (s.zone !== 'plac' && s.zone !== 'congel' && s.zone !== 'fl' && R_RISK.test(pad(SL.head(s.n)))));

  // ---------- CONSERVATION des fruits et légumes entiers, en jours après l'achat (repères prudents).
  const KEEP = [
    [60, 'ail,courge,potiron,potimarron,butternut'], [45, 'oignon,échalote'], [30, 'pomme de terre'], [21, 'patate douce,carotte,gingembre,orange,clémentine,mandarine,citron,pamplemousse'],
    [30, 'pomme'], [14, 'kiwi,betterave,chou rouge,chou blanc,navet,panais'], [10, 'poire,poireau,céleri'], [8, 'ananas,poivron'],
    [7, 'tomate,concombre,courgette,aubergine,chou fleur,chou,fenouil,endive,raisin,myrtille'], [6, 'mangue,melon'],
    [5, 'banane,avocat,brocoli,champignon,haricot vert,radis,pêche,nectarine,abricot,prune,cerise,persil,coriandre,menthe,basilic,ciboulette'], [4, 'salade,laitue'], [3, 'fraise,framboise,mûre,épinard,roquette,mâche,jeunes pousses'],
  ].map(([d, t]) => [d, W(t)]);
  const keepDays = (name) => (zoneOf(name) === 'fl' ? (KEEP.find(([, re]) => re.test(pad(SL.head(name)))) || [null])[0] : null);

  // ---------- TAILLES VENDUES. u : unité de base ; s : tailles ; w : contenant ; p : poids d'une pièce ; c : condiment (se garde, s'utilise par cuillères).
  // Sans « s » mais avec « p » : vendu à la pièce. step : au poids, arrondi.
  const ROWS = [
    ['jus de citron,jus de citron vert', { u: 'ml', s: [250], w: 'bouteille', c: 1 }],
    ['fond de veau,fond de volaille,fond brun,fumet de poisson,bouillon', { u: 'g', s: [100], w: 'boîte', bare: 1, c: 1 }],
    ['sauce soja,sauce huître,nuoc mam,sauce poisson,sriracha,sauce worcestershire,vinaigre de riz,huile de sésame,sauce hoisin,tabasco,mirin', { u: 'ml', s: [150], w: 'bouteille', bare: 1, c: 1 }],
    ['vinaigre', { u: 'ml', s: [500], w: 'bouteille', c: 1 }], ['huile', { u: 'ml', s: [750], w: 'bouteille', c: 1 }],
    ['moutarde,mayonnaise,ketchup,harissa,miso,pâte de curry,pâte curry,pesto,câpre,cornichon,confiture,compote,crème de marron', { u: 'g', s: [200], w: 'pot', bare: 1, c: 1 }],
    ['miel,sirop', { u: 'g', s: [250, 500], w: 'pot', c: 1 }],
    ['concentré de tomate,tomate concentrée', { u: 'g', s: [140], w: 'boîte', c: 1 }],
    ['levure', { u: 'g', s: [50], w: 'boîte de sachets', bare: 1, c: 1 }],
    ['beurre de cacahuète,purée de noisette,purée d amande,purée de cajou', { u: 'g', s: [250, 350], w: 'pot' }],
    ['lait de coco,crème de coco', { u: 'ml', s: [200, 400], w: 'boîte' }],
    ['coulis,sauce tomate,passata,pulpe de tomate,tomate pelée,tomate concassée', { u: 'g', s: [400, 500], w: 'boîte' }],
    ['beurre', { u: 'g', s: [250, 500], w: 'plaquette' }], ['lait', { u: 'ml', s: [1000], w: 'bouteille' }], ['kéfir', { u: 'ml', s: [1000], w: 'bouteille' }],
    ['crème', { u: 'ml', s: [200, 500], w: 'brique' }], ['oeuf', { u: 'u', s: [6, 12], w: 'boîte' }],
    ['yaourt', { u: 'g', s: [500], w: 'pack de 4 pots', bare: 1, p: 125 }], ['skyr,fromage blanc', { u: 'g', s: [450, 1000], w: 'pot' }],
    ['mascarpone,ricotta', { u: 'g', s: [250, 500], w: 'pot' }], ['mozzarella', { u: 'g', s: [125], w: 'boule', p: 125 }], ['burrata', { u: 'g', s: [125], w: 'pièce', p: 125 }],
    ['fromage frais', { u: 'g', s: [150, 300], w: 'pot' }], ['feta,halloumi', { u: 'g', s: [200], w: 'paquet' }],
    ['parmesan,emmental,gruyère,comté,cheddar,fromage,chèvre', { u: 'g', s: [150, 200, 400], w: 'paquet' }], ['reblochon,camembert', { u: 'g', s: [250, 450], w: 'pièce' }],
    ['farine,sucre,cassonade', { u: 'g', s: [1000], w: 'paquet' }], ['fécule,maïzena', { u: 'g', s: [250, 400], w: 'paquet' }],
    ['vermicelle de riz,nouille,udon,soba', { u: 'g', s: [250, 500], w: 'paquet' }], ['riz soufflé', { u: 'g', s: [200], w: 'sachet' }],
    ['riz,semoule,quinoa,boulgour,lentille,polenta,flocon,avoine,couscous', { u: 'g', s: [500, 1000], w: 'paquet' }],
    ['pois chiche,haricot rouge,haricot blanc,maïs', { u: 'g', s: [265, 530], w: 'boîte' }], ['pâte feuilletée,pâte brisée,pâte sablée,pâte à pizza', { u: 'g', s: [230], w: 'rouleau', bare: 1 }],
    ['thon,sardine,maquereau', { u: 'g', s: [140], w: 'boîte' }], ['lardon', { u: 'g', s: [200], w: 'paquet' }], ['jambon,bacon', { u: 'g', s: [160], w: 'paquet de 4 tranches', bare: 1, p: 40 }], ['chorizo', { u: 'g', s: [200], w: 'pièce', bare: 1 }],
    ['tofu,tempeh', { u: 'g', s: [200, 400], w: 'paquet' }], ['tortilla,wrap', { u: 'u', s: [6, 8], w: 'paquet' }], ['pain,baguette,brioche', { u: 'u', p: 1 }],
    ['chocolat', { u: 'g', s: [100, 200], w: 'tablette' }], ['cacao', { u: 'g', s: [250], w: 'boîte' }], ['amande,noisette,noix,cajou,pistache,cacahuète,raisin sec,abricot sec,graine,sésame,chia,lin,grué', { u: 'g', s: [125, 200, 500, 1000], w: 'sachet' }],
    ['saumon fumé,truite fumée', { u: 'g', s: [150], w: 'paquet' }],
    ['steak haché', { u: 'g', step: 50, min: 200, p: 100 }], ['cuisse,haut de cuisse', { u: 'g', step: 50, min: 200, p: 200 }], [MEAT + ',' + FISH, { u: 'g', step: 50, min: 200, p: 140 }],
    ['pomme de terre', { u: 'g', s: [1000, 2000], w: '', p: 150 }], ['carotte', { u: 'g', s: [500, 1000], w: '', p: 120 }], ['champignon', { u: 'g', s: [250, 500], w: 'barquette', p: 20 }],
    ['épinard,roquette,mâche,jeunes pousses', { u: 'g', s: [125, 250, 500], w: 'sachet' }], ['haricot vert,petit pois', { u: 'g', s: [500, 1000], w: 'sachet' }],
    ['tomate cerise,fraise,framboise,myrtille,mûre', { u: 'g', s: [125, 250, 500], w: 'barquette' }],
    ['ail', { u: 'g', s: [50], w: 'tête', bare: 1, p: 5 }], ['gingembre', { u: 'g', s: [100], w: 'morceau', bare: 1 }],
    ['persil,coriandre,ciboulette,menthe,basilic,aneth,estragon,thym frais', { u: 'g', s: [30], w: 'botte', bare: 1 }], ['radis', { u: 'g', s: [250], w: 'botte', bare: 1 }],
    ['patate douce', { u: 'g', p: 300 }], ['oignon', { u: 'g', p: 120 }], ['échalote', { u: 'g', p: 30 }], ['courgette', { u: 'g', p: 220 }], ['aubergine', { u: 'g', p: 300 }], ['poivron', { u: 'g', p: 180 }], ['tomate', { u: 'g', p: 120 }],
    ['concombre', { u: 'g', p: 350 }], ['poireau', { u: 'g', p: 200 }], ['brocoli', { u: 'g', p: 450 }], ['chou fleur,chou', { u: 'g', p: 900 }], ['salade,laitue', { u: 'g', p: 300 }], ['fenouil,endive,navet,betterave,panais', { u: 'g', p: 180 }], ['butternut,courge,potiron,potimarron', { u: 'g', p: 1200 }],
    ['citron,citron vert', { u: 'g', p: 110 }], ['pomme,poire,orange', { u: 'g', p: 160 }], ['banane', { u: 'g', p: 120 }], ['avocat', { u: 'g', p: 160 }], ['mangue', { u: 'g', p: 350 }], ['ananas', { u: 'g', p: 900 }], ['kiwi', { u: 'g', p: 80 }], ['pêche,nectarine', { u: 'g', p: 140 }], ['abricot,figue,prune,clémentine', { u: 'g', p: 50 }],
  ].map(([t, r]) => [W(t), r]);
  function rowOf(name, spice) {
    if (spice && !ROWS.slice(0, 9).some(([re]) => re.test(pad(name)))) return { u: 'g', s: [40], w: 'pot', bare: 1, c: 1 };
    if (SL.isShape(name) || /p[âa]tes(?=\s|$)/i.test(name) && !/p[âa]tes? (feuillet|bris|sabl|à|de)/i.test(name)) return { u: 'g', s: [500, 1000], w: 'paquet' };
    const h = pad(SL.head(name)),
      p = pad(name),
      r = (ROWS.find(([re]) => re.test(h)) || ROWS.find(([re]) => re.test(p)) || [null, null])[1];
    // « Ananas en boîte » ne se vend pas à la pièce, « Gingembre moulu » pas au morceau.
    if (/ (moulu|moulue) | en poudre /.test(p) && !(r && r.c)) return { u: 'g', s: [40], w: 'pot', bare: 1, c: 1 };
    return r && r.p && !r.s && !r.step && /en bo[iî]te|en conserve|au sirop|^\s*(bo[iî]te|bocal)/i.test(name) ? { u: 'g', s: [400], w: 'boîte' } : r;
  }
  const NUM = /^(?:environ|≈|~)?\s*(\d+(?:\.\d+)?)/;
  const BOX = /bo[iî]te|\bpots?\b|paquet|brique|bouteille|sachet|plaquette|bocal|bocaux|conserve|pack|tablette|barquette|rouleau|botte|bouquet|t[êe]te|boule|tube|flacon/;
  // Quantité lue dans l'unité de base du produit. null = illisible (jamais inventé).
  function base(text, row) {
    const t = String(text || '').toLowerCase().replace(/,/g, '.').replace(/½/g, '0.5').replace(/¼/g, '0.25').replace(/¾/g, '0.75').replace(/(\d+)\s*\/\s*(\d+)/g, (m, a, b) => (+b ? String(+a / +b) : m)).replace(/^(une?|demi)\b/, (m) => (m === 'demi' ? '0.5' : '1')).trim();
    if (!t) return null;
    if (t.includes('+')) return t.split('+').reduce((a, x) => { const v = base(x, row); return a == null || !v ? null : { v: a.v + v.v, u: v.u }; }, { v: 0 });
    const g = SL.used(t, 'g'),
      u = row ? row.u : 'g';
    if (g != null && u !== 'u') return { v: g, u };
    const n = +(NUM.exec(t) || [])[1];
    if ((row && row.c && /filet/.test(t)) || /pinc[ée]e|trait|zeste|feuille|brin|goutte|au go[uû]t|un peu/.test(t)) return { v: n || 1, u };
    if (!(n >= 0)) return null;
    if (!row) return BOX.test(t) ? null : { v: n, u: 'u' };
    if (row.u === 'u') return { v: BOX.test(t) && row.s ? n * row.s[0] : n, u: 'u' };
    if (/gousse/.test(t)) return { v: n * 5, u };
    if (row.s && (BOX.test(t) || !row.p)) return { v: n * row.s[0], u };
    return row.p ? { v: n * row.p, u } : null;
  }
  const sum = (texts, row) => {
    let v = 0,
      u = null;
    for (const t of texts) {
      const b = base(t, row);
      if (!b || (u && b.u !== u)) return null;
      (v += b.v), (u = b.u);
    }
    return u ? { v, u } : null;
  };
  const s2 = (w, n) => (n > 1 ? w.replace(/^(\S+)/, (m) => (/s$/.test(m) ? m : m + (/eau$/.test(m) ? 'x' : 's'))) : w);
  const up = (v, k) => Math.ceil(v / k - 1e-9) * k;
  // Ce qu'on met dans le chariot pour couvrir « v » : une taille qui existe.
  function packText(name, v, u, spice) {
    const r = rowOf(name, spice);
    if (!r) return u === 'u' ? String(Math.max(1, Math.ceil(v))) : v < 100 ? '1 paquet' : SL.fmt(up(v, 50), u || 'g');
    if (r.step) return SL.fmt(Math.max(r.min, up(v, r.step)), r.u);
    if (!r.s) return String(Math.max(1, Math.ceil(v / r.p - 0.15)));
    // Le moins de surplus possible, puis le moins de paquets.
    const [n, size] = r.s.map((x) => [Math.max(1, Math.ceil((v * 0.97) / x)), x]).sort((a, b) => a[0] * a[1] - b[0] * b[1] || a[0] - b[0])[0];
    if (!r.w) return SL.fmt(n * size, r.u);
    if (r.bare) return n + ' ' + s2(r.w, n);
    return `${n} ${s2(r.w, n)} de ${SL.fmt(size, r.u)}`;
  }
  const have = (s, row) => {
    const a = SL.amount(s);
    if (a && a.u !== 'u') return row && row.u === 'u' ? null : a;
    return base(a ? String(a.v) : s.qty, row);
  };
  // Faut-il acheter ? st : 'ok' (déjà chez toi), 'check' (à vérifier chez toi), 'buy' (sur la liste).
  // needs : quantités de toutes les recettes ; s : produit du stock, ou null.
  function decide(name, needs, s, spice) {
    const r = rowOf(name, spice),
      N = sum(needs.filter(Boolean), r),
      live = s && s.lvl !== 'none';
    const buy = (net, full) => ({ st: 'buy', qty: net ? packText(name, net.v, net.u, spice) : needs.filter(Boolean).length ? packText(name, 1, r ? r.u : 'g', spice) : '', nb: net ? net.v : null, full: full ? full.v : null, u: (net || r || { u: 'g' }).u });
    if (!live) return buy(N, N);
    const H = have(s, r);
    if (N && H && (H.u === N.u || (H.u !== 'u' && N.u !== 'u'))) return H.v >= N.v * 0.9 ? { st: 'ok' } : buy({ v: N.v - H.v, u: N.u }, N);
    if (s.lvl === 'ok') return { st: 'ok' };
    if (s.lvl === 'low' && !(r && r.c)) return buy(N, N);
    return { st: 'check' };
  }

  // ---------- APPÉTIT. ap : -2 encore très faim, -1 encore faim, 0 assez, 1 trop mangé, 2 beaucoup trop mangé.
  const FEEL = [[-2, 'Encore très faim'], [-1, 'Encore un peu faim'], [0, 'C’était assez'], [1, 'Trop mangé'], [2, 'Beaucoup trop mangé']];
  const MIN = 3; // réponses avant de changer quoi que ce soit
  // Médiane des 8 derniers repas : un soir de grosse faim ne change rien à lui seul.
  function appetite(repas, k) {
    const l = [];
    for (const r of repas || []) {
      const a = r && r.ap && r.ap[k];
      if (!Number.isInteger(a) || Math.abs(a) > 2 || !['dej', 'diner'].includes(r.repas)) continue;
      const pf = (r.pf && r.pf[k]) || 1,
        n = r.pers || 1,
        left = r.inv ? 0 : Math.min(0.6, Math.max(0, r.rest || 0) / n);
      l.push(pf * (1 - 0.1 * a) * (1 - left));
      if (l.length === 8) break;
    }
    if (l.length < MIN) return { f: 1, n: l.length };
    l.sort((a, b) => a - b);
    const m = l.length >> 1,
      v = l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
    return { f: Math.min(1.5, Math.max(0.6, Math.round(v * 20) / 20)), n: l.length };
  }
  const pct = (f) => { const p = Math.round((f - 1) * 100); return p === 0 ? 'portions normales' : `portions ${Math.abs(p)} % plus ${p < 0 ? 'petites' : 'grandes'}`; };
  // Total à cuisiner, à partir d'une assiette adulte courante.
  const totals = (sumF) => ({ prot: up(sumF * 130, 10), fec: up(sumF * 75, 5), leg: up(sumF * 200, 10) });

  return { zoneOf, sure, cold, risky, keepDays, rowOf, base, have, packText, decide, FEEL, MIN, appetite, pct, totals };
});
