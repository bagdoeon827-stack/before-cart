// GenRank.com API v2 client: key stays on the server (CI), responses are cached on disk with
// their ETag, requests are paced under the per-minute limit and every 429/503 is honoured.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const BASE = 'https://www.genrank.com/api/v2';

export class QuotaError extends Error {
  constructor(body) { super(body?.error || 'GenRank quota exceeded'); this.code = 'QUOTA_EXCEEDED'; this.body = body; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function cacheKey(path, params) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)));
  return createHash('sha256').update(`${path}?${q}`).digest('hex').slice(0, 32);
}

export function createClient({ key, cacheDir, fetchImpl = fetch, perMinute = 25, maxRequests = 600, log = () => {}, now = Date.now, wait = sleep }) {
  let last = 0;
  let used = 0;
  const gap = Math.ceil(60000 / perMinute);

  async function readCache(id) {
    try { return JSON.parse(await readFile(join(cacheDir, `${id}.json`), 'utf8')); } catch { return null; }
  }
  async function writeCache(id, entry) {
    await mkdir(cacheDir, { recursive: true });
    await writeFile(join(cacheDir, `${id}.json`), JSON.stringify(entry));
  }

  async function get(path, params = {}, { maxAgeMs = 0 } = {}) {
    const p = { language: 'ko', ...params };
    const id = cacheKey(path, p);
    const cached = await readCache(id);
    if (cached && maxAgeMs && now() - cached.savedAt < maxAgeMs) return { data: cached.body, fromCache: true, stale: false };
    if (!key) {
      if (cached) return { data: cached.body, fromCache: true, stale: true };
      throw new Error(`GENRANK_API_KEY is not set and ${path} is not cached`);
    }
    if (used >= maxRequests) {
      if (cached) return { data: cached.body, fromCache: true, stale: true };
      throw new QuotaError({ error: `request budget of ${maxRequests} used` });
    }
    const url = `${BASE}${path}?${new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined))}`;
    for (let attempt = 0; attempt < 4; attempt++) {
      const pause = last + gap - now();
      if (pause > 0) await wait(pause);
      last = now();
      used++;
      const headers = { Authorization: `Bearer ${key}`, Accept: 'application/json' };
      if (cached?.etag) headers['If-None-Match'] = cached.etag;
      let res;
      try { res = await fetchImpl(url, { headers }); } catch (err) {
        log(`network error on ${path}: ${err.message}`);
        await wait(2000 * (attempt + 1));
        continue;
      }
      if (res.status === 304 && cached) {
        await writeCache(id, { ...cached, savedAt: now() });
        return { data: cached.body, fromCache: true, stale: false };
      }
      if (res.ok) {
        const body = await res.json();
        await writeCache(id, { etag: res.headers.get('etag'), savedAt: now(), path, params: p, staleAt: res.headers.get('x-genrank-stale'), body });
        return { data: body, fromCache: false, stale: Boolean(res.headers.get('x-genrank-stale')) };
      }
      const body = await res.json().catch(() => ({}));
      if (res.status === 429 && body.code === 'QUOTA_EXCEEDED') {
        if (cached) return { data: cached.body, fromCache: true, stale: true };
        throw new QuotaError(body);
      }
      if (res.status === 429 || res.status === 503 || res.status >= 500) {
        const retry = Number(res.headers.get('retry-after') || body.retry_after_seconds || 5);
        log(`${res.status} ${body.code || ''} on ${path}, waiting ${retry}s`);
        await wait(Math.min(retry, 90) * 1000);
        continue;
      }
      if (res.status === 301 && body.redirected_to) return get(path.replace(/[^/]+$/, body.redirected_to.id), params, { maxAgeMs });
      const err = new Error(`${res.status} ${body.code || ''} ${body.error || ''} on ${path}`.trim());
      err.status = res.status; err.code = body.code;
      throw err;
    }
    if (cached) return { data: cached.body, fromCache: true, stale: true };
    throw new Error(`GenRank did not answer ${path}`);
  }

  return { get, get used() { return used; } };
}
