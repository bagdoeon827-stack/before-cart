// Builds the static site into dist/: one page per field, brand and question, share pictures, search index, sitemap.
import { mkdir, readFile, writeFile, access, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { buildModel } from '../lib/model.mjs';
import { homePage, leafPage, entityPage, questionPage, listPage, methodPage, notFoundPage } from '../lib/render.mjs';
import { ogSvg, renderPng } from '../lib/og.mjs';
import { dot, monthDot, SOURCE, pathOf } from '../lib/format.mjs';

const DATA = process.env.DATA_DIR || 'data';
const OUT = process.env.OUT_DIR || 'dist';
const SITE = (process.env.SITE_URL || 'https://bagdoeon827-stack.github.io/before-cart/').replace(/\/?$/, '/');
const BASE = new URL(SITE).pathname;
const NO_OG = process.env.NO_OG === '1';
const log = (...a) => console.log('[build]', ...a);
const readJson = async (p, d = null) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return d; } };
const exists = (p) => access(p).then(() => true, () => false);

async function write(rel, content) {
  const p = `${OUT}/${rel}`;
  await mkdir(p.slice(0, p.lastIndexOf('/')), { recursive: true });
  await writeFile(p, content);
}

// Picks the question whose answers name the most brands with recall records, and five lines from it.
export function pickHero(m) {
  const scored = Object.values(m.questions).map((q) => {
    const ids = new Set(q.responses.flatMap((r) => r.entityIds));
    const red = [...ids].filter((id) => m.entities[id]?.recalls.length).length;
    return { q, red, total: ids.size };
  }).filter((x) => x.total >= 3).sort((a, b) => b.red - a.red || b.total - a.total);
  const best = scored[0];
  if (!best) return null;
  const lines = [];
  const used = new Set();
  const models = new Set();
  const cands = best.q.responses.flatMap((r) => r.entityIds.map((id) => {
    const x = m.entities[id];
    const a = x.answers.find((y) => y.question === best.q.slug && y.model_id === r.model_id && y.excerpt);
    return a ? { a, x } : null;
  })).filter(Boolean);
  const pick = (pred, limit) => { for (const c of cands) { if (lines.length >= limit) break; if (used.has(c.x.id) || !pred(c)) continue; if (models.has(c.a.model_id) && cands.some((d) => !used.has(d.x.id) && pred(d) && !models.has(d.a.model_id))) continue; lines.push(c); used.add(c.x.id); models.add(c.a.model_id); } };
  pick((c) => c.x.recalls.length > 0, 3);
  pick((c) => c.x.status === 'none', 4);
  pick(() => true, 5);
  return { q: best.q, lines };
}

async function fonts() {
  const pen = '.cache/fonts/NanumPenScript-Regular.ttf';
  if (!(await exists(pen))) {
    await mkdir('.cache/fonts', { recursive: true });
    const res = await fetch('https://raw.githubusercontent.com/google/fonts/main/ofl/nanumpenscript/NanumPenScript-Regular.ttf');
    if (!res.ok) throw new Error(`Nanum Pen Script: ${res.status}`);
    await writeFile(pen, Buffer.from(await res.arrayBuffer()));
  }
  const dir = 'node_modules/pretendard/dist/public/static/alternative';
  return [`${dir}/Pretendard-ExtraBold.ttf`, `${dir}/Pretendard-Regular.ttf`, pen];
}

export async function build() {
  const snapshot = await readJson(`${DATA}/genrank/snapshot.json`);
  if (!snapshot) throw new Error(`${DATA}/genrank/snapshot.json is missing: run the data workflow with GENRANK_API_KEY first`);
  const recalls = [];
  const counts = {};
  for (const s of ['cpsc', 'healthcanada', 'fda']) {
    const rows = (await readJson(`${DATA}/recalls/${s}.json`, [])).map((r) => ({ ...r, source: r.source || s }));
    counts[s] = rows.length;
    recalls.push(...rows);
  }
  const meta = await readJson(`${DATA}/recalls/meta.json`, {});
  const status = await readJson(`${DATA}/genrank/status.json`, null);
  const overrides = await readJson('overrides.json', {});
  const m = buildModel({ snapshot, recalls, overrides });
  const ogName = (slug) => createHash('sha1').update(slug).digest('hex').slice(0, 12);
  const version = createHash('sha1').update(`${m.week_start}|${meta.fetched_at}|${await readFile('site/site.css', 'utf8')}${await readFile('site/app.js', 'utf8')}`).digest('hex').slice(0, 8);
  const ctx = {
    site: SITE, base: BASE, week: m.week_start, version, ogName, counts,
    recallsFetched: meta.fetched_at, hero: pickHero(m), status,
    recallSources: Object.entries(SOURCE).map(([, v]) => v.name).join(', '),
  };
  const pages = [];
  const put = async (rel, html) => { await write(rel, html); pages.push(rel); };
  await put('index.html', homePage(ctx, m));
  for (const leaf of m.leaves) if (leaf.entityIds.length) await put(`${pathOf.leaf(leaf.path)}index.html`, leafPage(ctx, m, leaf));
  const shown = Object.values(m.entities).filter((x) => x.answerCount || x.leaves.some((l) => l.rank));
  for (const x of shown) await put(`${decodeURIComponent(pathOf.entity(x.slug))}index.html`, entityPage(ctx, m, x));
  for (const q of Object.values(m.questions)) await put(`${decodeURIComponent(pathOf.question(q.slug))}index.html`, questionPage(ctx, m, q));
  await put('list/index.html', listPage(ctx));
  await put('method/index.html', methodPage(ctx, m));
  await write('404.html', notFoundPage(ctx));

  await write('assets/site.css', await readFile('site/site.css'));
  await write('assets/app.js', await readFile('site/app.js'));
  await write('favicon.svg', await readFile('site/favicon.svg'));
  // fonts are served from the site itself: Pretendard (variable, split by Unicode range), 나눔명조, 나눔손글씨 펜
  const woff2 = (src) => !/\.woff$/.test(src);
  await cp('node_modules/pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css', `${OUT}/assets/fonts/pretendard/pretendardvariable-dynamic-subset.css`);
  await cp('node_modules/pretendard/dist/web/variable/woff2-dynamic-subset', `${OUT}/assets/fonts/pretendard/woff2-dynamic-subset`, { recursive: true });
  for (const [pkg, files] of [['nanum-myeongjo', ['400.css', '700.css']], ['nanum-pen-script', ['400.css']]]) {
    for (const f of files) await cp(`node_modules/@fontsource/${pkg}/${f}`, `${OUT}/assets/fonts/${pkg}/${f}`);
    await cp(`node_modules/@fontsource/${pkg}/files`, `${OUT}/assets/fonts/${pkg}/files`, { recursive: true, filter: woff2 });
  }
  const index = shown.map((x) => ({ s: x.slug, n: x.name, a: x.aliases.slice(0, 4), l: m.leafByKey[x.leaves[0]?.key]?.short || '', st: x.status, r: x.recalls.map((r) => r.id), k: x.keys[0] || '' }));
  await write('data/index.json', JSON.stringify({ week: m.week_start, recalls_fetched: meta.fetched_at, entities: index }));
  await write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${SITE}${p.replace(/index\.html$/, '').split('/').map(encodeURIComponent).join('/')}</loc><lastmod>${(meta.fetched_at || m.week_start).slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  await write('.nojekyll', '');

  if (!NO_OG) {
    const fontFiles = await fonts();
    const foot = `AI 6곳 추천 · GenRank.com ${dot(m.week_start)} 주 측정 · 출처: GenRank.com`;
    const s = m.stats;
    const og = [['og/home.png', { kicker: '이번 주 AI가 추천한 아기용품', title: `${s.brandsNamed}곳 중 ${s.brandsWithRecalls}곳에 공식 리콜 기록`, pen: `리콜을 말한 AI 답 ${s.answersMentioningRecall}개`, foot }]];
    for (const leaf of m.leaves) if (leaf.entityIds.length) {
      const red = leaf.entityIds.filter((id) => m.entities[id].recalls.length).length;
      og.push([`og/c-${leaf.path}.png`, { kicker: `${leaf.short} · AI 추천과 리콜 기록`, title: `AI가 부른 ${leaf.entityIds.length}곳 중 ${red}곳에 리콜 기록`, pen: red ? '담기 전에 모델명 확인' : '미국·캐나다 기록에서 찾지 못함', penColor: red ? '#c9342a' : '#2f6b55', foot }]);
    }
    for (const x of shown) {
      const r0 = x.recalls[0];
      const pen = x.status === 'model' ? `이 모델 이름이 들어간 리콜 ${x.recalls.filter((r) => r.modelHit).length}건` : x.status === 'brand' ? `같은 브랜드 리콜 ${x.recalls.length}건 · 최근 ${monthDot(r0.date)}` : x.status === 'none' ? '미국·캐나다 기록에서 찾지 못함' : x.status === 'review' ? '아직 확인하지 못함' : '해외 기록과 맞추지 못한 이름';
      og.push([`og/b-${ogName(x.slug)}.png`, { kicker: `AI 답 ${x.answerCount}개에서 추천됨`, title: x.name, pen, penColor: x.recalls.length ? '#c9342a' : x.status === 'none' ? '#2f6b55' : '#5e6461', foot }]);
    }
    for (const q of Object.values(m.questions)) {
      const ids = new Set(q.responses.flatMap((r) => r.entityIds));
      const red = [...ids].filter((id) => m.entities[id].recalls.length).length;
      og.push([`og/q-${ogName(q.slug)}.png`, { kicker: 'AI에게 이렇게 물었을 때', title: `“${q.text}”`, pen: `답에 나온 ${ids.size}곳 중 리콜 기록 ${red}곳`, penColor: red ? '#c9342a' : '#2f6b55', foot }]);
    }
    for (const [rel, spec] of og) await write(rel, renderPng(ogSvg(spec), fontFiles));
    log(`${og.length} share pictures`);
  }
  log(`${pages.length} pages for week ${m.week_start}: ${JSON.stringify(m.stats)}`);
  return { m, pages };
}

if (import.meta.url === `file://${process.argv[1]}`) await build();
