// Downloads official recall records and keeps the fields this service shows.
// Sources: U.S. CPSC (saferproducts.gov), Health Canada (recalls-rappels.canada.ca), U.S. FDA food enforcement (open.fda.gov).
import { mkdir, writeFile } from 'node:fs/promises';

const DATA = process.env.DATA_DIR || 'data';
const log = (...a) => console.log('[recalls]', ...a);
const cut = (s, n) => (typeof s === 'string' && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? null);
const names = (xs) => (Array.isArray(xs) ? xs.map((x) => x?.Name).filter(Boolean) : []);

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'before-cart (github.com/bagdoeon827-stack/before-cart)', Accept: 'application/json' } });
      if (res.ok) return await res.json();
      log(`${res.status} from ${url}`);
    } catch (err) { log(`${err.message} from ${url}`); }
    await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
  }
  throw new Error(`could not read ${url}`);
}

export function trimCpsc(r) {
  return {
    source: 'cpsc',
    id: `cpsc-${r.RecallNumber || r.RecallID}`,
    number: r.RecallNumber,
    date: r.RecallDate?.slice(0, 10) || null,
    title: r.Title,
    url: r.URL,
    description: cut(r.Description, 700),
    products: (r.Products || []).map((p) => ({ name: p.Name, model: cut(p.Model, 300), units: p.NumberOfUnits, type: p.Type })),
    firms: { manufacturers: names(r.Manufacturers), importers: names(r.Importers), distributors: names(r.Distributors), retailers: names(r.Retailers) },
    countries: names(r.ManufacturerCountries),
    hazards: names(r.Hazards).map((h) => cut(h, 400)),
    remedies: names(r.Remedies).map((h) => cut(h, 300)),
    injuries: names(r.Injuries).map((h) => cut(h, 300)),
    contact: cut(r.ConsumerContact, 400),
    image: r.Images?.[0]?.URL || null,
    upcs: (r.ProductUPCs || []).map((u) => u.UPC).filter(Boolean).slice(0, 20),
  };
}

export function trimFda(r) {
  return {
    source: 'fda',
    id: `fda-${r.recall_number}`,
    number: r.recall_number,
    date: r.recall_initiation_date ? `${r.recall_initiation_date.slice(0, 4)}-${r.recall_initiation_date.slice(4, 6)}-${r.recall_initiation_date.slice(6, 8)}` : null,
    title: cut(r.product_description, 200),
    url: `https://www.accessdata.fda.gov/scripts/ires/index.cfm?Product=${encodeURIComponent(r.recall_number)}`,
    description: cut(r.product_description, 700),
    products: [{ name: cut(r.product_description, 200), model: cut(r.code_info, 300) }],
    firms: { manufacturers: [r.recalling_firm].filter(Boolean), importers: [], distributors: [], retailers: [] },
    countries: [r.country].filter(Boolean),
    hazards: [cut(r.reason_for_recall, 400)].filter(Boolean),
    remedies: [], injuries: [], contact: null, image: null, upcs: [],
    classification: r.classification, status: r.status,
  };
}

// Health Canada's open data file; field names are mapped defensively because the file is a flat export.
export function trimHealthCanada(r) {
  const pick = (...ks) => { for (const k of ks) if (r[k]) return r[k]; return null; };
  const id = pick('NID', 'Recall id', 'recallId', 'RecallID', 'id');
  const url = pick('URL', 'Url', 'url', 'Link');
  const title = pick('Title', 'TITLE', 'title', 'Product', 'Issue');
  const date = pick('Last updated', 'Date published', 'Recall date', 'DATE_PUBLISHED', 'date');
  return {
    source: 'healthcanada',
    id: `hc-${id}`,
    number: id,
    date: typeof date === 'string' ? date.slice(0, 10) : null,
    title: cut(title, 240),
    url: url && !String(url).startsWith('http') ? `https://recalls-rappels.canada.ca${url}` : url,
    description: cut(pick('Issue', 'Summary', 'What you should do'), 700),
    products: [{ name: cut(pick('Product', 'Products', 'Title'), 240), model: cut(pick('Model', 'Models'), 300) }],
    firms: { manufacturers: [pick('Company', 'Companies', 'Manufacturer', 'Brand(s)', 'Brand')].filter(Boolean), importers: [], distributors: [], retailers: [] },
    countries: [], hazards: [cut(pick('Hazard identified', 'Issue', 'Hazard'), 400)].filter(Boolean), remedies: [], injuries: [], contact: null, image: null, upcs: [],
    category: pick('Category', 'Recall category', 'Organization'),
  };
}

async function main() {
  await mkdir(`${DATA}/recalls`, { recursive: true });
  const meta = { fetched_at: new Date().toISOString(), sources: {} };

  const cpsc = await getJson('https://www.saferproducts.gov/RestWebServices/Recall?format=json');
  const cpscRows = cpsc.map(trimCpsc).filter((r) => r.date);
  await writeFile(`${DATA}/recalls/cpsc.json`, JSON.stringify(cpscRows));
  meta.sources.cpsc = { count: cpscRows.length, newest: cpscRows.map((r) => r.date).sort().at(-1) };
  log(`CPSC ${cpscRows.length}`);

  try {
    const hc = await getJson('https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/HCRSAMOpenData.json');
    const rows = Array.isArray(hc) ? hc : hc.data || hc.results || Object.values(hc)[0] || [];
    await writeFile(`${DATA}/recalls/healthcanada.sample.json`, JSON.stringify(rows.slice(0, 40), null, 1));
    const trimmed = rows.map(trimHealthCanada).filter((r) => r.title);
    await writeFile(`${DATA}/recalls/healthcanada.json`, JSON.stringify(trimmed));
    meta.sources.healthcanada = { count: trimmed.length, keys: Object.keys(rows[0] || {}) };
    log(`Health Canada ${trimmed.length}`);
  } catch (err) { meta.sources.healthcanada = { error: err.message }; log(err.message); }

  try {
    const terms = ['infant formula', 'baby food', 'infant', 'toddler'];
    const seen = new Map();
    for (const t of terms) {
      const j = await getJson(`https://api.fda.gov/food/enforcement.json?search=product_description:%22${encodeURIComponent(t)}%22&limit=1000`);
      for (const r of j.results || []) seen.set(r.recall_number, trimFda(r));
    }
    const rows = [...seen.values()];
    await writeFile(`${DATA}/recalls/fda.json`, JSON.stringify(rows));
    meta.sources.fda = { count: rows.length };
    log(`FDA ${rows.length}`);
  } catch (err) { meta.sources.fda = { error: err.message }; log(err.message); }

  await writeFile(`${DATA}/recalls/meta.json`, JSON.stringify(meta, null, 1));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
