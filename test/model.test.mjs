import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, excerpt } from '../lib/model.mjs';
import { hazardTags } from '../lib/hazards.mjs';

// A made-up two-answer week in the shape of the GenRank.com API, for tests only.
const snapshot = {
  week_start: '2026-12-20',
  models: [{ model_id: 'm/a', name: 'AI A' }, { model_id: 'm/b', name: 'AI B' }],
  leaves: [{ key: 'products-baby-strollers', name_ko: '유모차 및 카시트', rankings: [{ id: 'e1', slug: 'acme-stroller', name: 'Acme Glide', rank: 1, previous_rank: 2 }], questions: [{ slug: 'q1', text: '신생아 유모차 추천해 줘' }] }],
  questions: {
    q1: { slug: 'q1', text: '신생아 유모차 추천해 줘', week_start: '2026-12-20', responses: [
      { model_id: 'm/a', status: 'ok', response_text: '1. **Acme Glide**: 가볍고 접기 쉽습니다. 2. 다른 제품도 있습니다.', entities: [{ id: 'e1', slug: 'acme-stroller', name: 'Acme Glide', rank: 1 }], citations: [] },
      { model_id: 'm/b', status: 'ok', response_text: 'Acme Glide는 2024년 리콜 이력이 있어 확인이 필요합니다.', entities: [{ id: 'e1', slug: 'acme-stroller', name: 'Acme Glide', rank: 1 }], citations: [] },
    ] },
  },
  entities: { e1: { id: 'e1', slug: 'acme-stroller', name: 'Acme Glide', aliases: [], website: 'acme-baby.com' } },
};
const recalls = [
  { id: 'cpsc-1', source: 'cpsc', date: '2024-03-01', title: 'Acme Recalls Glide Strollers Due to Fall Hazard', firms: { manufacturers: ['Acme Baby Inc.'] }, products: [{ name: 'Acme Glide stroller' }], hazards: ['The stroller can collapse, posing a fall hazard to children.'] },
  { id: 'cpsc-2', source: 'cpsc', date: '2001-01-01', title: 'Acme Recalls Cribs', firms: { manufacturers: ['Acme'] }, products: [{ name: 'Acme crib' }], hazards: ['entrapment'] },
];

test('connects the week, the answers and the recalls', () => {
  const m = buildModel({ snapshot, recalls, approved: new Set(['acme']), today: new Date('2026-12-21') });
  const e = m.entities.e1;
  assert.equal(e.answerCount, 2);
  assert.deepEqual(e.surfaces.sort(), ['m/a', 'm/b']);
  assert.equal(e.status, 'model');
  assert.deepEqual(e.recalls.map((r) => [r.id, r.recent]), [['cpsc-1', true], ['cpsc-2', false]]);
  assert.equal(e.recallMentions, 1);
  assert.equal(m.stats.brandsWithRecalls, 1);
  assert.equal(m.stats.answersMentioningRecall, 1);
  assert.equal(m.leaves[0].entityIds[0], 'e1');
  assert.deepEqual(m.questions.q1.leaves, ['products-baby-strollers']);
});

test('an answer counts once, and a general safety tip is not a recall', () => {
  const s = structuredClone(snapshot);
  s.entities.e2 = { id: 'e2', slug: 'acme-crib', name: 'Acme Crib', aliases: [], website: null };
  s.questions.q1.responses[0].entities.push({ id: 'e2', slug: 'acme-crib', name: 'Acme Crib', rank: 2 });
  s.questions.q1.responses[0].response_text = 'Acme Glide는 손가락 끼임 방지 기능이 있고, Acme Crib은 질식 위험을 줄입니다. 유축기는 회수량이 안정적입니다.';
  const { stats, entities } = buildModel({ snapshot: s, recalls, approved: new Set(['acme']), today: new Date('2026-12-21') });
  assert.equal(entities.e1.answerCount + entities.e2.answerCount, 3);
  assert.equal(stats.answersNamingRecalled, 2);
  assert.equal(stats.answersMentioningRecall, 1);
  assert.deepEqual(stats.byModel.map((x) => [x.id, x.total, x.named, x.said]), [['m/a', 1, 1, 0], ['m/b', 1, 1, 1]]);
});

test('a name with no Latin spelling is marked unsearchable, not safe', () => {
  const s = structuredClone(snapshot);
  s.entities.e1 = { id: 'e1', slug: 'x', name: '가나다', aliases: [], website: null };
  s.questions.q1.responses.forEach((r) => { r.entities[0].name = '가나다'; });
  assert.equal(buildModel({ snapshot: s, recalls }).entities.e1.status, 'unsearchable');
});

test('excerpt returns the sentence that names the brand', () => {
  const x = excerpt('첫 문장입니다. 1. **Acme Glide**: 가볍고 접기 쉽습니다. 다음 문장.', ['Acme Glide']);
  assert.equal(x.hit, 'Acme Glide');
  assert.equal(x.text, 'Acme Glide: 가볍고 접기 쉽습니다.');
});

test('hazard labels read the official text', () => {
  assert.deepEqual(hazardTags({ title: 'X Recalls Dressers Due to Tip-Over Hazard', hazards: ['tip over and entrapment hazards to children'] }), ['끼임·조임', '넘어짐']);
  assert.deepEqual(hazardTags({ title: 'X recalls bottles', hazards: ['Cronobacter contamination'] }), ['세균·곰팡이']);
});

test('molded plastic is not mould', () => {
  assert.ok(!hazardTags({ title: 'X Recalls High Chairs', hazards: ['The molded plastic seat can break, posing a fall hazard'] }).includes('세균·곰팡이'));
});

test('a shared word never puts another company\'s recall on a brand', () => {
  const R = (id, title, firm) => ({ id, source: 'cpsc', date: '2024-01-01', title, firms: { manufacturers: [firm] }, products: [{ name: 'baby toy' }], hazards: ['choking'] });
  const recs = [R('1', 'Ryan and Rose Recalls Baby Utensils', 'Ryan and Rose'), R('2', 'Magnetic Baby Toys Recalled', 'Magnetic Toys Ltd'), R('3', 'Silver Baby Rattles Recalled', 'Silver Star'), R('4', 'Bugaboo Recalls Baby Strollers', 'Bugaboo')];
  const status = (name, aliases = []) => { const s = structuredClone(snapshot); s.entities.e1 = { ...s.entities.e1, name, aliases, website: null }; return buildModel({ snapshot: s, recalls: recs }).entities.e1; };
  for (const [n, a] of [['리안', ['Ryan']], ['마그네타일', ['Magnetic Tiles']], ['실버크로스', ['Silver Cross']]]) assert.equal(status(n, a).recalls.length, 0, n);
  assert.deepEqual(status('부가부', ['Bugaboo']).recalls.map((r) => r.id), ['4']);
});

test('an unchecked name that hits a record is held back, not called clean', () => {
  const e = buildModel({ snapshot, recalls, approved: new Set(), rejected: new Set() }).entities.e1;
  assert.equal(e.status, 'review');
  assert.equal(e.recalls.length, 0);
});

test('a brand whose details were not read yet is not called Korean-only', () => {
  const s = structuredClone(snapshot);
  s.entities = {};
  s.leaves[0].rankings[0].name = '가나다';
  s.questions.q1.responses.forEach((r) => { r.entities[0].name = '가나다'; });
  assert.equal(buildModel({ snapshot: s, recalls }).entities.e1.status, 'review');
});

test('a product listed in Korean only finds its brand through the Korean and Latin name pair', () => {
  const R = (id, title, firm) => ({ id, source: 'cpsc', date: '2024-01-01', title, firms: { manufacturers: [firm] }, products: [{ name: 'baby stroller' }], hazards: ['fall'] });
  const recs = [R('1', 'Bugaboo Recalls Baby Strollers', 'Bugaboo'), R('2', 'LEGO Recalls Toy Trucks for Children', 'LEGO Systems'), R('3', 'DaVinci Recalls Baby Cribs', 'DaVinci')];
  const named = (id, name, aliases = null) => ({ id, slug: id, name, rank: 1, ...(aliases ? { aliases } : {}) });
  const s = structuredClone(snapshot);
  const list = [named('b', '부가부', ['Bugaboo']), named('l', '레고', ['LEGO']), named('d', 'DaVinci', ['다빈치']),
    named('p1', '부가부 폭스5 리뉴'), named('p2', '레고 호환 블록'), named('p3', '다빈치 코드'), named('p4', '가나다 유모차')];
  s.entities = Object.fromEntries(list.filter((x) => x.aliases).map((x) => [x.id, { ...x, website: null }]));
  s.leaves[0].rankings = list.map(({ aliases, ...x }) => x);
  s.questions = {};
  const m = buildModel({ snapshot: s, recalls: recs, approved: new Set(['bugaboo', 'lego', 'davinci']), koChecked: new Set(['부가부', '레고']) });
  assert.deepEqual(m.entities.p1.recalls.map((r) => r.id), ['1']);
  assert.equal(m.entities.p1.status, 'brand');
  assert.equal(m.entities.p2.recalls.length, 0, 'a compatible product is not the brand');
  assert.equal(m.entities.p3.recalls.length, 0, 'an unchecked Korean word carries no checked brand');
  assert.equal(m.entities.p4.status, 'review');
});

test('excerpt keeps the words of a Markdown link and drops its address and bullets', () => {
  const x = excerpt('추천합니다. * [Acme Glide 블랙](https://shop.example.com/p?id=1&tr=ai) 가볍습니다. 다음.', ['Acme Glide']);
  assert.equal(x.text, 'Acme Glide 블랙 가볍습니다.');
  assert.equal(excerpt('자세히: https://example.com/a Acme Glide 추천.', ['Acme Glide']).text, '자세히: Acme Glide 추천.');
});

test('excerpt reads a link whose words carry their own brackets', () => {
  assert.equal(excerpt('Acme Glide - [[전문 대여] Acme Glide 렌탈 30일](https://shop.example.com/x) 써 볼 수 있어요.', ['Acme Glide']).text, 'Acme Glide - [전문 대여] Acme Glide 렌탈 30일 써 볼 수 있어요.');
});

test('excerpt keeps list items apart and lets a bare heading borrow the next line', () => {
  assert.equal(excerpt('* [절충형] Acme Glide 또는 Other One 솔로\n* Acme Glide: 가볍습니다.', ['Acme Glide']).text, '[절충형] Acme Glide 또는 Other One 솔로');
  assert.equal(excerpt('### Acme Glide\n- 특징: 가볍고 접기 쉽습니다.\n- 가격: 비쌉니다', ['Acme Glide']).text, 'Acme Glide 특징: 가볍고 접기 쉽습니다.');
  assert.equal(excerpt("젖병은 Dr. Brown's 옵션스가 무난합니다. 다음.", ["Dr. Brown's"]).text, "젖병은 Dr. Brown's 옵션스가 무난합니다.");
});

test('excerpt reads a Markdown table row as plain words', () => {
  assert.equal(excerpt('| 제품 | 특징 |\n|---|---|\n| Acme Glide 선크림 | 무기자차, 물로 지워짐 |\n| Other | 기타 |', ['Acme Glide']).text, 'Acme Glide 선크림 · 무기자차, 물로 지워짐');
});
