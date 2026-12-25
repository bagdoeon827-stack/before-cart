// Connects a GenRank.com brand or product to official recall records.
// A record counts only when the recalling, importing or distributing firm carries the brand's name
// (or the product names carry a distinctive multi-word brand), and the record concerns children's products.

const SUFFIX = /\b(incorporated|inc|llc|l l c|ltd|limited|co|company|corp|corporation|gmbh|ag|bv|b v|nv|sa|s a|sas|srl|spa|plc|pty|oy|ab|as|kg|k k|kk|holdings?|group|international|intl|enterprises?|industries|usa|us|u s|america|north america|canada|na|the)\b/g;
// Words that are too common to stand alone as a brand.
export const GENERIC = new Set(['baby', 'babies', 'infant', 'kids', 'kid', 'child', 'children', 'little', 'mini', 'smart', 'first', 'happy', 'my', 'mom', 'mama', 'mother', 'joy', 'care', 'home', 'play', 'toys', 'toy', 'love', 'learning', 'pure', 'natural', 'organic', 'premium', 'best', 'super', 'magic', 'star', 'sun', 'moon', 'nature', 'life', 'bear', 'pet', 'pets', 'one', 'plus', 'pro', 'max', 'new', 'original', 'classic', 'design', 'designs', 'products', 'brand', 'world', 'store', 'shop', 'official', 'korea', 'korean', 'global', 'online', 'company', 'stroller', 'carrier', 'monitor', 'bottle', 'formula', 'diaper', 'diapers', 'wipes']);
const CHILD = /\b(baby|babies|infant|infants|newborn|newborns|toddler|toddlers|child|children|childrens|kid|kids|youth|juvenile|crib|cribs|bassinet|bassinets|stroller|strollers|car seats?|booster seats?|high ?chairs?|play ?yards?|bouncers?|teethers?|pacifiers?|sippy|nursery|diapers?|onesies?|bibs?|toys?|dolls?|rattles?|baby monitors?|formula|baby food|nipples?)\b/;

export function norm(s) {
  return String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function cleanFirm(s) {
  let n = norm(String(s ?? '').split(/,\s*of\s|\s+of\s+[A-Z][a-z]+,\s*[A-Z]{2}\b/)[0]);
  n = n.replace(/\bdba\b.*$/, '').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
  return n;
}

const hasLatin = (s) => /[A-Za-z]{2,}/.test(s ?? '');

function hostRoot(website) {
  if (!website) return [];
  let h = String(website).toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  const parts = h.split('.');
  // drop the public suffix (one or two labels such as com, co.kr)
  const sld = parts.length >= 3 && ['co', 'com', 'or', 'ne', 'ac', 'go'].includes(parts.at(-2)) ? parts.at(-3) : parts.at(-2);
  if (!sld) return [];
  const out = new Set([norm(sld)]);
  const first = sld.split('-')[0];
  if (first.length >= 4) out.add(norm(first));
  return [...out];
}

// Brand keys: normalised Latin strings a firm name should start with.
export function brandKeys(entity) {
  const latin = [entity.name, ...(entity.aliases || [])].filter(hasLatin).map(norm).filter(Boolean);
  const keys = new Set();
  for (const s of latin) {
    const w = s.split(' ');
    if (w[0].length >= 4 && !GENERIC.has(w[0]) && !/^\d/.test(w[0])) keys.add(w[0]);
    if (w.length >= 2 && !/^\d+$/.test(w[1])) {
      const two = `${w[0]} ${w[1]}`;
      if (!(GENERIC.has(w[0]) && GENERIC.has(w[1])) && two.length >= 6) keys.add(two);
    }
  }
  for (const r of hostRoot(entity.website)) if (r.length >= 4 && !GENERIC.has(r)) keys.add(r);
  for (const k of entity.extraKeys || []) keys.add(norm(k));
  for (const k of entity.dropKeys || []) keys.delete(norm(k));
  return [...keys];
}

// Model words: what is left of a Latin product name once the brand is removed (Fox 5 Renew → fox, renew).
// Checked brand names come off whole (Fisher-Price, not Fisher); otherwise the shortest key does.
export function modelWords(entity, keys = brandKeys(entity), checked = []) {
  const order = [...[...checked].sort((x, y) => y.length - x.length), ...[...keys].sort((x, y) => x.length - y.length)];
  const latin = [entity.name, ...(entity.aliases || [])].filter(hasLatin).map(norm);
  const words = new Set();
  for (const s of latin) {
    let rest = s;
    for (const k of order) if (rest.startsWith(`${k} `) || rest === k) { rest = rest.slice(k.length).trim(); break; }
    for (const w of rest.split(' ')) if ((w.length >= 3 || /^v\d$/.test(w)) && !/^\d+$/.test(w) && !GENERIC.has(w)) words.add(w);
  }
  const brandWords = new Set(checked.flatMap((k) => k.split(' ')));
  return [...words].filter((w) => !brandWords.has(w) || checked.includes(w));
}

const startsWithKey = (text, key) => text === key || text.startsWith(`${key} `);
const containsKey = (text, key) => ` ${text} `.includes(` ${key} `);

// Health Canada also files investigations and advice pages; those are not recalls.
export const isRecallNotice = (r) => !/\binvestigation into\b|^\s*health canada warns\b|\bsettle lawsuit\b|\bmay cause serious inj/i.test(r.title || '');

export function isChildRelated(r) {
  const t = norm([r.title, r.category, ...(r.products || []).map((p) => p.name), ...(r.hazards || [])].join(' '));
  if (/^(Infant products|Toys and games|Child Car Seat|Booster Seat)/.test(r.category || '')) return true;
  return CHILD.test(t);
}

export function recallFirms(r) {
  const f = r.firms || {};
  const firms = [...(f.manufacturers || []), ...(f.importers || []), ...(f.distributors || [])].map(cleanFirm).filter(Boolean);
  const title = String(r.title || '');
  const tc = title.match(/^Transport Canada Recall\s*-\s*[\w-]+\s*-\s*(.+)$/i);
  if (tc) firms.push(cleanFirm(tc[1]));
  const lead = title.split(/\s+(?:recalls?|recalled|announces?|issues?)\s+/i)[0];
  if (lead && lead !== title) firms.push(cleanFirm(lead));
  const brand = title.match(/^(.+?)\s+brand\s+/i);
  if (brand) firms.push(cleanFirm(brand[1]));
  return [...new Set(firms)];
}

// Returns { level: 'firm' | 'product', key } or null.
export function matchRecall(entity, r, keys = brandKeys(entity)) {
  if (!keys.length) return null;
  const firms = recallFirms(r);
  for (const k of keys) for (const f of firms) if (startsWithKey(f, k)) return { level: 'firm', key: k };
  const productText = norm([r.title, ...(r.products || []).map((p) => `${p.name} ${p.model || ''}`)].join(' '));
  for (const k of keys) {
    const distinctive = k.includes(' ') || k.length >= 6;
    if (distinctive && containsKey(productText, k)) return { level: 'product', key: k };
  }
  return null;
}

export function modelHit(entity, r, words = modelWords(entity)) {
  if (!words.length) return false;
  const text = norm((r.products || []).map((p) => `${p.name} ${p.model || ''}`).join(' ') + ' ' + r.title);
  return words.every((w) => containsKey(text, w));
}

// Build an index once, then look up many entities.
export function indexRecalls(records) {
  const usable = records.filter((r) => isRecallNotice(r) && isChildRelated(r)).map((r) => ({ r, firms: recallFirms(r) }));
  const byFirstWord = new Map();
  for (const x of usable) for (const f of x.firms) {
    const w = f.split(' ')[0];
    if (!byFirstWord.has(w)) byFirstWord.set(w, []);
    byFirstWord.get(w).push(x);
  }
  return { usable, byFirstWord };
}

export function recallsFor(entity, index, { exclude = [], only = null } = {}) {
  const all = brandKeys(entity);
  const keys = only ? all.filter((k) => only(k)) : all;
  const words = modelWords(entity, all, only ? keys : []);
  const skip = new Set(exclude);
  const seen = new Map();
  const candidates = new Set();
  for (const k of keys) for (const x of index.byFirstWord.get(k.split(' ')[0]) || []) candidates.add(x);
  const distinctive = keys.filter((k) => k.includes(' ') || k.length >= 6);
  if (distinctive.length) for (const x of index.usable) candidates.add(x);
  for (const x of candidates) {
    if (skip.has(x.r.id) || seen.has(x.r.id)) continue;
    const m = matchRecall(entity, x.r, keys);
    if (m) seen.set(x.r.id, { ...x.r, match: m.level, matchKey: m.key, modelHit: modelHit(entity, x.r, words) });
  }
  return [...seen.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
