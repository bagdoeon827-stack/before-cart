import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient, QuotaError, cacheKey } from '../lib/genrank.mjs';

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const dir = () => mkdtemp(join(tmpdir(), 'gr-'));
const fakeClock = () => { let t = 1_000_000; return { now: () => t, wait: async (ms) => { t += ms; } }; };

test('sends the key, the language and caches the answer with its ETag', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push({ url, init }); return json(200, { runs: [] }, { etag: '"a1"' }); };
  const c = createClient({ key: 'grk_test', cacheDir: await dir(), fetchImpl, ...fakeClock() });
  const r = await c.get('/runs', { weeks: 4 });
  assert.deepEqual(r.data, { runs: [] });
  assert.match(seen[0].url, /\/api\/v2\/runs\?language=ko&weeks=4$/);
  assert.equal(seen[0].init.headers.Authorization, 'Bearer grk_test');
});

test('a 304 answers from the stored copy', async () => {
  const cacheDir = await dir();
  let n = 0;
  const fetchImpl = async (url, init) => (n++ === 0 ? json(200, { v: 1 }, { etag: '"e"' }) : (assert.equal(init.headers['If-None-Match'], '"e"'), new Response(null, { status: 304 })));
  const c = createClient({ key: 'k', cacheDir, fetchImpl, ...fakeClock() });
  await c.get('/models');
  const again = await c.get('/models');
  assert.deepEqual(again.data, { v: 1 });
  assert.equal(again.fromCache, true);
});

test('waits Retry-After on RATE_LIMITED and then succeeds', async () => {
  const clock = fakeClock();
  let n = 0;
  const fetchImpl = async () => (n++ === 0 ? json(429, { code: 'RATE_LIMITED', retry_after_seconds: 23 }, { 'retry-after': '23' }) : json(200, { ok: true }));
  const c = createClient({ key: 'k', cacheDir: await dir(), fetchImpl, ...clock });
  const t0 = clock.now();
  const r = await c.get('/runs');
  assert.equal(r.data.ok, true);
  assert.ok(clock.now() - t0 >= 23000);
});

test('QUOTA_EXCEEDED falls back to the stored copy, or throws without one', async () => {
  const cacheDir = await dir();
  let n = 0;
  const fetchImpl = async () => (n++ === 0 ? json(200, { v: 2 }) : json(429, { code: 'QUOTA_EXCEEDED', error: 'day used' }));
  const c = createClient({ key: 'k', cacheDir, fetchImpl, ...fakeClock() });
  await c.get('/models');
  assert.deepEqual((await c.get('/models')).data, { v: 2 });
  await assert.rejects(c.get('/runs'), QuotaError);
});

test('paces requests under the per-minute limit', async () => {
  const clock = fakeClock();
  const times = [];
  const fetchImpl = async () => { times.push(clock.now()); return json(200, {}); };
  const c = createClient({ key: 'k', cacheDir: await dir(), fetchImpl, perMinute: 20, ...clock });
  for (let i = 0; i < 4; i++) await c.get('/runs', { i });
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 3000);
});

test('without a key it serves only what is cached', async () => {
  const c = createClient({ key: '', cacheDir: await dir(), fetchImpl: async () => assert.fail('no network without a key') });
  await assert.rejects(c.get('/runs'), /not set/);
});

test('cache keys ignore parameter order', () => {
  assert.equal(cacheKey('/x', { a: 1, b: 2 }), cacheKey('/x', { b: 2, a: 1 }));
});
