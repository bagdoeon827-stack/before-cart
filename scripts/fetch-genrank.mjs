// Reads the latest completed GenRank.com week for the baby leaves and writes data/genrank/snapshot.json.
// Skips the network when the snapshot already holds that week (the index changes once a week).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createClient, QuotaError } from '../lib/genrank.mjs';
import { LEAVES } from '../lib/leaves.mjs';

const DATA = process.env.DATA_DIR || 'data';
const OUT = `${DATA}/genrank/snapshot.json`;
const DAY = 86400000;
const log = (...a) => console.log('[genrank]', ...a);

async function readJson(p) { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return null; } }

export async function fetchSnapshot(client, { previous = null, topPerLeaf = 20, force = false, detailBudget = 180 } = {}) {
  const runs = (await client.get('/runs', { weeks: 4 })).data.runs || [];
  const done = runs.filter((r) => r.status === 'completed' && (r.scope ?? 'national') === 'national').sort((a, b) => b.week_start.localeCompare(a.week_start));
  const week = done[0]?.week_start;
  if (!week) throw new Error('no completed national run in /runs');
  if (!force && previous?.week_start === week) {
    const added = await fillEntities(client, previous, { budget: detailBudget });
    log(`week ${week} already stored, ${added} brand details added, ${previous.details_missing} left`);
    return { snapshot: { ...previous, complete: true }, changed: added > 0 || !previous.complete };
  }
  log(`reading week ${week}`);
  const models = (await client.get('/models', {}, { maxAgeMs: 7 * DAY })).data.models || [];
  const leaves = [];
  const questionSlugs = new Set();
  for (const leaf of LEAVES) {
    const detail = (await client.get(`/categories/${leaf.key}`)).data.category;
    const rankings = (await client.get(`/categories/${leaf.key}/rankings`, { week, limit: topPerLeaf })).data;
    const qs = (await client.get(`/categories/${leaf.key}/questions`, { limit: 100 })).data.questions || [];
    const active = qs.filter((q) => q.status === 'active' && !q.region_id && (q.gate?.published ?? true));
    active.forEach((q) => questionSlugs.add(q.slug));
    leaves.push({
      key: leaf.key,
      name_ko: detail?.name_ko,
      week_start: rankings.week_start,
      previous_week: rankings.previous_week,
      methodology_version: rankings.methodology_version,
      total: rankings.total,
      rankings: rankings.rankings || [],
      questions: active.map((q) => ({ slug: q.slug, text: q.text, intent: q.intent, weeks_measured: q.weeks_measured })),
    });
  }
  const questions = {};
  const slugs = [...questionSlugs];
  for (let i = 0; i < slugs.length; i += 50) {
    const chunk = slugs.slice(i, i + 50);
    const res = (await client.get('/questions/results', { slugs: chunk.join(',') })).data;
    for (const r of res.results || []) {
      questions[r.question.slug] = {
        slug: r.question.slug,
        text: r.question.text,
        intent: r.question.intent,
        categories: r.question.categories,
        week_start: r.week_start,
        methodology_version: r.methodology_version,
        responses: (r.responses || []).map((x) => ({
          model_id: x.model_id, measured_at: x.measured_at, status: x.status,
          response_text: x.response_text || '',
          entities: (x.entities || []).map((e) => ({ id: e.id, slug: e.slug, name: e.name, rank: e.rank })),
          citations: (x.citations || []).map((c) => ({ url: c.url, domain: c.domain, title: c.title, type: c.type })),
        })),
        entities: r.entities || [],
      };
    }
  }
  const snapshot = { week_start: week, run: done[0], fetched_at: new Date().toISOString(), complete: true, models, leaves, questions, entities: {}, requests: 0 };
  await fillEntities(client, snapshot, { known: previous?.entities, budget: detailBudget });
  snapshot.requests = client.used;
  return { snapshot, changed: true };
}

// Ranked brands first, then the ones only named in answers. The rest is picked up by later runs of the same week,
// so a long tail of names never costs a second read of the rankings and answers.
export async function fillEntities(client, snapshot, { known = {}, budget = 180 } = {}) {
  const wanted = new Set();
  for (const l of snapshot.leaves) for (const e of l.rankings) wanted.add(e.id);
  for (const q of Object.values(snapshot.questions)) for (const r of q.responses) for (const e of r.entities) wanted.add(e.id);
  const gone = new Set(snapshot.gone || []);
  for (const id of wanted) if (!snapshot.entities[id] && known?.[id]) snapshot.entities[id] = known[id];
  const start = client.used;
  let added = 0;
  for (const id of wanted) {
    if (snapshot.entities[id] || gone.has(id)) continue;
    if (client.used - start >= budget) break;
    try {
      const e = (await client.get(`/entities/${encodeURIComponent(id)}`, {}, { maxAgeMs: 28 * DAY })).data.entity;
      snapshot.entities[id] = { id: e.id, slug: e.slug, name: e.name, type: e.type, aliases: e.aliases || [], website: e.website || null, parent: e.parent || null, categories: (e.categories || []).map((c) => c.key), description: e.description || null };
      added++;
    } catch (err) {
      if (err.status === 404 || err.status === 410) { gone.add(id); continue; }
      log(`brand details stopped: ${err.message}`);
      break;
    }
  }
  snapshot.gone = [...gone];
  snapshot.details_missing = [...wanted].filter((id) => !snapshot.entities[id] && !gone.has(id)).length;
  return added;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const key = process.env.GENRANK_API_KEY;
  const previous = await readJson(OUT);
  if (!key) { log(previous ? 'no key: keeping the stored snapshot' : 'no key and no snapshot yet'); process.exit(0); }
  const client = createClient({ key, cacheDir: `${DATA}/genrank/cache`, perMinute: Number(process.env.GENRANK_PER_MINUTE || 25), maxRequests: Number(process.env.GENRANK_MAX_REQUESTS || 700), log });
  await mkdir(`${DATA}/genrank`, { recursive: true });
  // status.json tells the site whether the stored week is the latest one, so a failed read is shown on screen.
  const status = { checked_at: new Date().toISOString(), stored_week: previous?.week_start || null, ok: true, error: null };
  try {
    const { snapshot, changed } = await fetchSnapshot(client, { previous, force: process.env.GENRANK_FORCE === '1' });
    status.latest_completed_week = snapshot.week_start;
    if (changed) {
      await writeFile(OUT, JSON.stringify(snapshot));
      status.stored_week = snapshot.week_start;
      log(`saved week ${snapshot.week_start}: ${snapshot.leaves.length} leaves, ${Object.keys(snapshot.questions).length} questions, ${Object.keys(snapshot.entities).length} entities, ${client.used} requests`);
    }
    status.details_missing = snapshot.details_missing;
  } catch (err) {
    status.ok = false;
    status.error = err instanceof QuotaError ? 'quota' : err.status ? `http ${err.status}` : 'network';
    log(`could not read GenRank.com: ${err.message}`);
  }
  status.requests = client.used;
  await writeFile(`${DATA}/genrank/status.json`, JSON.stringify(status, null, 1));
}
