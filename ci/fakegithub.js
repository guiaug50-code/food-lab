'use strict';
// Faux GitHub en mémoire pour les tests de la boîte aux lettres (aucun accès réseau).
function fakeGitHub(token) {
  const gists = new Map();
  let n = 0;
  const calls = [];
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  async function fetch(url, opt = {}) {
    const method = opt.method || 'GET';
    calls.push(method + ' ' + url.replace('https://api.github.com', ''));
    if ((opt.headers || {}).Authorization !== 'Bearer ' + token) return reply(401, { message: 'Bad credentials' });
    const u = new URL(url);
    const m = /^\/gists(?:\/([^/]+))?$/.exec(u.pathname);
    if (!m) return reply(404, {});
    const body = opt.body ? JSON.parse(opt.body) : null;
    if (!m[1] && method === 'GET') return reply(200, [...gists.values()].map(({ files, ...g }) => g));
    if (!m[1] && method === 'POST') {
      const id = 'g' + ++n;
      const files = {};
      for (const [k, v] of Object.entries(body.files)) files[k] = { filename: k, content: v.content, truncated: false };
      gists.set(id, { id, description: body.description, public: body.public, files });
      return reply(201, gists.get(id));
    }
    const g = gists.get(m[1]);
    if (!g) return reply(404, {});
    if (method === 'GET') return reply(200, g);
    if (method === 'PATCH') {
      for (const [k, v] of Object.entries(body.files)) g.files[k] = { filename: k, content: v.content, truncated: false };
      return reply(200, g);
    }
    return reply(405, {});
  }
  return { fetch, gists, calls };
}
module.exports = { fakeGitHub };
