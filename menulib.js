'use strict';
// Food Lab 2.2 : goûts par personne, épices et contrôle du menu. Règles sans réseau et sans IA.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./stocklib'));
  else root.MenuLib = factory(root.StockLib);
})(typeof self !== 'undefined' ? self : this, function (SL) {
  const norm = SL.norm;
  const has = (text, key) => (' ' + text + ' ').includes(' ' + key + ' ');
  const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  // ---------- GOÛTS : « note » = personne principale (comme avant la 2.2), « note2 » = l'autre personne.
  const LIKE = 7,
    AVOID = 4;
  const note = (v) => (Number.isInteger(v) && v >= 1 && v <= 10 ? v : null);
  // Résumé calculé sur TOUS les plats notés ; un plat noté plusieurs fois compte pour sa moyenne.
  function tastes(repas) {
    const one = (f) => {
      const by = new Map();
      for (const r of repas || []) {
        const v = note(r && r[f]),
          k = v && norm(r.titre || '');
        if (!k) continue;
        const a = by.get(k) || { titre: flat(r.titre), sum: 0, n: 0 };
        a.sum += v;
        a.n++;
        by.set(k, a);
      }
      const all = [...by.values()].map((x) => ({ titre: x.titre, n: x.n, moy: Math.round((x.sum / x.n) * 10) / 10 }));
      return {
        total: all.length,
        aimes: all.filter((x) => x.moy >= LIKE).sort((a, b) => b.moy - a.moy),
        eviter: all.filter((x) => x.moy <= AVOID).sort((a, b) => a.moy - b.moy),
      };
    };
    return { a: one('note'), b: one('note2') };
  }
  // ---------- INGRÉDIENTS AIMÉS OU NON (v2.4) : listes écrites à la main, une par personne.
  const list = (t) => [...new Map(String(t || '').split(/[,;\n]+/).map(flat).filter(Boolean).map((x) => [norm(x), x.slice(0, 60)])).entries()].filter(([k]) => k).map(([, x]) => x).slice(0, 60);
  // Premier ingrédient refusé contenu dans ce nom (« Feta AOP émiettée » contient « feta »), sinon ''.
  const refused = (name, list) => { const k = norm(name || ''); return (list || []).find((x) => has(k, norm(x))) || ''; };
  // Repas à deux. commun : à écarter du plat ; part : refusé par une seule personne, donc possible à part pour l'autre.
  function shared(nonA, nonB) {
    const only = (l, o) => l.filter((x) => !refused(x, o));
    return { commun: list([...nonA, ...nonB].join(',')), partA: only(nonB, nonA), partB: only(nonA, nonB) };
  }

  // Un plat noté n'est jamais effacé ; les plats sans note sont gardés parmi les « max » derniers.
  const keepMeals = (repas, max) => repas.filter((r, i) => i < max || note(r.note) || note(r.note2));

  // ---------- ÉPICES : [identifiant, nom affiché, noms reconnus]. Fin de nom libre (« Curry madras »).
  const SPICES = [
    ['Épices', [
      ['paprika', 'Paprika', ['paprika', 'paprika doux']], ['paprikaf', 'Paprika fumé', ['paprika fume']], ['cumin', 'Cumin', ['cumin', 'graine de cumin']],
      ['curry', 'Curry', ['curry', 'poudre de curry']], ['curcuma', 'Curcuma', ['curcuma']], ['cannelle', 'Cannelle', ['cannelle', 'baton de cannelle']],
      ['gingembre', 'Gingembre moulu', ['gingembre moulu', 'gingembre en poudre']], ['muscade', 'Muscade', ['muscade', 'noix de muscade']],
      ['coriandre', 'Coriandre moulue', ['coriandre moulue', 'coriandre en poudre', 'graine de coriandre']], ['piment', 'Piment en poudre', ['piment', 'piment en poudre', 'piment fort', 'piment de cayenne', 'poivre de cayenne']],
      ['espelette', 'Piment d’Espelette', ['piment d espelette']], ['garam', 'Garam masala', ['garam masala']], ['ras', 'Ras el-hanout', ['ras el hanout', 'ra el hanout']],
      ['quatre', 'Quatre-épices', ['quatre epice', '4 epice']], ['cinq', 'Cinq-épices', ['cinq epice', '5 epice']], ['girofle', 'Clous de girofle', ['clou de girofle', 'girofle']],
      ['cardamome', 'Cardamome', ['cardamome']], ['safran', 'Safran', ['safran']], ['anis', 'Anis étoilé', ['anis etoile', 'badiane']],
      ['ail', 'Ail en poudre', ['ail en poudre', 'ail semoule', 'ail moulu', 'poudre d ail']], ['oignon', 'Oignon en poudre', ['oignon en poudre', 'oignon semoule', 'poudre d oignon']],
      ['vanille', 'Vanille', ['vanille', 'extrait de vanille', 'gousse de vanille', 'arome vanille']], ['sumac', 'Sumac', ['sumac']], ['zaatar', 'Zaatar', ['zaatar', 'za atar']],
    ]],
    ['Herbes sèches', [
      ['provence', 'Herbes de Provence', ['herbe de provence']], ['thym', 'Thym', ['thym']], ['laurier', 'Laurier', ['laurier', 'feuille de laurier']], ['origan', 'Origan', ['origan']],
      ['basilic', 'Basilic', ['basilic']], ['romarin', 'Romarin', ['romarin']], ['persil', 'Persil', ['persil']], ['ciboulette', 'Ciboulette', ['ciboulette']],
      ['aneth', 'Aneth', ['aneth']], ['menthe', 'Menthe', ['menthe']], ['estragon', 'Estragon', ['estragon']],
    ]],
    ['Condiments', [
      ['moutarde', 'Moutarde', ['moutarde']], ['soja', 'Sauce soja', ['sauce soja']], ['balsamique', 'Vinaigre balsamique', ['vinaigre balsamique']], ['vcidre', 'Vinaigre de cidre', ['vinaigre de cidre']],
      ['vvin', 'Vinaigre de vin', ['vinaigre de vin']], ['vriz', 'Vinaigre de riz', ['vinaigre de riz']], ['nuocmam', 'Nuoc-mâm', ['nuoc mam', 'sauce nuoc mam', 'sauce poisson']],
      ['huitre', 'Sauce huître', ['sauce huitre', 'sauce aux huitre', 'sauce d huitre']], ['sriracha', 'Sriracha', ['sriracha', 'sauce sriracha']], ['harissa', 'Harissa', ['harissa']],
      ['ketchup', 'Ketchup', ['ketchup']], ['mayo', 'Mayonnaise', ['mayonnaise', 'mayo']], ['worcester', 'Sauce Worcestershire', ['sauce worcestershire', 'worcestershire', 'sauce worcester']],
      ['hsesame', 'Huile de sésame', ['huile de sesame']], ['patecurry', 'Pâte de curry', ['pate de curry', 'pate curry']], ['miso', 'Miso', ['miso', 'pate de miso']],
      ['bouillon', 'Bouillon cube', ['bouillon', 'bouillon cube', 'cube de bouillon', 'bouillon de poulet', 'bouillon de volaille', 'bouillon de legume', 'bouillon de boeuf']],
    ]],
  ].map(([cat, l]) => ({ cat, l: l.map(([id, n, w]) => ({ id, n, w: w.map(norm) })) }));
  const FLAT = SPICES.flatMap((c) => c.l.map((x) => ({ ...x, herb: c.cat === 'Herbes sèches' })));
  // Un plat ou un produit frais qui porte un nom d'épice n'est pas une épice (« Curry de poulet », « Persil frais »).
  const NOTSP = / (poulet|boeuf|porc|legume|crevette|saumon|thon|riz|nouille|pate|glace|chip|pizza|yaourt|miel|roll|frai|fraiche|surgele|surgelee|bouquet|botte|plant) /;
  function spiceId(name, zone) {
    if (zone === 'fl' || zone === 'congel') return null;
    const n = norm(name);
    if (!n) return null;
    let best = null,
      len = 0;
    for (const x of FLAT) {
      if (x.herb && zone === 'frigo') continue;
      for (const w of x.w) {
        if (w.length <= len || !(n === w || n.startsWith(w + ' '))) continue;
        if (NOTSP.test(' ' + n.slice(w.length).trim() + ' ')) continue;
        best = x.id;
        len = w.length;
      }
    }
    return best;
  }
  // Choix à la main (ep true ou false) d'abord, sinon reconnaissance par le nom.
  const isSpice = (s) => !!s && (typeof s.ep === 'boolean' ? s.ep : !!spiceId(s.n, s.zone));
  // Un produit du stock qui est une épice peut-il répondre à l'ingrédient demandé ? (« Riz » ≠ « Vinaigre de riz »)
  function spiceFits(s, name) {
    const a = spiceId(s.n, s.zone),
      b = spiceId(name),
      x = norm(s.n),
      k = norm(name);
    if (x === k) return true;
    if (a) return b ? a === b : !/ (frai|fraiche) /.test(' ' + k + ' ') && has(k, x);
    return b ? has(norm(SL.head(s.n)), k) : true;
  }
  // Lignes de l'écran « Mes épices » : la liste courante, reliée au stock, puis les épices ajoutées.
  function spiceRows(stock) {
    const mine = stock.filter(isSpice),
      used = new Set();
    const cats = SPICES.map((c) => ({
      cat: c.cat,
      rows: c.l.map((x) => {
        const s = mine.find((y) => !used.has(y.id) && spiceId(y.n, y.zone) === x.id) || null;
        if (s) used.add(s.id);
        return { id: x.id, n: s ? s.n : x.n, s };
      }),
    }));
    const rest = mine.filter((s) => !used.has(s.id)).map((s) => ({ id: '', n: s.n, s }));
    return rest.length ? [...cats, { cat: 'Ajoutées par toi', rows: rest }] : cats;
  }

  // ---------- CONTRÔLE DU MENU
  const STOP = /^(au|aux?|a|la|le|les?|l|d|de|du|des?|et|en|sur|avec|facon|maison|express|leger|legere|rapide|cremeux|cremeuse|croustillant|croustillante|fondant|fondante|gourmand|gourmande|petit|petite|grand|grande|son|sa|ses?)$/;
  const words = (t) => new Set(norm(t).split(' ').filter((w) => w && !STOP.test(w)));
  function sameDish(a, b) {
    const x = words(a),
      y = words(b);
    if (!x.size || !y.size) return false;
    const inter = [...x].filter((w) => y.has(w)).length;
    return inter / (x.size + y.size - inter) >= 0.75;
  }
  // Mots trompeurs retirés avant de chercher protéine, légume et féculent.
  const clean = (s) =>
    (' ' + norm(s) + ' ')
      .replace(/ (steak|steak hache|filet mignon|saucisse|jambon|lardon|bacon)( vegetal| vegetarien)?( de| d)?(?= (porc|veau|agneau|canard|poulet|dinde|volaille|boeuf|thon|saumon|tofu|soja|lentille|poi chiche) )/g, ' ')
      .replace(/ (bouillon|fond|fumet|graisse|jus|sauce|cube) (de |d |aux? )?(poulet|volaille|boeuf|veau|canard|poisson|huitre|legume|viande)(?= )/g, ' ')
      .replace(/ (nouille|pate|tagliatelle)( fraiche)? aux? oeuf(?= )/g, ' $1 ')
      .replace(/ (concentre de tomate|tomate concentree?|vinaigre de riz|vinaigre de vin|huile de [a-z]+|lait d [a-z]+|lait de [a-z]+|pate de curry|pate de miso|pate curry|nuoc mam|beurre de cacahuete|(poudre|puree) d (ail|oignon|amande))(?= )/g, ' ');
  const PROT = [
    ['canard', /canard|magret/], ['agneau', /agneau|gigot|merguez/], ['veau', /veau/],
    ['porc', /porc|jambon|lardon|bacon|chorizo|chipolata|saucisse|saucisson|pancetta|filet mignon|guanciale/],
    ['volaille', /poulet|dinde|volaille|pintade|coquelet/],
    ['bœuf', /boeuf|steak|bavette|entrecote|viande hachee|rumsteck|paleron/],
    ['fruits de mer', /crevette|gamba|moule|calamar|encornet|poulpe|saint jacque|seiche|crabe/],
    ['poisson', /poisson|saumon|colin|cabillaud|thon|truite|lieu|sardine|maquereau|merlu|dorade|daurade|bar|sole|haddock|hareng|eglefin|lotte/],
    ['tofu', /tofu|tempeh|seitan/],
    ['légumes secs', /lentille|poi chiche|haricot (rouge|blanc|noir)|poi casse|feve|falafel|edamame/],
    ['œufs', /oeuf|omelette|frittata/],
    ['fromage', /feta|halloumi|mozzarella|burrata|ricotta|chevre|comte|reblochon|raclette|cheddar|emmental|gruyere|skyr|fromage blanc|cottage/],
  ].map(([k, re]) => [k, new RegExp(' (' + re.source + ')(?= )', 'g')]);
  // Légume sec, œuf ou fromage : protéine principale seulement s'il n'y a ni viande, ni poisson, ni tofu.
  const MAIN = 9;
  function protein(meal) {
    const find = (text, list) => {
      let best = null,
        at = 1e9;
      for (const [k, re] of list) {
        re.lastIndex = 0;
        const m = re.exec(text);
        if (m && m.index < at) (at = m.index), (best = k);
      }
      return best;
    };
    const t = clean(meal.titre),
      g = clean((meal.ing || []).map((x) => x.n).join(' | '));
    const big = PROT.slice(0, MAIN),
      small = PROT.slice(MAIN);
    return find(t, big) || find(g, big) || find(t, small) || find(g, small);
  }
  const VEG = / (legume|carotte|courgette|aubergine|poivron|brocoli|chou|champignon|epinard|salade|laitue|tomate|concombre|haricot (vert|beurre|plat)|petit poi|poireau|navet|radi|betterave|courge|potiron|potimarron|butternut|celeri|fenouil|endive|artichaut|asperge|blette|bette|roquette|mache|panai|pousse|kale|avocat|cresson|rutabaga|topinambour|pak choi|bok choy|gombo|chou fleur|ratatouille|crudite|poi gourmand|coeur de palmier|salsifi)(?= )/;
  const STARCH = / (riz|risotto|pate|nouille|udon|soba|ramen|vermicelle|spaghetti|tagliatelle|penne|coquillette|macaroni|fusilli|lasagne|gnocchi|semoule|couscous|boulgour|quinoa|pomme de terre|patate|puree|frite|pain|baguette|brioche|tortilla|wrap|pita|naan|burger|bun|polenta|mai|avoine|flocon|orge|epeautre|sarrasin|crepe|galette|lentille|poi chiche|haricot (rouge|blanc|noir)|orzo|millet)(?= )/;
  const all = (m) => clean(m.titre + ' | ' + (m.ing || []).map((x) => x.n).join(' | '));
  const vegetable = (m) => VEG.test(all(m));
  const starch = (m) => STARCH.test(all(m));
  const snack = (m) => /recup|apre la seance|apre seance|collation|gouter/.test(norm((m.moment || '') + ' ' + (m.titre || '')));

  const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const utc = (k) => Date.parse(k + 'T00:00:00Z');
  const addDays = (k, n) => new Date(utc(k) + n * 864e5).toISOString().slice(0, 10);
  // « mardi 22/12 », « demain », « mardi » → date ; sinon null, sans deviner.
  function mealDate(jour, today) {
    const m = /(\d{1,2})\s*[/.-]\s*(\d{1,2})/.exec(String(jour || ''));
    if (m) {
      const y = +today.slice(0, 4);
      return (
        [y - 1, y, y + 1]
          .map((yy) => yy + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'))
          .filter((k) => Number.isFinite(utc(k)) && addDays(k, 0) === k && Math.abs(utc(k) - utc(today)) < 60 * 864e5)
          .sort((a, b) => Math.abs(utc(a) - utc(today)) - Math.abs(utc(b) - utc(today)))[0] || null
      );
    }
    const n = norm(jour);
    if (/aujourd|ce (soir|midi)/.test(n)) return today;
    if (has(n, 'demain')) return addDays(today, has(n, 'apre') ? 2 : 1);
    const w = DAYS.findIndex((d) => has(n, d));
    return w < 0 ? null : addDays(today, (w - new Date(utc(today)).getUTCDay() + 7) % 7);
  }
  const slot = (m) => (/diner|soir/.test(norm(m.moment)) ? 19.5 : /dejeuner|midi/.test(norm(m.moment)) ? 12.5 : null);
  // Repas qui suit une séance. Séance du soir ou sans heure : le dîner du jour est pris avant, on regarde le lendemain.
  function after(list, s) {
    const h = s.time ? +s.time.slice(0, 2) + +s.time.slice(3, 5) / 60 : null;
    const same = h != null && h < 17 ? list.find((x) => x.d === s.date && x.h != null && x.h > h) : null;
    return same || list.find((x) => x.d === addDays(s.date, 1)) || null;
  }
  const fr = (k) => DAYS[new Date(utc(k)).getUTCDay()] + ' ' + +k.slice(8) + '/' + +k.slice(5, 7);
  // meals : [{ jour, moment, titre, ing: [{ n }] }] ; ctx : { history: [titres], sessions: [{ date, time }], today }.
  // Rend ok (règles tenues), ko (à corriger) et flou (impossible à contrôler : dit tel quel).
  function checkMenu(meals, ctx) {
    const ko = [],
      flou = [],
      ok = [];
    const nm = (i) => '« ' + flat(meals[i].titre) + ' »';
    const main = meals.map((m, i) => ({ m, i, d: mealDate(m.jour, ctx.today), h: slot(m) })).filter((x) => !snack(x.m));
    const rule = (label, fn) => {
      const a = ko.length,
        b = flou.length;
      fn();
      if (ko.length === a && flou.length === b) ok.push(label);
    };
    const bad = (k, i, txt) => ko.push({ k, i, txt });
    if (!main.length) return { ok, ko, flou: ['menu vide'] };
    rule('aucun plat déjà vu', () =>
      main.forEach((x, p) => {
        const twin = main.slice(0, p).find((y) => sameDish(y.m.titre, x.m.titre));
        if (twin) return bad('repete', x.i, `${nm(x.i)} revient deux fois dans ce menu`);
        const old = (ctx.history || []).find((t) => sameDish(t, x.m.titre));
        if (old) bad('repete', x.i, `${nm(x.i)} : plat déjà vu récemment${norm(old) === norm(x.m.titre) ? '' : ` (${flat(old)})`}`);
      }),
    );
    // gouts : [{ nom, non: [ingrédients] }] = les personnes qui mangent. Un ingrédient « pour » une seule personne est servi à part.
    const eat = (ctx.gouts || []).filter((g) => g && g.non && g.non.length);
    if (eat.length)
      rule('vos ingrédients refusés sont écartés', () =>
        meals.forEach((m, i) => {
          for (const g of eat)
            for (const x of m.ing || []) {
              const r = x.pour && norm(x.pour) !== norm(g.nom) ? '' : refused(x.n, g.non);
              if (r) return bad('gout', i, `${nm(i)} contient « ${flat(x.n)} », que ${g.nom} n’aime pas`);
            }
        }),
      );
    rule('protéine différente d’un repas à l’autre', () => {
      const pr = main.map((x) => protein(x.m));
      main.forEach((x, p) => {
        if (!pr[p]) flou.push(`protéine de ${nm(x.i)} non reconnue`);
        else if (p && pr[p] === pr[p - 1]) bad('proteine', x.i, `${nm(main[p - 1].i)} puis ${nm(x.i)} : deux fois de suite ${pr[p]}`);
      });
    });
    rule('un légume à chaque repas', () => main.forEach((x) => vegetable(x.m) || bad('legume', x.i, `${nm(x.i)} : pas de légume`)));
    const ses = (ctx.sessions || []).filter((s) => s && s.date);
    if (ses.length) {
      let seen = 0;
      const a = ko.length,
        b = flou.length;
      if (main.some((x) => !x.d)) flou.push('récupération après séance : jour d’un repas illisible');
      else
        for (const s of ses) {
          const rec = meals.some((m) => snack(m) && /recup|seance/.test(norm(m.moment + ' ' + m.titre)) && mealDate(m.jour, ctx.today) === s.date);
          const x = after(main, s);
          if (rec) seen++;
          if (rec || !x) continue;
          seen++;
          const miss = [protein(x.m) ? '' : 'une protéine', starch(x.m) ? '' : 'un féculent'].filter(Boolean);
          if (miss.length) bad('recup', x.i, `${nm(x.i)} suit la séance de ${fr(s.date)} : il manque ${miss.join(' et ')} pour récupérer`);
        }
      if (seen && ko.length === a && flou.length === b) ok.push('repas de récupération après la séance');
    }
    return { ok, ko, flou };
  }
  // Repas corrigés par l'IA remis à leur place (jour et moment d'origine gardés).
  function mergeFix(meals, fixed) {
    const out = meals.slice();
    for (const f of Array.isArray(fixed) ? fixed : []) {
      const i = f && Number.isInteger(f.numero) ? f.numero - 1 : -1;
      if (!meals[i] || !flat(f.titre) || !Array.isArray(f.ingredients) || !f.ingredients.length) continue;
      const { numero, ...r } = f;
      out[i] = { ...r, jour: meals[i].jour, moment: meals[i].moment };
    }
    return out;
  }
  return { LIKE, AVOID, note, tastes, keepMeals, SPICES, spiceId, isSpice, spiceFits, spiceRows, sameDish, protein, vegetable, starch, mealDate, checkMenu, mergeFix, list, refused, shared };
});
