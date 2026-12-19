'use strict';
// Boîte aux lettres partagée entre Sport (Athlete Performance), Sommeil (Sleep Lab) et Repas (Food Lab).
// Demande de Guillaume du 19/12/2026 : « je veux que tout soit automatique ».
// Support : UN gist GitHub SECRET, retrouvé par sa description, créé au premier usage.
// Un fichier par appli ; chaque appli n'écrit que le sien (PATCH d'un seul fichier) : pas d'écrasement croisé.
// Fichier identique dans les trois dépôts (core/mailbox.js pour AP et Sleep Lab, mailbox.js pour Food Lab).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Mailbox = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const API = 'https://api.github.com';
  const MARK = 'Boîte aux lettres Sport · Sommeil · Repas (ne pas supprimer)';
  const FILES = { athlete_performance: 'sport.json', sleep_lab: 'sleep.json', food_lab: 'food.json' };
  const README =
    '# Boîte aux lettres des applis de Guillaume\n\n' +
    'Gist secret utilisé automatiquement par Athlete Performance (sport.json), Sleep Lab (sleep.json) et Food Lab.\n' +
    'Contenu : résumés pseudonymes (horaires, type de séance, durée, intensité ; durée et qualité des nuits). Aucune note libre.\n' +
    'Ne pas supprimer ni renommer : les applis le retrouvent par sa description. Pour tout couper, supprime la clé GitHub dans chaque appli.\n';

  function fail(message, code) {
    const e = Error(message);
    e.code = code;
    return e;
  }
  // Clé GitHub « fine-grained » (github_pat_…) ou classique (ghp_…), droit Gists uniquement.
  function checkToken(t) {
    return typeof t === 'string' && /^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t.trim());
  }
  async function call(fetchFn, token, path, opt) {
    let res;
    try {
      res = await fetchFn(API + path, {
        method: (opt && opt.method) || 'GET',
        body: opt && opt.body,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + token.trim(),
          'X-GitHub-Api-Version': '2022-11-28',
          ...(opt && opt.body ? { 'Content-Type': 'application/json' } : {}),
        },
      });
    } catch (e) {
      throw fail('Pas de connexion à GitHub. Nouvel essai à la prochaine ouverture.', 'network');
    }
    if (res.status === 401) throw fail('Clé GitHub refusée ou expirée : remplace-la dans les réglages.', 'auth');
    if (res.status === 403 || res.status === 404)
      throw fail('La clé GitHub n’a pas le droit « Gists » (lecture et écriture).', 'scope');
    if (!res.ok) throw fail('GitHub a répondu ' + res.status + '. Nouvel essai plus tard.', 'http');
    return res.json();
  }
  // Retrouve le gist (identifiant mémorisé, sinon recherche par description), ou le crée en secret.
  async function locate(fetchFn, token, knownId) {
    if (knownId) {
      try {
        const g = await call(fetchFn, token, '/gists/' + encodeURIComponent(knownId));
        if (g && g.description === MARK && g.public === false) return g;
      } catch (e) {
        if (e.code === 'auth' || e.code === 'network') throw e;
      }
    }
    for (let page = 1; page <= 10; page++) {
      const list = await call(fetchFn, token, '/gists?per_page=100&page=' + page);
      const hit = list.find((g) => g.description === MARK && g.public === false);
      if (hit) return call(fetchFn, token, '/gists/' + hit.id);
      if (list.length < 100) break;
    }
    return call(fetchFn, token, '/gists', {
      method: 'POST',
      body: JSON.stringify({ description: MARK, public: false, files: { 'LISEZMOI.md': { content: README } } }),
    });
  }
  async function parseFile(fetchFn, f) {
    if (!f) return null;
    let text = f.content;
    if (f.truncated && f.raw_url) {
      try {
        text = await (await fetchFn(f.raw_url)).text();
      } catch (e) {
        return null;
      }
    }
    try {
      return JSON.parse(text);
    } catch (e) {
      return null;
    }
  }
  // Lit les trois fichiers. Rend { id, athlete_performance, sleep_lab, food_lab } (null si absent ou illisible).
  async function readAll(fetchFn, token, knownId) {
    const g = await locate(fetchFn, token, knownId);
    const out = { id: g.id };
    for (const app of Object.keys(FILES)) out[app] = await parseFile(fetchFn, (g.files || {})[FILES[app]]);
    return out;
  }
  // Écrit le fichier de l'appli « app » seulement.
  async function write(fetchFn, token, id, app, data) {
    if (!FILES[app]) throw fail('Appli inconnue.', 'app');
    await call(fetchFn, token, '/gists/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify({ files: { [FILES[app]]: { content: JSON.stringify(data, null, 1) } } }),
    });
    return true;
  }
  // Empreinte du contenu sans la date d'envoi : évite de réécrire si rien n'a changé.
  function fingerprint(data) {
    const { sent_at, ...rest } = data || {};
    return JSON.stringify(rest);
  }
  return { MARK, FILES, checkToken, locate, readAll, write, fingerprint };
});
