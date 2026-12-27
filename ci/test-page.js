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
      await p.click('[data-fin=skyr]');
      assert.strictEqual((await read(p, 'stock')).find((s) => s.id === 'skyr').lvl, 'none');
    });
    await check('Carnet : recettes faisables et manquants ajoutés aux courses', async () => {
      await p.click('#carnet summary');
      assert.match(await p.textContent('#carnet .ci'), /Poulet laqué soja-miel, maïs et semoule.*Tout est en stock/s);
      await p.click('#carnet [data-cb] >> nth=0');
      assert.ok((await read(p, 'courses')).length > 0);
      assert.ok((await wide(p)) <= 0);
    });
    await check('Séance : jour réglable et courses manquantes', async () => {
      await go(p, 'courses'); await p.click('#rout summary');
      const d = String((new Date().getDay() + 1) % 7);
      await p.selectOption('#sessD', d);
      assert.strictEqual(await read(p, 'prepJour'), +d);
      await go(p, 'cuisiner');
      assert.match(await p.textContent('#alerts'), /à préparer demain.*Il manque/s);
      await p.click('[data-rl=pdj]');
      assert.match(await p.textContent('#alerts'), /sont sur ta liste ou en commande/);
    });
    await check('Liste par rayon du drive', async () => {
      await go(p, 'courses');
      const r = await p.locator('#clist h3.ray').allTextContents();
      assert.ok(r.some((x) => x.startsWith('Crémerie et œufs')) && r.some((x) => x.startsWith('Épicerie sucrée')), r.join());
      assert.ok((await wide(p)) <= 0);
      await shot(p, '2-courses');
    });
    await check('Infos personnelles : absentes du code public, collées puis gardées sur le téléphone', async () => {
      const src = ['app.js', 'index.html', 'foodbus.js', 'stocklib.js', 'menulib.js', 'maisonlib.js', 'mailbox.js', 'README.md'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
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
      if (!(await p.locator('[data-rl], [data-rn]').count())) await p.click('#rout summary').catch(() => {});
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
    const LOT = [['Farine T80', '1 kg'], ['Avoine', '500 g'], ['Levure chimique', ''], ['Purée de noisettes', '200 g'], ['Chocolat noir', '200 g'], ['Graines de chia', '200 g'], ['Œufs', '18'], ['Beurre', '250 g'], ['Lait', '2 L'], ['Skyr', '1,5 kg'], ['Mangue', '1,5 kg'], ['Ananas', '1 kg'], ['Kiwis', '8'], ['Gingembre', '50 g']].map(([a, q], i) => item('l' + i, a, 'plac', 'ok', q));
    p = await open({ stock: [...stock.slice(0, 6), ...LOT], key, planning: {}, prepJour: new Date().getDay() });
    await check('« Tu as tout » le jour de la séance, sans aucun appel à l’IA', async () => {
      assert.match(await p.textContent('#alerts'), /Tu as tout pour tes petits-déj : Gaufres.*Séance aujourd’hui/s);
      assert.strictEqual(prompts.length, 0);
      await shot(p, '3-tu-as-tout');
    });
    await check('Réserve : interdite dans la demande, et vérifiée dans la réponse', async () => {
      answer = { recettes: [{ titre: 'Poulet au skyr', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Poulet', 'Skyr'], manque: [], fiche: '' }] };
      await p.click('#go'); await p.waitForSelector('.prop');
      const q = JSON.parse(prompts.at(-1)).messages[0].content;
      const av = q.split('STOCK DISPONIBLE')[1].split('À VÉRIFIER')[0];
      assert.ok(av.includes('Poulet') && av.includes('Œufs') && !av.includes('Skyr'), av);
      assert.match(q, /RÉSERVÉS AUX PRÉPARATIONS.*Skyr/);
      assert.match(await p.textContent('.prop'), /Manque : Skyr/);
      answer = { titre: 'Poulet au skyr', portions: '1', duree: '20 min', ingredients: [{ nom: 'Poulet', quantite: '200 g', stock: 'non' }, { nom: 'Skyr', quantite: '50 g', stock: 'oui' }], etapes: ['a'], conseil_activite: '', astuce: '', conservation: '' };
      await p.click('.prop'); await p.waitForSelector('.recipe ul');
      assert.match(await p.textContent('.recipe ul'), /Skyr \(réservé petits-déj et goûters/);
    });
    await check('Réserve levée à la main et gardée', async () => {
      await go(p, 'stock'); await p.click('[data-id=l9] [data-act=edit]'); await p.click('[data-id=l9] [data-act=res]');
      assert.strictEqual((await read(p, 'stock')).find((s) => s.id === 'l9').r, false);
    });
    await check('Menu avec le stock, manquants contrôlés avant le drive', async () => {
      await go(p, 'courses'); await p.click('[data-ps]');
      const g = (nom, en_stock) => ({ nom, quantite: '100 g', rayon: 'Frais', en_stock, magasin: '', conseil: '' });
      answer = { repas: [{ jour: 'lundi', moment: 'Dîner', titre: 'Riz au poulet', pourquoi: '', ingredients: [g('Riz', 'oui'), g('Poulet', 'oui'), g('Crème fraîche', 'non')] }, { jour: 'mardi', moment: 'Dîner', titre: 'Riz au miel', pourquoi: '', ingredients: [g('Riz', 'oui'), g('Miel', 'oui')] }] };
      await p.click('#cprep'); await p.waitForSelector('#plan .ci');
      assert.match(JSON.parse(prompts.at(-1)).messages[0].content, /MENU AVEC LE STOCK/);
      const t = await p.textContent('#plan');
      assert.match(t, /Riz au poulet.*Manque : Crème fraîche.*Riz au miel.*Tout est en stock.*déjà sur ta liste/s);
      assert.match(t, /À revoir :.*pas de légume.*n’a pas fait mieux : j’ai gardé le premier menu/s);
      assert.strictEqual(prompts.filter((x) => x.includes('MENU DÉJÀ PROPOSÉ')).length, 1);
      await p.click('#clist .ci:has-text("Crème fraîche") [data-act=rm]');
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
      answer = { recettes: [{ titre: 'Poulet paprika', duree_min: 20, pourquoi: 'x', ingredients_stock: ['Poulet', 'Paprika', 'Cumin'], manque: [], fiche: '' }] };
      await p2.click('#go'); await p2.waitForSelector('.prop');
      const q = last();
      assert.match(q, /en stock : Sauce soja, Origan, Mélange <grill>\. BIENTÔT FINIS[^:]*: Paprika \(20 g\)\. À vérifier : aucun\. FINIS : Curcuma/);
      assert.match(q, /GOÛTS DE ALIX[^\n]*aimés : Plat ancien 19 \(9\/10\)\. À ÉVITER : Plat ancien 18 \(2\/10\)/);
      assert.match(await p2.textContent('.prop'), /Manque : Cumin/);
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
    await check('Repas coché dans le menu : même question, une seule baisse, remettable', async () => {
      const it = (id, titre, ing) => ({ id, jour: 'lundi', moment: 'Dîner', titre, pourquoi: '', ing, done: false });
      const q = await open({ key, profil, planning: {}, stock: [item('riz', 'Riz', 'plac', 'ok', '1 kg')], plan: { t: '2027-01-01T00:00:00Z', items: [it('a', 'Riz nature', [{ n: 'Riz', q: '200 g' }]), it('b', 'Soupe', [{ n: 'Poireau', q: '1' }])] } });
      const riz = async () => (await read(q, 'stock'))[0].qty;
      await go(q, 'courses'); await q.click('#pl-a'); await q.waitForSelector('#plan .use #us-0');
      assert.strictEqual(await riz(), '1 kg');
      await q.fill('#us-0', '150 g'); await view(q, '19-utilise-menu', '#plan'); await q.click('#plan [data-uok]'); await q.waitForSelector('[data-pundo]');
      assert.strictEqual(await riz(), '850 g');
      await q.click('#pl-a'); await q.click('#pl-a');
      assert.strictEqual(await q.locator('#us-0').count(), 0); assert.strictEqual(await riz(), '850 g');
      await q.click('[data-pundo]'); assert.strictEqual(await riz(), '1 kg');
      await q.click('[data-puse=a]'); await q.click('#plan [data-uno]'); assert.strictEqual(await riz(), '1 kg');
      assert.ok((await wide(q)) <= 0);
    });
    const gg = (nom, rayon = 'Frais') => ({ nom, quantite: '100 g', rayon, en_stock: 'oui', magasin: '', conseil: '' });
    const rep = (k, titre, ...i) => ({ jour: day(k).slice(8) + '/' + day(k).slice(5, 7), moment: 'Dîner', titre, pourquoi: 'x', ingredients: i.map((x) => gg(x)) });
    await check('Menu : une seule correction demandée, puis ce qui reste est affiché', async () => {
      await go(p2, 'courses'); prompts.length = 0;
      const first = { repas: [rep(0, 'Plat ancien 3', 'Poulet', 'Carottes', 'Riz'), rep(1, 'Dinde au riz', 'Dinde', 'Riz'), rep(2, 'Saumon et épinards', 'Saumon', 'Épinards')] };
      answer = (b) => (b.includes('MENU DÉJÀ PROPOSÉ') ? { repas: [{ numero: 2, ...rep(5, 'Omelette aux champignons', 'Œufs', 'Champignons') }] } : first);
      await p2.click('#cprep'); await p2.waitForSelector('#plan .chk');
      assert.strictEqual(prompts.length, 2);
      const q = last();
      assert.match(q, /repas 1 : .*déjà vu.*repas 2 : .*deux fois de suite volaille.*repas 2 : .*pas de légume/s);
      const pl = await read(p2, 'plan');
      assert.deepStrictEqual(pl.items.map((x) => x.titre), ['Plat ancien 3', 'Omelette aux champignons', 'Saumon et épinards']);
      assert.strictEqual(pl.items[1].jour, first.repas[1].jour);
      const t = await p2.textContent('#plan .chk');
      assert.match(t, /Vérifié : protéine différente.*un légume à chaque repas.*À revoir :.*Plat ancien 3.*corriger le menu une fois/s);
      assert.ok(!/récupération/.test(t));
      assert.ok((await wide(p2)) <= 0);
      await view(p2, '11-menu-verifie', '#plan');
    });
    await check('Plat coché dans le menu : historique et deux notes ; décoché puis recoché sans perte', async () => {
      const id = (await read(p2, 'plan')).items[1].id, box = '#pl-' + id;
      const n0 = (await read(p2, 'repas')).length, s0 = await read(p2, 'stock');
      await p2.click(box);
      await p2.selectOption(`[data-plr=${id}] [data-nt=note2]`, '10');
      let r = (await read(p2, 'repas'))[0];
      assert.deepStrictEqual([r.titre, r.note, r.note2], ['Omelette aux champignons', null, 10]);
      assert.deepStrictEqual(await read(p2, 'stock'), s0);
      await view(p2, '12-menu-note', '#plan');
      await p2.click(box);
      assert.strictEqual((await read(p2, 'repas')).length, n0);
      await p2.click(box);
      r = await read(p2, 'repas');
      assert.deepStrictEqual([r.length, r[0].note2], [n0 + 1, 10]);
    });
    await check('3 derniers menus gardés et envoyés ; menu correct : aucun appel en plus', async () => {
      answer = (b) => { const k = prompts.length; return { repas: [rep(0, 'Gratin numéro ' + k, 'Poulet', 'Carottes'), rep(1, 'Poêlée numéro ' + k, 'Saumon', 'Brocoli')] }; };
      for (let i = 0; i < 4; i++) { const k = prompts.length; await p2.click('#cprep'); await p2.waitForFunction(() => !document.querySelector('#cprep').disabled); assert.strictEqual(prompts.length, k + 1); }
      assert.strictEqual((await read(p2, 'menus')).length, 3);
      assert.match(last(), /3 DERNIERS MENUS[^\n]*Gratin numéro/);
      assert.match(await p2.textContent('#plan .chk'), /Vérifié : aucun plat déjà vu/);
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
      await p3.click('#go'); await p3.waitForSelector('.prop');
      const q = last();
      assert.match(q, /Bocal de tomates au basilic et au vinaigre \(Placards\) : Assez, 2, remarque : 120 g égoutté/);
      assert.match(q, /Crème \(Frigo\)[^\n]*OUVERT le/);
      assert.match(await p3.textContent('.prop .miss'), /^Manque : Basilic, Vinaigre$/);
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
    await check('Aucune erreur de page, aucun autre site contacté', () => {
      assert.deepStrictEqual(errors, []);
      assert.ok(outside.every((x) => /api\.anthropic\.com|api\.github\.com/.test(x.u)));
    });
    console.log('\n' + n + ' contrôles réussis.');
  } finally { await browser.close(); srv.close(); }
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });
