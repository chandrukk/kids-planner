// Run with: node tests/sync.test.js  (uses a fake GitHub, nothing goes online)
const assert = require('assert');
const K = require('../sync.js');
let n = 0;
(async () => {
  const key = K.newKey();
  assert.strictEqual(key.length, 43); n++;
  const plan = { kids: [{ id: 'a', name: 'Boo' }], events: [{ id: 'e', title: 'RSM' }], rev: 3 };
  const env = await K.seal(plan, key, 3);
  assert.strictEqual(env.rev, 3); assert.ok(!JSON.stringify(env).includes('Boo'), 'encrypted'); n++;
  assert.deepStrictEqual(await K.open(env, key), plan); n++;
  await assert.rejects(K.open(env, K.newKey()), /bad-key/); n++;
  await assert.rejects(K.open({ foo: 1 }, key), /not-planner/); n++;

  const code = K.joinCode('aa11bb22cc33dd44ee55ff6677889900', key);
  assert.deepStrictEqual(K.parseJoin('Kids Planner join code: ' + code + ' '), { gist: 'aa11bb22cc33dd44ee55ff6677889900', key }); n++;
  assert.strictEqual(K.parseJoin('KP1.zz.abc'), null); n++;
  assert.ok(K.looksLikeToken('ghp_' + 'a'.repeat(36)) && K.looksLikeToken('github_pat_' + 'A1_'.repeat(20)) && !K.looksLikeToken('hello')); n++;
  assert.strictEqual(K.webcal(K.feedURL('me', 'g1')), 'webcal://gist.githubusercontent.com/me/g1/raw/kids.ics'); n++;

  // fake GitHub gist API
  const store = {}; const calls = [];
  const res = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => body, headers: { get: () => null } });
  const fake = async (url, opt) => {
    calls.push([opt && opt.method, url, opt && opt.headers && opt.headers.Authorization]);
    if (url.startsWith('https://raw/')) return res(200, store.g1.files[url.slice(12)].content);
    const auth = opt.headers.Authorization;
    if (opt.method === 'POST') { if (auth !== 'Bearer good') return res(401, {}); store.g1 = { id: 'g1', owner: { login: 'me' }, files: JSON.parse(opt.body).files }; return res(201, store.g1); }
    if (opt.method === 'PATCH') { if (auth !== 'Bearer good') return res(401, {}); Object.assign(store.g1.files, JSON.parse(opt.body).files); return res(200, store.g1); }
    if (opt.method === 'GET') { if (!store.g1 || !url.endsWith('/g1')) return res(404, {}); return res(200, { id: 'g1', owner: { login: 'me' }, files: Object.fromEntries(Object.entries(store.g1.files).map(([k, v]) => [k, k === 'kids.ics' ? { truncated: true, raw_url: 'https://raw/' + k } : { content: v.content }])) }); }
  };
  const c = K.client(fake);
  await assert.rejects(c.create('bad', env, ''), /bad-token/); n++;
  const made = await c.create('good', env, 'BEGIN:VCALENDAR');
  assert.deepStrictEqual(made, { gist: 'g1', owner: 'me' }); n++;
  let got = await c.pull('g1');
  assert.strictEqual(got.env.rev, 3); assert.strictEqual(got.hasFeed, true); assert.strictEqual(calls[calls.length - 1][2], undefined, 'viewer pulls without a token'); n++;
  const env2 = await K.seal(Object.assign({}, plan, { rev: 4 }), key, 4);
  await c.push('good', 'g1', env2, 'BEGIN:VCALENDAR\nX');
  got = await c.pull('g1', 'good');
  assert.strictEqual((await K.open(got.env, key)).rev, 4); n++;
  await assert.rejects(c.pull('nope'), /not-found/); n++;
  assert.ok(/token/.test(K.why(new Error('bad-token'))) && /Sharing did not work/.test(K.why(new Error('x')))); n++;
  console.log(n + ' sync checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
