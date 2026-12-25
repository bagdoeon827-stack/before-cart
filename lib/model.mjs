// Turns a GenRank.com week and the recall records into what each page shows.
import { LEAVES, leafByKey } from './leaves.mjs';
import { indexRecalls, recallsFor, brandKeys } from './match.mjs';
import { APPROVED, REJECTED, rulesFor } from './brands.mjs';
import { hazardTags } from './hazards.mjs';

const RECALL_WORDS = /리콜|회수|결함|사망|질식|끼임|넘어짐|화재|발화|안전\s*(?:문제|사고|경고)|사고\s*(?:이력|사례)/;
export const GENRANK = 'https://www.genrank.com';
export const gr = {
  entity: (slug) => `${GENRANK}/ko-kr/e/${encodeURIComponent(slug)}`,
  category: (key) => `${GENRANK}/ko-kr/c/${key}`,
  question: (slug) => `${GENRANK}/ko-kr/q/${encodeURIComponent(slug)}`,
};

// The sentence of an answer that names the entity, cut to a readable length.
export function excerpt(text, names, max = 170) {
  if (!text) return null;
  const clean = text.replace(/\*\*|__|#+\s|\[(\d+)\]/g, '').replace(/\s+/g, ' ');
  const lower = clean.toLowerCase();
  let at = -1; let hit = '';
  for (const n of names.filter(Boolean).sort((a, b) => b.length - a.length)) {
    const i = lower.indexOf(n.toLowerCase());
    if (i >= 0 && (at < 0 || i < at)) { at = i; hit = clean.slice(i, i + n.length); }
  }
  if (at < 0) return null;
  const before = clean.slice(0, at);
  const m = [...before.matchAll(/[.!?](?:\s|$)|\n|\s-\s/g)].at(-1);
  let start = m ? m.index + m[0].length : 0;
  if (at - start > max - 40) start = at - 40;
  const tail = clean.slice(at).search(/[.!?](?:\s|$)|\n/);
  let end = tail < 0 ? clean.length : at + tail + 1;
  if (end - start > max) end = start + max;
  const s = clean.slice(start, end).trim();
  return { text: s, hit, cutStart: start > 0, cutEnd: end < clean.length };
}

function mentionsRecallNear(text, names) {
  if (!text) return false;
  const lower = text.toLowerCase();
  for (const n of names.filter(Boolean)) {
    let i = lower.indexOf(n.toLowerCase());
    while (i >= 0) {
      if (RECALL_WORDS.test(text.slice(Math.max(0, i - 200), i + n.length + 300))) return true;
      i = lower.indexOf(n.toLowerCase(), i + 1);
    }
  }
  return false;
}

const dedupe = (rs) => {
  const seen = new Set();
  return rs.filter((r) => { const k = `${r.date}|${r.title}`; if (seen.has(k)) return false; seen.add(k); return true; });
};

export function buildModel({ snapshot, recalls, overrides = {}, approved = APPROVED, rejected = REJECTED, today = new Date() }) {
  const index = indexRecalls(recalls);
  const models = Object.fromEntries((snapshot.models || []).map((m) => [m.model_id, m]));
  const tenYearsAgo = `${today.getFullYear() - 10}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const entities = new Map();
  const ent = (id, base) => {
    if (!entities.has(id)) {
      const d = snapshot.entities[id] || base || {};
      entities.set(id, { id, slug: d.slug || base?.slug, name: d.name || base?.name, detailed: Boolean(snapshot.entities[id]), aliases: d.aliases || [], website: d.website || null, leaves: [], answers: [], surfaces: new Set() });
    }
    return entities.get(id);
  };

  const questions = {};
  for (const q of Object.values(snapshot.questions || {})) {
    const responses = q.responses.filter((r) => r.status === 'ok' || r.response_text);
    questions[q.slug] = { slug: q.slug, text: q.text, week_start: q.week_start, leaves: [], responses: responses.map((r) => ({ model_id: r.model_id, model: models[r.model_id]?.name || r.model_id, entityIds: r.entities.map((e) => e.id), text: r.response_text, citations: r.citations })) };
    for (const r of responses) for (const e of r.entities) {
      const x = ent(e.id, e);
      const names = [x.name, ...x.aliases];
      x.answers.push({ question: q.slug, questionText: q.text, model_id: r.model_id, model: models[r.model_id]?.name || r.model_id, position: e.rank, excerpt: excerpt(r.response_text, names), mentionsRecall: mentionsRecallNear(r.response_text, names) });
      x.surfaces.add(r.model_id);
    }
  }

  const leaves = LEAVES.map((leaf) => {
    const src = (snapshot.leaves || []).find((l) => l.key === leaf.key) || { rankings: [], questions: [] };
    for (const q of src.questions) if (questions[q.slug] && !questions[q.slug].leaves.includes(leaf.key)) questions[q.slug].leaves.push(leaf.key);
    const ranked = src.rankings.map((r) => { const x = ent(r.id, r); x.leaves.push({ key: leaf.key, rank: r.rank, previous_rank: r.previous_rank }); return x.id; });
    const named = new Set(src.questions.flatMap((q) => (questions[q.slug]?.responses || []).flatMap((r) => r.entityIds)));
    const ids = [...new Set([...ranked, ...named])];
    return { ...leaf, name_ko: src.name_ko || leaf.short, week_start: src.week_start || snapshot.week_start, methodology_version: src.methodology_version, entityIds: ids, questionSlugs: src.questions.map((q) => q.slug).filter((s) => questions[s]) };
  });

  for (const x of entities.values()) {
    const o = overrides[x.slug] || {};
    const rule = rulesFor(x.name);
    const e = { ...x, extraKeys: [...rule.extraKeys, ...(o.extraKeys || [])], dropKeys: [...rule.dropKeys, ...(o.dropKeys || [])] };
    const keys = brandKeys(e);
    const ok = (k) => approved.has(k);
    const found = keys.some(ok) ? dedupe(recallsFor(e, index, { exclude: o.exclude || [], only: ok })) : [];
    const open = (k) => !approved.has(k) && !rejected.has(k);
    x.openKeys = !found.length && keys.some(open) ? [...new Set(recallsFor(e, index, { only: open }).map((r) => r.matchKey))] : [];
    x.keys = found.length ? keys.filter(ok) : keys;
    x.recalls = found.map((r) => ({ ...r, tags: hazardTags(r), recent: String(r.date) >= tenYearsAgo }));
    x.status = x.recalls.some((r) => r.modelHit) ? 'model' : x.recalls.length ? 'brand' : x.openKeys.length || (!x.detailed && !keys.length) ? 'review' : keys.length ? 'none' : 'unsearchable';
    x.surfaces = [...x.surfaces];
    x.answerCount = x.answers.length;
    x.recallMentions = x.answers.filter((a) => a.mentionsRecall).length;
    x.leaves.sort((a, b) => a.rank - b.rank);
    if (!x.leaves.length) {
      const k = leaves.find((l) => l.entityIds.includes(x.id))?.key;
      if (k) x.leaves.push({ key: k, rank: null, previous_rank: null });
    }
  }

  const named = [...entities.values()].filter((x) => x.answerCount > 0);
  const withRecalls = named.filter((x) => x.recalls.length);
  const stats = {
    brandsNamed: named.length,
    brandsWithRecalls: withRecalls.length,
    answersNamingRecalled: withRecalls.reduce((n, x) => n + x.answerCount, 0),
    answersMentioningRecall: withRecalls.reduce((n, x) => n + x.recallMentions, 0),
    questions: Object.keys(questions).length,
    answers: Object.values(questions).reduce((n, q) => n + q.responses.length, 0),
  };
  return { week_start: snapshot.week_start, run: snapshot.run, models: snapshot.models || [], leaves, entities: Object.fromEntries([...entities].map(([k, v]) => [k, v])), questions, stats, leafByKey };
}
