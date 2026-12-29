// Page templates. Every number on a page comes from the model built from GenRank.com and the recall records.
import { html, raw, esc } from './html.mjs';
import { dot, dotKst, monthDot, n, SOURCE, nextWeek, pathOf } from './format.mjs';
import { gr } from './model.mjs';

const ICON_CHECK = raw('<svg class="tick" viewBox="0 0 32 24" aria-hidden="true"><path d="M3 13c3 2 6 5 8 8 4-8 10-14 18-19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
const ext = raw('<span class="ext" aria-hidden="true">↗</span>');

export function verdict(x, { long = false } = {}) {
  const r = x.recalls || [];
  const recent = r.filter((y) => y.recent).length;
  const latest = r[0];
  if (x.status === 'model') {
    const m = r.filter((y) => y.modelHit).length;
    return html`<p class="pen pen-red">이 모델 이름이 들어간 리콜 ${m}건${long && r.length > m ? html` · 같은 브랜드 다른 제품 ${r.length - m}건` : ''}</p>`;
  }
  if (x.status === 'brand') {
    if (!recent) return html`<p class="pen pen-old">10년 넘은 리콜 ${r.length}건뿐 · 마지막 ${String(latest.date).slice(0, 4)}년 ${latest.tags[0]}</p>`;
    return html`<p class="pen pen-red">같은 브랜드 리콜 ${r.length}건${recent !== r.length ? html` (최근 10년 ${recent}건)` : ''} · 최근 ${monthDot(latest.date)} ${latest.tags[0]}</p>`;
  }
  if (x.status === 'none') return html`<p class="pen pen-green">미국·캐나다 리콜 기록에서 찾지 못함</p>`;
  if (x.status === 'review') return html`<p class="pen pen-grey">아직 확인하지 못함</p>`;
  return html`<p class="pen pen-grey">영문 브랜드 이름이 없어 해외 기록과 맞추지 못함</p>`;
}

const status = { model: '모델 리콜', brand: '브랜드 리콜', none: '찾지 못함', unsearchable: '맞추지 못함', review: '확인 전' };

// Shown when the stored week is not the newest completed one, or the last read failed.
export function freshness(ctx) {
  const st = ctx.status;
  if (!st) return '';
  const behind = st.latest_completed_week && st.stored_week && st.latest_completed_week > st.stored_week;
  if (!behind && st.ok) return '';
  const why = st.error === 'quota' ? 'GenRank.com API 하루 한도에 닿아' : st.error ? 'GenRank.com에 연결하지 못해' : '새 측정을 아직 다 읽지 못해';
  return `<p class="notice" role="status">${why} ${behind ? `${dot(st.latest_completed_week)} 주 대신 ` : ''}${dot(ctx.week)} 주 측정을 보여 줍니다. ${dotKst(st.checked_at)}에 확인했고, 6시간마다 다시 시도합니다.</p>`;
}

export function layout(ctx, { path, title, description, ogImage, body, jsonld, bodyClass = '' }) {
  const url = ctx.site + path;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="담기 전에">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(ctx.site + (ogImage || 'og/home.png'))}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="${ctx.base}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ctx.base}assets/fonts/pretendard/pretendardvariable-dynamic-subset.css">
<link rel="stylesheet" href="${ctx.base}assets/fonts/nanum-myeongjo/400.css">
<link rel="stylesheet" href="${ctx.base}assets/fonts/nanum-myeongjo/700.css">
<link rel="stylesheet" href="${ctx.base}assets/fonts/nanum-pen-script/400.css">
<link rel="stylesheet" href="${ctx.base}assets/site.css?v=${ctx.version}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${bodyClass}" data-base="${esc(ctx.base)}" data-week="${esc(ctx.week)}">
<a class="skip" href="#main">본문으로</a>
<header class="top"><div class="wrap top-in">
<a class="logo" href="${ctx.base}" aria-label="담기 전에 처음으로">담기 전에${ICON_CHECK}</a>
<nav class="top-nav" aria-label="주요 메뉴"><a href="${ctx.base}#fields">분야</a><a href="${ctx.base}list/" class="mylist">내 목록<span class="count" data-count hidden></span></a><a href="${ctx.base}method/">확인 방법</a></nav>
</div></header>
<main id="main" class="wrap">
${freshness(ctx)}${body}
</main>
<footer class="foot"><div class="wrap">
<p class="src"><strong>출처: GenRank.com</strong>. AI 답과 순위는 <a href="https://www.genrank.com/ko-kr/">GenRank.com</a>이 ${dot(ctx.week)} 주에 AI 6곳에 물어 잰 것입니다. 다음 측정은 ${dot(nextWeek(ctx.week))} 주입니다.</p>
<p>리콜 기록: ${ctx.recallSources}. 기록을 내려받은 날 ${dot(ctx.recallsFetched)}.</p>
<p>AI가 추천한 순위는 품질이나 판매 순위가 아닙니다. 이 서비스는 안전 인증이 아니며, 찾지 못한 기록이 없다는 뜻도 아닙니다. 국내 리콜은 <a href="https://www.safetykorea.kr/recall/recallBoard">제품안전정보센터</a>에서 함께 확인하세요.</p>
<p class="made"><a href="https://github.com/bagdoeon827-stack/before-cart">코드</a> · <a href="${ctx.base}method/">확인 방법과 한계</a> · AI 코딩 에이전트로 만들었습니다.</p>
</div></footer>
<script src="${ctx.base}assets/app.js?v=${ctx.version}" defer></script>
</body>
</html>`;
}

function answerLine(ctx, a, x) {
  const e = a.excerpt;
  const text = e ? e.text : x.name;
  const i = e ? text.indexOf(e.hit) : -1;
  const quote = i >= 0 ? html`${e.cutStart ? '…' : ''}${text.slice(0, i)}<mark>${e.hit}</mark>${text.slice(i + e.hit.length)}${e.cutEnd ? '…' : ''}` : html`<mark>${text}</mark>`;
  return html`<li class="line">
<blockquote class="said"><p>${quote}</p><cite>${a.model}</cite></blockquote>
<div class="note"><a class="note-name" href="${ctx.base}${pathOf.entity(x.slug)}">${x.name}</a> <a class="small" href="${gr.entity(x.slug)}">GenRank.com${ext}</a>${verdict(x)}</div>
</li>`;
}

function leafRow(ctx, m, leaf) {
  const xs = leaf.entityIds.map((id) => m.entities[id]);
  if (!xs.length) return html`<li><span class="field field-empty"><span class="field-name">${leaf.short}</span><span class="field-num">이번 주 AI 답에 나온 브랜드가 없습니다</span></span></li>`;
  const red = xs.filter((x) => x.recalls.length).length;
  return html`<li><a class="field" href="${ctx.base}${pathOf.leaf(leaf.path)}"><span class="field-name">${leaf.short}</span><span class="field-num">AI가 부른 ${xs.length}곳 중 <b class="${red ? 'red' : ''}">리콜 기록 ${red}곳</b></span></a></li>`;
}

function searchBox(ctx) {
  return html`<form class="search" role="search" action="${ctx.base}list/" onsubmit="return false">
<label for="q">브랜드나 모델명으로 찾기</label>
<div class="search-row"><input id="q" name="q" type="search" autocomplete="off" placeholder="예: 부가부 폭스, 이케아, 에르고베이비" data-search></div>
<ol class="results" data-results aria-live="polite"></ol>
</form>`;
}

// GenRank measures on Sunday, so the next run is seven days after the stored week.
function nextWeekLabel(week) {
  const d = new Date(`${week}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '다음 일요일';
  d.setUTCDate(d.getUTCDate() + 7);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 일요일`;
}

export function homePage(ctx, m) {
  const s = m.stats;
  const hero = ctx.hero;
  const lines = hero ? hero.lines.map(({ a, x }) => answerLine(ctx, a, x)) : [];
  const body = html`
<section class="intro">
<h1>AI가 추천한 아기용품,<br>담기 전에 리콜 기록부터.</h1>
<p class="lede">AI 6곳이 이번 주 추천한 브랜드와 모델을 미국·캐나다 정부의 공식 리콜 기록과 한 줄씩 맞춰 봤습니다.</p>
</section>
${searchBox(ctx)}
<nav class="jump" aria-label="분야 바로 가기">${m.leaves.filter((l) => l.entityIds.length).slice(0, 6).map((l) => html`<a href="${ctx.base}${pathOf.leaf(l.path)}">${l.short}</a>`)}<a href="#fields">전체</a></nav>
${hero ? html`<section class="sheet" aria-labelledby="hero-q">
<p class="ask">AI에게 이렇게 물었을 때</p>
<h2 id="hero-q" class="question"><a href="${ctx.base}${pathOf.question(hero.q.slug)}">“${hero.q.text}”</a></h2>
<p class="meta">GenRank.com ${dot(hero.q.week_start || m.week_start)} 주 측정 · <a href="${gr.question(hero.q.slug)}">질문 원래 페이지${ext}</a></p>
<ol class="lines">${lines}</ol>
</section>` : ''}
<section class="fact" aria-label="이번 주 숫자">
<p>이번 주 AI 6곳은 아기용품 질문 ${n(s.questions)}개에 답 ${n(s.answers)}개를 내며 브랜드·제품 <b>${n(s.brandsNamed)}곳</b>을 불렀습니다. 그중 <b class="red">${n(s.brandsWithRecalls)}곳</b>은 미국·캐나다 공식 리콜 기록이 있습니다. 이 브랜드가 나온 답은 <b>${n(s.answersNamingRecalled)}개</b>이고, 그 가운데 리콜이라는 말이 나온 답은 <b class="red">${n(s.answersMentioningRecall)}개</b>입니다.</p>
</section>
${s.byModel && s.byModel.length ? html`<section class="models" aria-labelledby="models-h">
<h2 id="models-h" class="h2">리콜 기록이 있는 브랜드를 가장 자주 부른 AI</h2>
<p class="sub">같은 질문 ${n(s.questions)}개를 AI 6곳에 같은 주에 물었습니다. 아래는 그 답 가운데 공식 리콜 기록이 있는 브랜드가 나온 답의 수입니다.</p>
<ul class="models-list">${s.byModel.map((mo) => html`<li class="mrow">
<span class="mrow-name">${mo.name}</span>
<span class="mrow-bar"><i style="width:${mo.total ? Math.round((mo.named / mo.total) * 100) : 0}%"></i></span>
<span class="mrow-num">답 ${n(mo.total)}개 중 ${n(mo.named)}개<span class="mrow-sub">리콜 언급 ${n(mo.said)}개</span></span>
</li>`)}</ul>
</section>` : ''}
<section class="recheck" aria-labelledby="recheck-h">
<h2 id="recheck-h" class="h2">다음 측정은 ${nextWeekLabel(m.week_start)}입니다</h2>
<p>리콜은 사고가 난 뒤에 올라옵니다. 오늘 “기록 없음”이던 제품이 다음 주에 리콜될 수 있습니다. 담아 두면 측정이 끝날 때마다 다시 맞춰 보고, 새 리콜이 생기면 목록 맨 위에 올려 둡니다.</p>
<p class="act"><button class="btn" type="button" data-ics>다음 측정 뒤 다시 확인 알림 받기</button> <button class="btn btn-line" type="button" data-share data-title="AI 답 ${n(s.answersNamingRecalled)}개에 리콜 기록이 있는 아기용품 브랜드가 나왔고, 그중 리콜이라는 말이 나온 답은 ${n(s.answersMentioningRecall)}개였습니다">이 숫자 공유하기</button></p>
</section>
<section id="fields" aria-labelledby="fields-h">
<h2 id="fields-h" class="h2">무엇을 사려고 하나요?</h2>
<ul class="fields">${m.leaves.map((l) => leafRow(ctx, m, l))}</ul>
</section>
<section class="mine" data-mine hidden aria-labelledby="mine-h"><h2 id="mine-h" class="h2">내 목록</h2><ol class="mine-list" data-mine-list></ol><p><a class="btn" href="${ctx.base}list/">목록 열기</a></p></section>`;
  return layout(ctx, {
    path: '',
    title: '담기 전에: AI가 추천한 아기용품, 리콜 기록부터',
    description: `AI 6곳이 ${dot(m.week_start)} 주에 추천한 아기용품 ${s.brandsNamed}곳 중 ${s.brandsWithRecalls}곳에 미국·캐나다 공식 리콜 기록이 있습니다. 결제 전에 모델별로 확인하세요. 출처: GenRank.com`,
    ogImage: 'og/home.png',
    body,
    jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: '담기 전에', url: ctx.site, inLanguage: 'ko' },
    bodyClass: 'home',
  });
}

function entityRow(ctx, m, leaf, x, i) {
  const lr = x.leaves.find((l) => l.key === leaf.key);
  const move = lr?.previous_rank && lr.rank ? (lr.previous_rank > lr.rank ? `▲${lr.previous_rank - lr.rank}` : lr.previous_rank < lr.rank ? `▼${lr.rank - lr.previous_rank}` : '') : lr?.rank && lr.previous_rank === null ? '새로' : '';
  return html`<li class="row" data-entity="${x.slug}">
<span class="row-n">${lr?.rank ?? '–'}</span>
<div class="row-main">
<h3 class="row-name"><a href="${ctx.base}${pathOf.entity(x.slug)}">${x.name}</a></h3>
<p class="row-meta">${x.surfaces.length ? `AI ${x.surfaces.length}곳이 답 ${x.answerCount}개에서 불렀음` : 'GenRank.com 순위에만 있음'} · <a href="${gr.entity(x.slug)}">GenRank.com ${lr?.rank ? `${lr.rank}위` : ''}${move ? ` ${move}` : ''}${ext}</a></p>
${verdict(x)}
</div>
<div class="row-act"><button type="button" class="btn btn-s" data-add="${x.slug}" data-name="${x.name}" data-status="${x.status}" data-recalls="${x.recalls.map((r) => r.id).join(' ')}">담기</button></div>
</li>`;
}

export function leafPage(ctx, m, leaf) {
  const xs = leaf.entityIds.map((id) => m.entities[id]).sort((a, b) => (a.leaves.find((l) => l.key === leaf.key)?.rank ?? 999) - (b.leaves.find((l) => l.key === leaf.key)?.rank ?? 999) || b.answerCount - a.answerCount);
  const red = xs.filter((x) => x.recalls.length);
  const qs = leaf.questionSlugs.map((s) => m.questions[s]);
  const body = html`
<p class="crumb"><a href="${ctx.base}">담기 전에</a> / 분야</p>
<h1>${leaf.short}</h1>
<p class="lede">AI 6곳이 이번 주 이 분야 질문 ${qs.length}개에 답하며 부른 ${xs.length}곳을 리콜 기록과 맞춰 봤습니다. <b class="${red.length ? 'red' : ''}">${red.length}곳</b>에 미국·캐나다 공식 리콜 기록이 있습니다.</p>
<p class="meta">GenRank.com ${dot(leaf.week_start)} 주 측정 · <a href="${gr.category(leaf.key)}">${leaf.name_ko} 원래 순위${ext}</a></p>
${qs.length ? html`<details class="asked"><summary>AI에게 물은 질문 ${qs.length}개</summary><ul>${qs.map((q) => html`<li><a href="${ctx.base}${pathOf.question(q.slug)}">${q.text}</a> <a class="small" href="${gr.question(q.slug)}">GenRank.com${ext}</a></li>`)}</ul></details>` : ''}
<ol class="rows">${xs.map((x, i) => entityRow(ctx, m, leaf, x, i))}</ol>`;
  return layout(ctx, {
    path: pathOf.leaf(leaf.path),
    title: `${leaf.short}: AI 추천 ${xs.length}곳 중 리콜 기록 ${red.length}곳 | 담기 전에`,
    description: `${dot(leaf.week_start)} 주 AI 6곳이 추천한 ${leaf.short} ${xs.length}곳의 미국·캐나다 리콜 기록. ${red.slice(0, 3).map((x) => x.name).join(', ')}${red.length ? ' 등' : ''}. 출처: GenRank.com`,
    ogImage: `og/c-${leaf.path}.png`,
    body,
    jsonld: { '@context': 'https://schema.org', '@type': 'ItemList', name: `${leaf.short} AI 추천과 리콜 기록`, itemListElement: xs.slice(0, 20).map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: ctx.site + pathOf.entity(x.slug) })) },
  });
}

function recallItem(r) {
  const p = r.products?.[0];
  return html`<li class="recall${r.modelHit ? ' recall-model' : ''}" id="${r.id}" data-recall data-text="${[r.title, ...(r.products || []).map((x) => `${x.name} ${x.model || ''}`)].join(' ').toLowerCase()}">
<p class="recall-head"><time datetime="${r.date}">${dot(r.date)}</time> <span class="src-tag">${SOURCE[r.source]?.short || r.source}</span> ${r.tags.map((t) => html`<span class="haz">${t}</span>`)}${r.modelHit ? html`<span class="haz haz-model">이 모델 이름 있음</span>` : ''}</p>
<p class="recall-title" lang="en">${r.title}</p>
${p && p.name !== r.title ? html`<p class="recall-prod" lang="en">${p.name}${p.model ? ` · ${String(p.model).slice(0, 140)}` : ''}${p.units ? ` · ${p.units}` : ''}</p>` : ''}
${r.hazards?.[0] ? html`<p class="recall-haz" lang="en">${r.hazards[0]}</p>` : ''}
<p class="recall-links"><a href="${r.url}">공지 원문${ext}</a>${r.contact ? html` <span class="contact" lang="en">${String(r.contact).slice(0, 180)}${String(r.contact).length > 180 ? '…' : ''}</span>` : ''}</p>
</li>`;
}

export function entityPage(ctx, m, x) {
  const leaves = x.leaves.map((l) => ({ ...l, leaf: m.leafByKey[l.key] })).filter((l) => l.leaf);
  const recent = x.recalls.filter((r) => r.recent);
  const old = x.recalls.filter((r) => !r.recent);
  const body = html`
<p class="crumb"><a href="${ctx.base}">담기 전에</a> / ${leaves[0] ? html`<a href="${ctx.base}${pathOf.leaf(leaves[0].leaf.path)}">${leaves[0].leaf.short}</a>` : '브랜드'}</p>
<h1>${x.name}</h1>
${verdict(x, { long: true })}
<p class="meta">${leaves.map((l) => html`<a href="${gr.category(l.key)}">GenRank.com ${l.leaf.short} ${l.rank ? `${l.rank}위` : ''}${ext}</a> `)}· <a href="${gr.entity(x.slug)}">${x.name} 원래 페이지${ext}</a> · ${dot(m.week_start)} 주 측정</p>
<p class="todo">${x.status === 'model' ? '할 일: 사려는 제품이 아래 리콜 대상 모델인지 모델명으로 확인하고, 맞으면 공지 원문의 조치를 따르세요.' : x.status === 'brand' ? '할 일: 같은 브랜드 다른 제품의 기록입니다. 사려는 모델명을 아래에 넣어 대상인지 확인하세요.' : x.status === 'none' ? '할 일: 모델명을 넣어 미국 CPSC 최신 기록까지 확인한 뒤 담으세요. 국내 기록은 제품안전정보센터에서 봅니다.' : '할 일: 국내 리콜은 제품안전정보센터에서 모델명으로 확인하세요.'}</p>
<div class="act">
<button type="button" class="btn" data-add="${x.slug}" data-name="${x.name}" data-status="${x.status}" data-recalls="${x.recalls.map((r) => r.id).join(' ')}">내 목록에 담기</button>
<button type="button" class="btn btn-line" data-share data-title="${x.name}: 담기 전에 리콜 기록">보내기</button>
</div>
<section class="check" aria-labelledby="check-h">
<h2 id="check-h" class="h2">사려는 모델이 맞는지 확인</h2>
<p>상자나 상세페이지에 적힌 모델명을 넣으면 아래 기록과 미국 CPSC 최신 기록을 함께 찾아봅니다.</p>
<form class="model-form" data-model-check data-brand="${x.keys?.[0] || ''}" data-slug="${x.slug}">
<label for="model">모델명</label>
<div class="search-row"><input id="model" name="model" autocomplete="off" placeholder="예: Fox 5, Omni Breeze, MALM"><button class="btn" type="submit">찾기</button></div>
<div class="model-out" data-model-out aria-live="polite"></div>
</form>
</section>
<section aria-labelledby="said-h">
<h2 id="said-h" class="h2">AI가 이렇게 말했습니다</h2>
<p class="sub">이번 주 답 ${x.answerCount}개에서 불렀고, 그 가운데 리콜이나 회수를 말한 답은 <b class="${x.recallMentions ? '' : 'red'}">${x.recallMentions}개</b>입니다.</p>
<ol class="said-list">${x.answers.slice(0, 12).map((a) => html`<li><blockquote class="said"><p>${a.excerpt ? html`${a.excerpt.cutStart ? '…' : ''}${raw(esc(a.excerpt.text).replace(esc(a.excerpt.hit), `<mark>${esc(a.excerpt.hit)}</mark>`))}${a.excerpt.cutEnd ? '…' : ''}` : html`<mark>${x.name}</mark> · 이 답에서 ${a.position}번째로 부른 이름입니다.`}</p><cite>${a.model} · <a href="${ctx.base}${pathOf.question(a.question)}">“${a.questionText}”</a> <a class="small" href="${gr.question(a.question)}">GenRank.com${ext}</a></cite></blockquote>${a.mentionsRecall ? html`<p class="pen pen-green">이 답은 리콜을 언급함</p>` : ''}</li>`)}</ol>
</section>
<section aria-labelledby="rec-h">
<h2 id="rec-h" class="h2">공식 리콜 기록 ${x.recalls.length}건</h2>
${x.status === 'unsearchable' ? html`<p class="sub">이 이름은 GenRank.com에 한글로만 올라 있어 해외 기록과 맞출 수 없습니다. <a href="https://www.safetykorea.kr/recall/recallBoard">제품안전정보센터 국내 리콜${ext}</a>에서 확인하세요.</p>` : ''}
${x.status === 'review' ? html`<p class="sub">${x.openKeys.length ? '이름이 비슷한 리콜 기록이 있지만 같은 회사인지 아직 확인하지 않았습니다.' : 'GenRank.com에서 이 이름의 영문 표기를 아직 읽지 못했습니다.'} 안전하다는 뜻이 아닙니다. <a href="https://www.safetykorea.kr/recall/recallBoard">제품안전정보센터${ext}</a>와 모델 확인을 이용하세요.</p>` : ''}
${x.status === 'none' ? html`<p class="sub">찾은 이름: ${x.keys.join(', ')}. 미국 CPSC·캐나다 보건부·미국 FDA 기록에서 이 이름의 회사나 제품을 찾지 못했습니다. 국내 판매 제품은 <a href="https://www.safetykorea.kr/recall/recallBoard">제품안전정보센터${ext}</a>도 확인하세요.</p>` : ''}
${recent.length ? html`<ol class="recalls">${recent.map(recallItem)}</ol>` : ''}
${old.length ? html`<details class="older"><summary>10년보다 오래된 기록 ${old.length}건</summary><ol class="recalls">${old.map(recallItem)}</ol></details>` : ''}
${x.recalls.length ? html`<p class="sub">기록은 회사 이름(${x.keys.join(', ')})으로 찾았습니다. 같은 브랜드라도 국내 판매 모델과 다를 수 있으니 모델명을 확인하세요. 잘못 연결된 기록은 <a href="https://github.com/bagdoeon827-stack/before-cart/issues/new?title=${encodeURIComponent(`잘못 연결된 기록: ${x.name}`)}">알려 주세요${ext}</a>.</p>` : ''}
</section>`;
  const r0 = x.recalls[0];
  return layout(ctx, {
    path: pathOf.entity(x.slug),
    title: `${x.name} 리콜 기록 ${x.recalls.length}건 · AI 추천 답 ${x.answerCount}개 | 담기 전에`,
    description: x.recalls.length ? `${x.name}: 미국·캐나다 공식 리콜 ${x.recalls.length}건, 최근 ${dot(r0.date)} ${r0.tags.join('·')}. 이번 주 AI 답 ${x.answerCount}개에서 추천됐고 리콜을 말한 답은 ${x.recallMentions}개. 출처: GenRank.com` : `${x.name}: 이번 주 AI 답 ${x.answerCount}개에서 추천됨. 미국·캐나다 공식 리콜 기록에서 찾지 못했습니다. 출처: GenRank.com`,
    ogImage: `og/b-${ctx.ogName(x.slug)}.png`,
    body,
    bodyClass: 'entity',
  });
}

export function questionPage(ctx, m, q) {
  const body = html`
<p class="crumb"><a href="${ctx.base}">담기 전에</a> / 질문</p>
<p class="ask">AI에게 이렇게 물었을 때</p>
<h1 class="question">“${q.text}”</h1>
<p class="meta">GenRank.com ${dot(q.week_start || m.week_start)} 주 측정 · <a href="${gr.question(q.slug)}">질문 원래 페이지${ext}</a></p>
${q.responses.map((r) => html`<section class="answer"><h2 class="h3">${r.model}의 답</h2>${r.entityIds.length ? html`<ol class="answer-list">${r.entityIds.map((id) => m.entities[id]).map((x, i) => html`<li><span class="row-n">${i + 1}</span><div><a href="${ctx.base}${pathOf.entity(x.slug)}">${x.name}</a> <a class="small" href="${gr.entity(x.slug)}">GenRank.com${ext}</a>${verdict(x)}</div></li>`)}</ol>` : html`<p class="sub">이 답에는 브랜드가 없었습니다.</p>`}</section>`)}`;
  const named = new Set(q.responses.flatMap((r) => r.entityIds));
  const red = [...named].map((id) => m.entities[id]).filter((x) => x.recalls.length);
  return layout(ctx, {
    path: pathOf.question(q.slug),
    title: `“${q.text}” AI 6곳의 답과 리콜 기록 | 담기 전에`,
    description: `AI 6곳이 “${q.text}”에 답하며 부른 ${named.size}곳 중 ${red.length}곳에 미국·캐나다 공식 리콜 기록이 있습니다. 출처: GenRank.com`,
    ogImage: `og/q-${ctx.ogName(q.slug)}.png`,
    body,
  });
}

export function listPage(ctx) {
  const body = html`
<h1>내 목록</h1>
<p class="lede">담아 둔 제품의 리콜 기록을 일요일 측정마다 다시 맞춰 봅니다. 지난번에 본 뒤 새로 생긴 기록이 있으면 맨 위에 빨간 펜으로 표시합니다.</p>
<div data-list-empty class="empty" hidden><p>아직 담은 제품이 없습니다. <a href="${ctx.base}#fields">분야</a>에서 AI가 추천한 제품을 골라 담아 보세요.</p></div>
<ol class="rows" data-list></ol>
<div class="act" data-list-act hidden>
<button type="button" class="btn" data-share-list>배우자·가족에게 보내기</button>
<button type="button" class="btn btn-line" data-ics>다음 측정 뒤 다시 확인 알림 받기</button>
<button type="button" class="btn btn-line" data-print>결제 전 확인표 인쇄</button>
</div>
<p class="sub">목록은 이 기기의 브라우저에만 저장됩니다. 보내기를 누르면 목록이 담긴 주소가 만들어져, 받은 사람도 같은 목록을 열 수 있습니다.</p>`;
  return layout(ctx, { path: 'list/', title: '내 목록 | 담기 전에', description: '담아 둔 아기용품의 리콜 기록을 매주 다시 확인합니다.', body, bodyClass: 'list' });
}

export function methodPage(ctx, m) {
  const body = html`
<h1>확인 방법과 한계</h1>
<section class="prose">
<h2 class="h2">누가, 언제 여나요</h2>
<p>출산을 앞두고 AI에게 “신생아 유모차 뭐 사?”라고 물어 추천을 받은 부모가, 결제 버튼을 누르기 전날 밤 휴대폰으로 엽니다. 추천받은 제품이 다른 나라에서 리콜된 적이 있는지, 사려는 모델이 그 대상인지 확인하고 목록에 담습니다.</p>
<h2 class="h2">데이터를 어떻게 읽나요</h2>
<ol>
<li>GenRank.com API로 베이비 및 키즈 아래 14개 분야의 최신 측정 주(${dot(m.week_start)} 주) 순위, 질문, AI 6곳의 답을 읽습니다. 쓴 경로: <code>/runs</code>, <code>/models</code>, <code>/categories/{key}</code>, <code>/categories/{key}/rankings</code>, <code>/categories/{key}/questions</code>, <code>/questions/results</code>, <code>/entities/{id}</code>.</li>
<li>응답은 ETag와 함께 저장해 두고, <code>/runs</code>가 새 주를 completed로 알리면 그때 다시 읽습니다. API 키는 GitHub Actions 비밀값에만 있고 화면과 저장소에는 없습니다.</li>
<li>리콜 기록은 미국 CPSC(${n(ctx.counts.cpsc)}건), 캐나다 보건부(${n(ctx.counts.healthcanada)}건), 미국 FDA 식품 회수(${n(ctx.counts.fda)}건)를 매일 내려받습니다. 어린이 제품 기록만 씁니다.</li>
<li>브랜드는 GenRank.com의 영문 이름·별칭·웹사이트 주소로 찾습니다. 리콜한 회사, 수입사, 유통사 이름이 그 브랜드로 시작하거나, 제품 이름에 두 단어 이상의 브랜드 이름이 그대로 있을 때 후보로 잡고, 공지의 제목과 회사 이름이 그 브랜드가 맞는지 확인을 마친 이름만 연결합니다. 이름만 비슷한 회사는 뺐고, 확인을 마치지 않은 후보는 “확인 전”으로 둡니다.</li>
<li>한글 이름만 있는 제품은 GenRank.com에 함께 올라 있는 한글·영문 이름 짝(부가부 = Bugaboo)으로 브랜드를 찾습니다. 리콜 기록이 있는 브랜드는 그 한글 이름도 하나씩 확인한 것만 씁니다. ‘호환’ 제품은 그 브랜드로 보지 않습니다.</li>
<li>모델명(브랜드를 뺀 나머지 단어)이 리콜 제품 이름에 모두 있으면 “이 모델 이름이 들어간 리콜”로 따로 표시합니다.</li>
<li>답 안에 ‘리콜’이나 제품 ‘회수’라는 말이 있으면 리콜을 말한 답으로 셉니다. 브랜드 페이지에서는 그 말이 브랜드 이름 가까이에 있을 때만 셉니다. ‘끼임 방지’ 같은 일반 안전 문구는 세지 않고, 답 하나에 브랜드가 여럿 나와도 한 번만 셉니다.</li>
</ol>
<h2 class="h2">한계</h2>
<ul>
<li>해외 기록입니다. 국내 판매 모델은 <a href="https://www.safetykorea.kr/recall/recallBoard">제품안전정보센터</a>에서 함께 확인하세요.</li>
<li>영문 브랜드 이름을 찾지 못한 국내 브랜드는 해외 기록과 맞추지 못합니다. 그 경우 “맞추지 못함”으로 표시하고 안전하다고 말하지 않습니다.</li>
<li>같은 브랜드의 다른 제품 리콜도 보여 줍니다. 그 브랜드가 위험하다는 뜻이 아니라, 사려는 모델을 확인해 보라는 뜻입니다.</li>
<li>AI가 추천한 순위는 GenRank.com이 AI 답에서 센 것으로, 품질이나 판매 순위가 아닙니다.</li>
</ul>
<h2 class="h2">만든 사람과 도구</h2>
<p>박부건(부산). 코드, 테스트, 디자인, 문구는 AI 코딩 에이전트로 만들었습니다. 글꼴: Pretendard(SIL OFL), 나눔명조·나눔손글씨 펜(SIL OFL). 리콜 기록은 각 기관의 공개 데이터입니다.</p>
</section>`;
  return layout(ctx, { path: 'method/', title: '확인 방법과 한계 | 담기 전에', description: 'GenRank.com의 AI 답과 미국·캐나다 공식 리콜 기록을 어떻게 맞추는지, 무엇을 알 수 없는지 적었습니다.', body });
}

export function notFoundPage(ctx) {
  return layout(ctx, { path: '404.html', title: '찾는 페이지가 없습니다 | 담기 전에', description: '주소가 바뀌었거나 이번 주 측정에서 빠진 제품입니다.', body: html`<h1>찾는 페이지가 없습니다</h1><p class="lede">이번 주 AI 답에서 빠진 제품이거나 주소가 바뀌었습니다. 이름으로 다시 찾아보세요.</p>${searchBox(ctx)}` });
}
