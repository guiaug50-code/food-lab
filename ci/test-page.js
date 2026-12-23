'use strict';
// Essai de la vraie page en taille iPhone : données fictives, réseau extérieur coupé ou simulé.
// Demande Playwright et Chromium : node ci/test-page.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/json', '.png': 'image/png' };
const item = (id, n, zone, lvl, qty = '', x = {}) => ({ id, n, zone, lvl, qty, d: '', p: false, note: '', upd: '2027-01-01T00:00:00Z', ...x });
const day = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const EAN = '3017620422003';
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
  let answer = null;
  async function open(data) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    await ctx.addInitScript((d) => { if (localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(d)) localStorage.setItem('fl-' + k, typeof v === 'string' ? v : JSON.stringify(v)); }, data);
    await ctx.route((u) => !u.href.startsWith(base), (r) => {
      const u = r.request().url();
      if (/^(data|blob):/.test(u)) return r.continue();
      outside.push({ u, body: r.request().postData(), h: r.request().headers() });
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (u.includes('openfoodfacts')) return r.fulfill({ headers: cors, json: u.includes(EAN) ? { status: 1, product: { product_name_fr: 'Compote test', quantity: '400 g', categories_tags: ['en:canned-foods'] } } : { status: 0 } });
      if (u.includes('api.anthropic.com')) {
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': '*' } });
        prompts.push(r.request().postData());
        return r.fulfill({ headers: cors, json: { id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(answer) }], usage: { input_tokens: 1, output_tokens: 1 } } });
      }
      return r.abort();
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base);
    return page;
  }
  const shot = (p, name) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, name + '.png'), fullPage: true });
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
      const src = ['app.js', 'index.html', 'foodbus.js', 'stocklib.js', 'mailbox.js', 'README.md'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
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
      await p.click('#clist .ci:has-text("Crème fraîche") [data-act=rm]');
      await p.click('#plan [data-act=drive]');
      assert.ok((await read(p, 'courses')).some((c) => c.n === 'Crème fraîche'));
      await shot(p, '4-menu');
    });
    await check('Code-barres au numéro : seul le numéro est envoyé, ajout, puis mémoire', async () => {
      await go(p, 'stock');
      await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error(), { name: 'NotAllowedError' }); }; });
      await p.click('#bcGo'); await p.waitForSelector('text=Caméra refusée');
      await p.fill('#bc-num', EAN); await p.click('#bcNum button');
      await p.waitForSelector('#bcF');
      assert.strictEqual(await p.inputValue('#bc-n'), 'Compote test');
      await shot(p, '5-code-barres');
      const o = outside.filter((x) => x.u.includes('openfoodfacts'));
      assert.strictEqual(o.length, 1);
      assert.ok(!o[0].body && !o[0].h.referer && !o[0].h.cookie);
      await p.fill('#bc-d', day(20)); await p.click('#bcF .acc');
      const s = (await read(p, 'stock')).find((x) => x.n === 'Compote test');
      assert.deepStrictEqual([s.qty, s.zone, s.d, s.lvl], ['400 g', 'plac', day(20), 'ok']);
      await p.fill('#bc-num', EAN); await p.click('#bcNum button'); await p.waitForSelector('text=Déjà connu');
      assert.strictEqual(outside.filter((x) => x.u.includes('openfoodfacts')).length, 1);
      await p.click('#bcF .acc');
      const s2 = (await read(p, 'stock')).filter((x) => x.n === 'Compote test');
      assert.strictEqual(s2.length, 1);
      assert.strictEqual(s2[0].qty, '400 g + 400 g');
      assert.ok((await wide(p)) <= 0);
    });
    await check('Code-barres sur photo, droite et tournée, sans envoyer l’image', async () => {
      for (const rot of [0, 90]) {
        const url = await p.evaluate(async ([code, rot]) => {
          if (!window.ZXing) await new Promise((ok) => { const s = document.createElement('script'); s.src = 'vendor/zxing.min.js'; s.onload = ok; document.head.append(s); });
          const L = '0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011'.split(' '), R = L.map((x) => [...x].map((b) => 1 - b).join('')), G = R.map((x) => [...x].reverse().join(''));
          const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][+code[0]];
          const bits = '101' + [...code.slice(1, 7)].map((c, i) => (P[i] === 'L' ? L : G)[+c]).join('') + '01010' + [...code.slice(7)].map((c) => R[+c]).join('') + '101';
          const c = document.createElement('canvas'), w = bits.length * 4 + 160, h = 400; c.width = rot ? h : w; c.height = rot ? w : h;
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); if (rot) { x.translate(h, 0); x.rotate(Math.PI / 2); } x.fillStyle = '#000';
          [...bits].forEach((b, i) => b === '1' && x.fillRect(80 + i * 4, 60, 4, 280)); return c.toDataURL('image/png');
        }, [EAN, rot]);
        const before = outside.length;
        await p.setInputFiles('#bcFile', { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') });
        await p.waitForSelector('#bcF', { timeout: 15000 });
        assert.match(await p.textContent('#bcF h2'), new RegExp(EAN));
        assert.strictEqual(outside.length, before);
        await p.click('#bcF [data-bc=stop]');
      }
    });
    await check('Caméra : ouverte, puis coupée en changeant d’onglet', async () => {
      const q = await open({ stock, planning: {} });
      await go(q, 'stock'); await q.click('#bcGo');
      await q.waitForFunction(() => { const v = document.querySelector('#bcVid'); if (v && v.videoWidth) window.tr = v.srcObject.getTracks()[0]; return !!window.tr; });
      await go(q, 'courses');
      assert.strictEqual(await q.evaluate(() => window.tr.readyState), 'ended');
    });
    await check('Aucune erreur de page, aucun autre site contacté', () => {
      assert.deepStrictEqual(errors, []);
      assert.ok(outside.every((x) => /openfoodfacts\.org|api\.anthropic\.com/.test(x.u)));
    });
    console.log('\n' + n + ' contrôles réussis.');
  } finally { await browser.close(); srv.close(); }
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });
