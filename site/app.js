// 담기 전에: search, my list, model check and sharing. No account, no server: the list lives in this browser.
(() => {
  const base = document.body.dataset.base || '/';
  const week = document.body.dataset.week || '';
  const KEY = 'before-cart:list';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3\u3131-\u318e]+/g, ' ').trim();
  const STATUS = { model: ['이 모델 리콜 있음', 'r-red'], brand: ['같은 브랜드 리콜 있음', 'r-red'], none: ['리콜 기록 못 찾음', 'r-green'], unsearchable: ['해외 기록과 못 맞춤', 'r-grey'], review: ['아직 확인 전', 'r-grey'] };

  const store = {
    read() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } },
    write(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} badge(); },
  };
  // the day in this device's own time zone, not UTC
  const day = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
  let indexPromise;
  const loadIndex = () => (indexPromise ||= fetch(`${base}data/index.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }));

  function toast(text) {
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.append(t);
    setTimeout(() => t.remove(), 2600);
  }
  function badge() {
    const n = store.read().length;
    $$('[data-count]').forEach((el) => { el.hidden = !n; el.textContent = n; });
  }

  // ---------------------------------------------------------------------------
  // Screen states. Every step on this site that waits on data shows one of these
  // four on screen, so the page is never blank and never silently wrong:
  //   state.waiting(el, what) — the request started
  //   state.slow(el, what)    — it is taking long; says the source is slow, not the page
  //   state.empty(el, msg)    — it worked and found nothing
  //   state.fail(el, msg, fn) — it failed; shows why and offers a retry button
  // Used by the search box (home), the model check (brand page) and my list (list page).
  // `tag` is 'li' when the target is a <ul>, 'p' otherwise.
  // ---------------------------------------------------------------------------
  const state = {
    waiting(el, what, tag = 'p') { el.innerHTML = `<${tag} class="st st-wait" role="status">${esc(what)}을(를) 찾는 중…</${tag}>`; },
    slow(el, what) { const p = $('.st-wait', el); if (p) p.textContent = `${what}이(가) 늦게 답하고 있습니다. 조금만 기다려 주세요…`; },
    empty(el, msg, tag = 'p') { el.innerHTML = `<${tag} class="st st-empty" role="status">${esc(msg)}</${tag}>`; },
    fail(el, msg, retry, tag = 'p') {
      el.innerHTML = `<${tag} class="st st-fail" role="alert">${esc(msg)}</${tag}>`;
      if (!retry) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-s btn-line st-retry'; b.textContent = '다시 시도';
      b.addEventListener('click', retry, { once: true });
      $('.st-fail', el).append(' ', b);
    },
  };

  // add to my list
  function syncButtons() {
    const have = new Set(store.read().map((x) => x.s));
    $$('[data-add]').forEach((b) => { const on = have.has(b.dataset.add); b.setAttribute('aria-pressed', on); b.textContent = on ? '담음' : b.dataset.label || (b.dataset.label = b.textContent); });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const list = store.read();
    const i = list.findIndex((x) => x.s === b.dataset.add);
    if (i >= 0) { list.splice(i, 1); store.write(list); toast('목록에서 뺐습니다'); }
    else {
      list.unshift({ s: b.dataset.add, n: b.dataset.name, st: b.dataset.status, r: (b.dataset.recalls || '').split(' ').filter(Boolean), at: new Date().toISOString(), wk: week, model: b.dataset.model || '' });
      store.write(list); toast('내 목록에 담았습니다. 다음 측정 뒤 다시 맞춰 봅니다.');
    }
    syncButtons(); renderMine();
  });

  // search
  const search = $('[data-search]');
  if (search) {
    const out = $('[data-results]');
    let timer;
    const runSearch = async () => {
      const q = norm(search.value);
      if (q.length < 1) { out.innerHTML = ''; return; }
      // waiting: the index is a separate file, so the first search can take a moment
      const slow = setTimeout(() => state.waiting(out, '브랜드 목록', 'li'), 250);
      let idx;
      try { idx = await loadIndex(); } catch {
        clearTimeout(slow);
        indexPromise = null; // let the retry fetch again
        return state.fail(out, '브랜드 목록을 불러오지 못했습니다. 연결을 확인해 주세요.', runSearch, 'li');
      }
      clearTimeout(slow);
      const words = q.split(' ');
      const hits = idx.entities.filter((x) => { const hay = norm([x.n, ...x.a, x.k].join(' ')); return words.every((w) => hay.includes(w)); }).slice(0, 8);
      if (!hits.length) return state.empty(out, '이번 주 AI 답에 나온 이름 중에는 없습니다. 다른 표기(영문, 띄어쓰기)로 찾아보세요.', 'li');
      out.innerHTML = hits.map((x) => { const [label, cls] = STATUS[x.st]; return `<li><a href="${base}b/${encodeURIComponent(x.s)}/"><span>${esc(x.n)}<span class="r-sub">${esc(x.l)}${x.r.length ? ` · 리콜 ${x.r.length}건` : ''}</span></span><span class="r-st ${cls}">${label}</span></a></li>`; }).join('');
    };
    search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(runSearch, 120); });
  }

  // my list on the home page
  function renderMine() {
    const box = $('[data-mine]');
    if (!box) return;
    const list = store.read();
    box.hidden = !list.length;
    $('[data-mine-list]', box).innerHTML = list.slice(0, 5).map((x) => `<li><a href="${base}b/${encodeURIComponent(x.s)}/">${esc(x.n)}</a></li>`).join('');
  }

  // list page
  async function renderList() {
    const ol = $('[data-list]');
    if (!ol) return;
    importShared();
    const list = store.read();
    $('[data-list-empty]').hidden = !!list.length;
    $('[data-list-act]').hidden = !list.length;
    if (!list.length) { ol.innerHTML = ''; return; }
    let idx = { entities: [] };
    $$('.st-note').forEach((el) => el.remove());
    try { idx = await loadIndex(); } catch {
      // the list still works offline from this browser, so say what is missing and offer a retry
      const note = document.createElement('p');
      note.className = 'st st-fail st-note'; note.setAttribute('role', 'alert');
      note.textContent = '이번 주 기록을 불러오지 못해 저장해 둔 내용만 보여 줍니다. 새 리콜은 확인하지 못했습니다.';
      const again = document.createElement('button');
      again.type = 'button'; again.className = 'btn btn-s btn-line st-retry'; again.textContent = '다시 시도';
      again.addEventListener('click', () => { indexPromise = null; renderList(); }, { once: true });
      note.append(' ', again);
      ol.before(note);
    }
    const now = Object.fromEntries(idx.entities.map((x) => [x.s, x]));
    let changed = false;
    const rows = list.map((item) => {
      const cur = now[item.s];
      // an item that came in a shared link has no baseline yet: what is on record now is its baseline
      if (!Array.isArray(item.r) && cur) { item.r = cur.r; item.st = cur.st; changed = true; }
      const fresh = cur ? cur.r.filter((id) => !(item.r || []).includes(id)) : [];
      return { item, cur, fresh };
    }).sort((a, b) => b.fresh.length - a.fresh.length);
    if (changed) store.write(list);
    ol.innerHTML = rows.map(({ item, cur, fresh }, i) => {
      const st = cur?.st || item.st;
      const [label, cls] = STATUS[st] || ['', ''];
      const count = cur ? cur.r.length : (item.r || []).length;
      return `<li class="row${fresh.length ? ' row-new' : ''}">
<span class="row-n">${i + 1}</span>
<div class="row-main"><h3 class="row-name"><a href="${base}b/${encodeURIComponent(item.s)}/">${esc(item.n)}</a></h3>
<p class="row-meta">${item.model ? `모델 ${esc(item.model)} · ` : ''}${esc(day(item.at))}에 담음${cur ? '' : ' · 이번 주 AI 답에는 없음'}</p>
${fresh.length ? `<p class="pen pen-red">지난번 본 뒤 새 리콜 ${fresh.length}건</p>` : `<p class="pen ${cls === 'r-red' ? 'pen-red' : cls === 'r-green' ? 'pen-green' : 'pen-grey'}">${label}${count ? ` · ${count}건` : ''}</p>`}</div>
<div class="row-act">${fresh.length ? `<button class="btn btn-s" data-seen="${esc(item.s)}">확인함</button>` : `<button class="btn btn-s btn-line" data-remove="${esc(item.s)}">빼기</button>`}</div></li>`;
    }).join('');
  }
  document.addEventListener('click', (e) => {
    const seen = e.target.closest('[data-seen]');
    const rm = e.target.closest('[data-remove]');
    if (!seen && !rm) return;
    const list = store.read();
    if (rm) store.write(list.filter((x) => x.s !== rm.dataset.remove));
    if (seen) loadIndex().then((idx) => { const cur = idx.entities.find((x) => x.s === seen.dataset.seen); store.write(list.map((x) => (x.s === seen.dataset.seen && cur ? { ...x, r: cur.r, st: cur.st, wk: idx.week } : x))); renderList(); });
    else renderList();
  });

  // share a list as a link: #l= base64url of [[slug, name, model]]
  const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  function importShared() {
    const m = location.hash.match(/^#l=([\w-]+)/);
    if (!m) return;
    try {
      const got = JSON.parse(unb64(m[1]));
      const list = store.read();
      let added = 0;
      for (const [s, n, model] of got) if (!list.some((x) => x.s === s)) { list.push({ s, n, st: '', r: null, at: new Date().toISOString(), wk: '', model: model || '' }); added++; }
      store.write(list);
      history.replaceState(null, '', location.pathname);
      toast(added ? `받은 목록에서 ${added}개를 담았습니다` : '받은 목록은 이미 모두 담겨 있습니다');
    } catch { toast('목록 주소가 잘렸습니다. 보낸 사람에게 다시 받아 주세요'); }
  }
  async function share(title, url) {
    if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('주소를 복사했습니다. 메신저에 붙여 넣으세요'); } catch { prompt('이 주소를 복사하세요', url); }
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-share-list]')) {
      const list = store.read().map((x) => [x.s, x.n, x.model || '']);
      share('담기 전에: 아기용품 리콜 확인 목록', `${location.origin}${base}list/#l=${b64(JSON.stringify(list))}`);
    }
    const s = e.target.closest('[data-share]');
    if (s) share(s.dataset.title || document.title, location.href.split('#')[0]);
    if (e.target.closest('[data-print]')) window.print();
    if (e.target.closest('[data-ics]')) downloadIcs();
  });

  // a calendar reminder for the Monday after the next Sunday measurement, 20:00 KST
  function downloadIcs() {
    const now = new Date();
    const kst = new Date(now.getTime() + 9 * 3600e3);
    const days = ((8 - kst.getUTCDay()) % 7) || 7;
    const d = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + days, 11, 0, 0));
    const f = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const url = `${location.origin}${base}list/`;
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//before-cart//ko', 'BEGIN:VEVENT', `UID:${f(now)}@before-cart`, `DTSTAMP:${f(now)}`, `DTSTART:${f(d)}`, `DTEND:${f(new Date(d.getTime() + 15 * 60e3))}`,
      'SUMMARY:담기 전에: 아기용품 리콜 다시 확인', `DESCRIPTION:일요일 측정이 반영됐습니다. 담아 둔 제품에 새 리콜이 있는지 확인하세요. ${url}`, `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:아기용품 리콜 다시 확인', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = 'before-cart-recheck.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('다음 월요일 저녁 8시 알림을 캘린더에 넣을 수 있습니다');
  }

  // model check on a brand page: stored records first, then CPSC live
  const form = $('[data-model-check]');
  if (form) {
    const out = $('[data-model-out]', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const model = form.model.value.trim();
      const words = norm(model).split(' ').filter((w) => w.length >= 2);
      const items = $$('[data-recall]');
      items.forEach((li) => li.removeAttribute('data-dim'));
      if (!words.length) { out.innerHTML = '<p class="sub">모델명을 두 글자 이상 넣어 주세요.</p>'; return; }
      const local = items.filter((li) => words.every((w) => norm(li.dataset.text).includes(w)));
      items.forEach((li) => { if (!local.includes(li)) li.setAttribute('data-dim', ''); });
      $$('details.older').forEach((d) => { if (local.some((li) => d.contains(li))) d.open = true; });
      out.innerHTML = `${local.length ? `<p class="pen pen-red">저장된 기록 중 “${esc(model)}”이 들어간 리콜 ${local.length}건</p>` : `<p class="pen pen-green">저장된 기록에는 “${esc(model)}”이 없습니다</p>`}<p class="st st-wait sub" role="status" data-live>미국 CPSC 최신 기록을 찾는 중…</p>`;
      if (local[0]) local[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      const live = $('[data-live]', out);
      const brand = form.dataset.brand;
      if (!brand) { live.textContent = '영문 브랜드 이름이 없어 CPSC 실시간 검색은 하지 않았습니다.'; return addAction(out, model, local.length); }
      const ctrl = new AbortController();
      // slow: say the source is slow, not the page. stop: give up at 12s rather than hang.
      const slow = setTimeout(() => state.slow(out, '미국 CPSC'), 4000);
      const stop = setTimeout(() => ctrl.abort(), 12000);
      try {
        const res = await fetch(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&ProductName=${encodeURIComponent(model)}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error(res.status);
        const rows = (await res.json()).filter((r) => norm([r.Title, ...(r.Manufacturers || []).map((x) => x.Name), ...(r.Importers || []).map((x) => x.Name)].join(' ')).includes(brand));
        const fresh = rows.filter((r) => !items.some((li) => li.id === `cpsc-${r.RecallNumber}`));
        live.innerHTML = rows.length ? `CPSC 실시간: “${esc(model)}” 리콜 ${rows.length}건${fresh.length ? `, 저장본에 없던 기록 ${fresh.length}건` : ' (모두 위 목록에 있음)'}.${fresh.length ? `<ul>${fresh.map((r) => `<li><a href="${esc(r.URL)}">${esc(r.RecallDate?.slice(0, 10))} ${esc(r.Title)}</a></li>`).join('')}</ul>` : ''}` : `CPSC 실시간: “${esc(model)}” 이름이 들어간 ${esc(brand)} 리콜을 찾지 못했습니다.`;
        addAction(out, model, local.length + fresh.length);
      } catch (err) {
        live.textContent = err.name === 'AbortError' ? 'CPSC가 12초 안에 답하지 않아 저장된 기록으로만 확인했습니다.' : 'CPSC에 연결하지 못해 저장된 기록으로만 확인했습니다.';
        addAction(out, model, local.length);
      } finally { clearTimeout(slow); clearTimeout(stop); }
    });
  }
  function addAction(out, model, found) {
    const b = $('[data-add]');
    if (!b) return;
    const p = document.createElement('p');
    p.className = 'act';
    p.innerHTML = found ? `<button type="button" class="btn">“${esc(model)}”을 리콜 대상 메모와 함께 담기</button>` : `<button type="button" class="btn">“${esc(model)}” 확인함, 목록에 담기</button>`;
    p.firstElementChild.addEventListener('click', () => {
      const list = store.read().filter((x) => x.s !== b.dataset.add);
      list.unshift({ s: b.dataset.add, n: b.dataset.name, st: b.dataset.status, r: (b.dataset.recalls || '').split(' ').filter(Boolean), at: new Date().toISOString(), wk: week, model: `${model}${found ? ' (리콜 기록 있음)' : ''}` });
      store.write(list); syncButtons(); toast('모델명과 함께 담았습니다');
    }, { once: true });
    out.append(p);
  }

  badge(); syncButtons(); renderMine(); renderList();
  addEventListener('hashchange', renderList);
})();
