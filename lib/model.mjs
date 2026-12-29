// Turns a GenRank.com week and the recall records into what each page shows.
import { LEAVES, leafByKey } from './leaves.mjs';
import { indexRecalls, recallsFor, brandKeys } from './match.mjs';
import { APPROVED, REJECTED, KO_CHECKED, rulesFor } from './brands.mjs';
import { hazardTags } from './hazards.mjs';

// Only the word itself counts. “손가락 끼임 방지” or a general choking tip is not about a recall, and 회수량 is a milk volume.
const RECALL_WORDS = /리콜|회수(?![량율률])|\brecall(?:s|ed|ing)?\b/i;
export const GENRANK = 'https://www.genrank.com';
export const gr = {
  entity: (slug) => `${GENRANK}/ko-kr/e/${encodeURIComponent(slug)}`,
  category: (key) => `${GENRANK}/ko-kr/c/${key}`,
  question: (slug) => `${GENRANK}/ko-kr/q/${encodeURIComponent(slug)}`,
};

// The sentence of an answer that names the entity, cut to a readable length.
// AI answers arrive as Markdown: keep the words of a link, drop its address, bullets and citation marks.
// Lines stay apart, so one list item is never glued to the next.
const MD_LINK = /\[((?:[^[\]]|\[[^\]]*\])+)\]\(https?:\/\/[^)\s]+\)/g;
export function excerpt(text, names, max = 170) {
  if (!text) return null;
  const clean = text.replace(MD_LINK, '$1').replace(/https?:\/\/\S+/g, '').replace(/\*\*|__|#+\s|\[(\d+)\]/g, '')
    .replace(/(^|\n)[ \t]*(?:[*•]|-(?=\s))\s+/g, '$1').replace(/(^|\s)\*\s+/g, '$1')
    .replace(/(^|\n)[-:| \t]{3,}(?=\n|$)/g, '$1').replace(/(^|\n)[ \t]*\|[ \t]*/g, '$1').replace(/[ \t]*\|[ \t]*(?=\n|$)/g, '').replace(/[ \t]*\|[ \t]*/g, ' · ')
    .replace(/[ \t]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim();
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
  // Read on to the end of the sentence or the line. A line that is only the name borrows the line under it.
  let end = at + hit.length;
  for (let step = 0; step < 2; step++) {
    const tail = clean.slice(end).search(/[.!?](?:\s|$)|\n/);
    if (tail < 0) { end = clean.length; break; }
    const stop = end + tail;
    if (clean[stop] !== '\n') { end = stop + 1; break; }
    end = stop;
    if (end - (at + hit.length) >= 12) break;
    if (step === 0) end = stop + 1;
  }
  if (end - start > max) end = start + max;
  const s = clean.slice(start, end).replace(/\n/g, ' ').trim();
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

const KO_WORD = /^[가-힣]{2,}[0-9]*$/;
const KO_LATIN = /^([가-힣]{2,})\s*\(([A-Za-z][^)]*)\)$/;
const LATIN_KO = /^([A-Za-z][^(]*?)\s*\(([가-힣]{2,})\)$/;
// Learns which Korean word names which brand from entities that carry both spellings.
// A word may carry a checked (approved) key only when the word itself has been checked.
export function koreanBrandWords(list, keysOf, approved, checked) {
  const map = new Map();
  const add = (word, keys) => {
    for (const k of keys) {
      if (approved.has(k) && !checked.has(word)) continue;
      if (!map.has(word)) map.set(word, new Set());
      map.get(word).add(k);
    }
  };
  for (const x of list) {
    const keys = keysOf(x);
    if (!keys.length) continue;
    for (const n of [x.name, ...(x.aliases || [])]) {
      if (KO_WORD.test(n)) add(n, keys);
      const a = String(n).match(KO_LATIN);
      if (a) add(a[1], brandKeys({ name: a[2] }).filter((k) => keys.includes(k)));
      const b = String(n).match(LATIN_KO);
      if (b) add(b[2], brandKeys({ name: b[1] }).filter((k) => keys.includes(k)));
    }
  }
  return map;
}

const dedupe = (rs) => {
  const seen = new Set();
  return rs.filter((r) => { const k = `${r.date}|${r.title}`; if (seen.has(k)) return false; seen.add(k); return true; });
};

export function buildModel({ snapshot, recalls, overrides = {}, approved = APPROVED, rejected = REJECTED, koChecked = KO_CHECKED, today = new Date() }) {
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

  const withRules = (x) => {
    const o = overrides[x.slug] || {};
    const rule = rulesFor(x.name);
    return { o, e: { ...x, extraKeys: [...rule.extraKeys, ...(o.extraKeys || [])], dropKeys: [...rule.dropKeys, ...(o.dropKeys || [])] } };
  };
  const ko = koreanBrandWords([...entities.values()].filter((x) => x.detailed), (x) => brandKeys(withRules(x).e), approved, koChecked);
  for (const x of entities.values()) {
    const { o, e } = withRules(x);
    // 부가부 폭스5 리뉴 is listed in Korean only: its first word names the brand. Compatible third-party products are not the brand.
    const first = String(x.name || '').split(/\s+/)[0];
    const lent = /호환/.test(x.name || '') ? null : ko.get(first);
    if (lent) {
      const own = brandKeys(e);
      const more = [...lent].filter((k) => !own.includes(k));
      const checkedKeys = more.filter((k) => approved.has(k));
      const use = checkedKeys.length ? checkedKeys : own.length ? [] : more;
      if (use.length) { e.extraKeys.push(...use); x.brandWord = first; }
    }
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
  // One answer counts once, however many of these brands it names.
  const redIds = new Set(withRecalls.map((x) => x.id));
  const redAnswers = Object.values(questions).flatMap((q) => q.responses).filter((r) => r.entityIds.some((id) => redIds.has(id)));
  const saysRecall = (r) => RECALL_WORDS.test(r.text || '');
  const stats = {
    brandsNamed: named.length,
    brandsWithRecalls: withRecalls.length,
    answersNamingRecalled: redAnswers.length,
    answersMentioningRecall: redAnswers.filter(saysRecall).length,
    questions: Object.keys(questions).length,
    answers: Object.values(questions).reduce((n, q) => n + q.responses.length, 0),
    // How many of each AI's answers named a brand with a recall record, and in how many of those the word recall appears.
    // The same question goes to all six in the same week, so these counts are comparable.
    byModel: (snapshot.models || []).map((mo) => {
      const total = Object.values(questions).reduce((n, q) => n + q.responses.filter((r) => r.model_id === mo.model_id).length, 0);
      const mine = redAnswers.filter((r) => r.model_id === mo.model_id);
      const named = mine.length;
      const said = mine.filter(saysRecall).length;
      return { id: mo.model_id, name: mo.name || mo.model_id, total, named, said };
    }).sort((a, b) => b.named - a.named || a.name.localeCompare(b.name)),
  };
  return { week_start: snapshot.week_start, run: snapshot.run, models: snapshot.models || [], leaves, entities: Object.fromEntries([...entities].map(([k, v]) => [k, v])), questions, stats, leafByKey };
}
