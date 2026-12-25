import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel } from '../lib/model.mjs';
import { homePage, leafPage, entityPage, questionPage, verdict } from '../lib/render.mjs';
import { html, raw } from '../lib/html.mjs';
import { wrap } from '../lib/og.mjs';

const snapshot = {
  week_start: '2026-12-20', models: [{ model_id: 'm/a', name: 'AI A' }],
  leaves: [{ key: 'products-baby-strollers', name_ko: '유모차 및 카시트', week_start: '2026-12-20', rankings: [{ id: 'e1', slug: '에이크미-글라이드', name: 'Acme <Glide>', rank: 1, previous_rank: null }], questions: [{ slug: 'q-1', text: '유모차 추천' }] }],
  questions: { 'q-1': { slug: 'q-1', text: '유모차 추천', week_start: '2026-12-20', responses: [{ model_id: 'm/a', status: 'ok', response_text: 'Acme <Glide>는 가볍습니다.', entities: [{ id: 'e1', slug: '에이크미-글라이드', name: 'Acme <Glide>', rank: 1 }], citations: [] }] } },
  entities: { e1: { id: 'e1', slug: '에이크미-글라이드', name: 'Acme <Glide>', aliases: ['Acme Glide'], website: 'acme.com' } },
};
const recalls = [{ id: 'cpsc-9', source: 'cpsc', date: '2025-01-02', title: 'Acme Recalls Glide Strollers', url: 'https://www.cpsc.gov/x', firms: { manufacturers: ['Acme Inc'] }, products: [{ name: 'Glide stroller' }], hazards: ['fall hazard to children'] }];
const m = buildModel({ snapshot, recalls, approved: new Set(['acme', 'bugaboo']), today: new Date('2026-12-21') });
const ctx = { site: 'https://example.org/bc/', base: '/bc/', week: m.week_start, version: 'v1', ogName: () => 'x', counts: { cpsc: 1, healthcanada: 0, fda: 0 }, recallsFetched: '2026-12-21T00:00:00Z', recallSources: 'CPSC', hero: null };

test('every page names GenRank.com as the source and links back to it', () => {
  for (const page of [homePage(ctx, m), leafPage(ctx, m, m.leaves[0]), entityPage(ctx, m, m.entities.e1), questionPage(ctx, m, m.questions['q-1'])]) {
    assert.match(page, /출처: GenRank\.com/);
    assert.match(page, /https:\/\/www\.genrank\.com\/ko-kr\//);
    assert.match(page, /2026\.12\.20 주/);
    assert.match(page, /<meta name="description" content="[^"]+">/);
    assert.match(page, /<meta property="og:image" content="https:\/\/example\.org\/bc\/og\/[^"]+\.png">/);
    assert.doesNotMatch(page, /grk_|GENRANK_API_KEY|Authorization/);
  }
});

test('names from the API are escaped', () => {
  const page = entityPage(ctx, m, m.entities.e1);
  assert.match(page, /Acme &lt;Glide&gt;/);
  assert.doesNotMatch(page, /Acme <Glide>/);
});

test('the brand page links the GenRank.com entity page and the official notice', () => {
  const page = entityPage(ctx, m, m.entities.e1);
  assert.match(page, /ko-kr\/e\/%EC%97%90%EC%9D%B4%ED%81%AC%EB%AF%B8-%EA%B8%80%EB%9D%BC%EC%9D%B4%EB%93%9C/);
  assert.match(page, /href="https:\/\/www\.cpsc\.gov\/x"/);
});

test('verdicts never call an unmatched name safe', () => {
  assert.match(String(verdict({ status: 'unsearchable', recalls: [] })), /맞추지 못함/);
  assert.match(String(verdict({ status: 'none', recalls: [] })), /찾지 못함/);
});

test('html tag escapes values but keeps raw()', () => {
  assert.equal(String(html`<p>${'<b>'}${raw('<i>x</i>')}</p>`), '<p>&lt;b&gt;<i>x</i></p>');
});

test('share picture titles wrap by width', () => {
  assert.deepEqual(wrap('부가부 폭스5 리뉴', 14.5), ['부가부 폭스5 리뉴']);
  assert.equal(wrap('아주 긴 제목이 여러 줄로 나뉘어야 하는 경우를 시험합니다 정말로 아주 길게', 8, 3).length, 3);
});
