// Sharing the planner between phones through a private (secret) GitHub gist.
// The planner itself is encrypted on the phone (AES-GCM, 256-bit key) before it leaves, so the gist only holds
// unreadable text. The key travels only inside the join code. A second gist file holds the calendar feed (.ics),
// which is not encrypted because the iPhone Calendar app has to read it.
(function (root) {
  const API = 'https://api.github.com';
  const FILE = 'kids-planner.enc.json', FEED = 'kids.ics';
  const C = () => (root.crypto || globalThis.crypto);
  const b64u = (bytes) => { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };

  function newKey() { return b64u(C().getRandomValues(new Uint8Array(32))); }
  async function cryptoKey(k) { return C().subtle.importKey('raw', unb64u(k), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function seal(obj, k, rev) {
    const iv = C().getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(k), new TextEncoder().encode(JSON.stringify(obj))));
    return { app: 'kids-planner', v: 1, rev: rev || 0, at: new Date().toISOString(), iv: b64u(iv), ct: b64u(ct) };
  }
  async function open(env, k) {
    if (!env || env.app !== 'kids-planner' || !env.iv || !env.ct) throw new Error('not-planner');
    let pt;
    try { pt = await C().subtle.decrypt({ name: 'AES-GCM', iv: unb64u(env.iv) }, await cryptoKey(k), unb64u(env.ct)); } catch (e) { throw new Error('bad-key'); }
    return JSON.parse(new TextDecoder().decode(pt));
  }

  // Join code: KP1.<gist id>.<key>. The gist id is hex and the key is base64url, so a dot is a safe separator.
  function joinCode(gist, key) { return 'KP1.' + gist + '.' + key; }
  function parseJoin(code) {
    const m = String(code || '').trim().match(/KP1\.([0-9a-f]{20,40})\.([A-Za-z0-9_-]{43})/);
    return m ? { gist: m[1], key: m[2] } : null;
  }
  const looksLikeToken = (t) => /^(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})$/.test(String(t || '').trim());
  const feedURL = (owner, gist) => owner && gist ? 'https://gist.githubusercontent.com/' + owner + '/' + gist + '/raw/' + FEED : '';
  const webcal = (u) => u.replace(/^https:/, 'webcal:');

  function client(fetchFn) {
    const f = fetchFn || ((...a) => root.fetch(...a));
    const hdr = (token) => Object.assign({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, token ? { Authorization: 'Bearer ' + token } : {});
    async function call(method, path, token, body) {
      let r;
      try { r = await f(API + path, { method, headers: Object.assign(hdr(token), body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }); } catch (e) { const x = new Error('offline'); throw x; }
      if (r.status === 401) throw new Error('bad-token');
      if (r.status === 403 || r.status === 429) throw new Error(r.headers && r.headers.get && r.headers.get('x-ratelimit-remaining') === '0' ? 'rate-limit' : 'forbidden');
      if (r.status === 404) throw new Error('not-found');
      if (!r.ok) throw new Error('http-' + r.status);
      return r.json();
    }
    async function fileText(g, name) {
      const file = g.files && g.files[name];
      if (!file) return null;
      if (!file.truncated && typeof file.content === 'string') return file.content;
      const r = await f(file.raw_url, { cache: 'no-store' });
      if (!r.ok) throw new Error('http-' + r.status);
      return r.text();
    }
    return {
      async create(token, env, ics) {
        const files = { [FILE]: { content: JSON.stringify(env) } };
        if (ics) files[FEED] = { content: ics };
        const g = await call('POST', '/gists', token, { description: 'Kids Planner (encrypted, made by the app)', public: false, files });
        return { gist: g.id, owner: g.owner && g.owner.login };
      },
      async push(token, gist, env, ics) {
        const files = { [FILE]: { content: JSON.stringify(env) } };
        if (ics) files[FEED] = { content: ics };
        const g = await call('PATCH', '/gists/' + gist, token, { files });
        return { owner: g.owner && g.owner.login };
      },
      async pull(gist, token) {
        const g = await call('GET', '/gists/' + gist, token);
        const txt = await fileText(g, FILE);
        if (txt == null) throw new Error('not-planner');
        let env;
        try { env = JSON.parse(txt); } catch (e) { throw new Error('not-planner'); }
        return { env, owner: g.owner && g.owner.login, hasFeed: !!(g.files && g.files[FEED]) };
      },
      async user(token) { return call('GET', '/user', token); },
    };
  }

  // Readable words for the errors above.
  function why(e) {
    const m = e && e.message;
    return ({
      offline: 'Could not reach GitHub. Check your connection.',
      'bad-token': 'GitHub did not accept the token. Make a new one with the "gist" permission.',
      forbidden: 'GitHub refused. The token needs the "gist" permission.',
      'rate-limit': 'GitHub asked us to slow down. It will try again in a few minutes.',
      'not-found': 'That shared planner was not found. Ask for a new join code.',
      'not-planner': 'That gist is not a Kids Planner.',
      'bad-key': 'The join code does not match this planner. Ask for a new join code.',
    })[m] || 'Sharing did not work (' + (m || 'unknown') + ').';
  }

  const api = { newKey, seal, open, joinCode, parseJoin, looksLikeToken, feedURL, webcal, client, why, FILE, FEED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KPSync = api;
})(this);
