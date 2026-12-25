import { test } from 'node:test';
import assert from 'node:assert/strict';
import { norm, cleanFirm, brandKeys, modelWords, matchRecall, isChildRelated, indexRecalls, recallsFor } from '../lib/match.mjs';

const rec = (o) => ({ id: o.id || 'x', title: '', description: '', products: [], firms: { manufacturers: [], importers: [], distributors: [] }, hazards: [], date: '2020-01-01', ...o });

test('normalises accents, apostrophes and punctuation', () => {
  assert.equal(norm('BabyBjörn AB'), 'babybjorn ab');
  assert.equal(norm("Dr. Brown's"), 'dr browns');
  assert.equal(norm('Fisher-Price'), 'fisher price');
});

test('cleans firm names down to the brand', () => {
  assert.equal(cleanFirm('Peony Design Co., of Howell, MI'), 'peony design');
  assert.equal(cleanFirm('Bugaboo International B.V.'), 'bugaboo');
  assert.equal(cleanFirm('IKEA North America Services LLC'), 'ikea services');
});

test('brand keys come from Latin names, aliases and the website, never from generic words', () => {
  const keys = brandKeys({ name: '부가부 폭스5 리뉴', aliases: ['Bugaboo Fox 5 Renew'], website: 'https://www.bugaboo.com/kr-ko' });
  assert.ok(keys.includes('bugaboo'));
  assert.ok(keys.includes('bugaboo fox'));
  assert.ok(!keys.includes('fox'));
  assert.deepEqual(brandKeys({ name: 'Infant Optics DXR-8 Pro' }).filter((k) => !k.includes(' ')), []);
  assert.ok(brandKeys({ name: 'Infant Optics DXR-8 Pro' }).includes('infant optics'));
  assert.deepEqual(brandKeys({ name: '포그내', aliases: [] }), []);
  assert.ok(brandKeys({ name: 'x', website: 'cybex-online.com' }).includes('cybex'));
});

test('model words are what remains after the brand', () => {
  const e = { name: 'Bugaboo Fox 5 Renew' };
  assert.deepEqual(modelWords(e).sort(), ['fox', 'renew']);
  assert.deepEqual(modelWords({ name: 'Ergobaby Omni Breeze' }).sort(), ['breeze', 'omni']);
});

test('a recall matches on the firm, not on a word inside a product description', () => {
  const ikea = { name: '이케아', aliases: ['IKEA'], website: 'ikea.com' };
  const malm = rec({ title: 'IKEA Recalls MALM Chests and Dressers Due to Tip-Over Hazard', firms: { manufacturers: ['IKEA of Sweden'], importers: [], distributors: [] }, description: 'serious tip-over hazard to children' });
  assert.deepEqual(matchRecall(ikea, malm), { level: 'firm', key: 'ikea' });
  const joie = { name: '조이', aliases: ['Joie'], website: 'joiebaby.com' };
  const joy = rec({ title: 'Joy Toys Recalls Rattles', firms: { manufacturers: ['Joy Toys Ltd'], importers: [], distributors: [] } });
  assert.equal(matchRecall(joie, joy), null);
});

test('distinctive multi-word brands also match inside product names', () => {
  const drb = { name: '닥터브라운', aliases: ["Dr. Brown's"] };
  const r = rec({ title: "Handi-Craft Recalls Dr. Brown's Baby Bottle Warmers", firms: { manufacturers: ['Handi-Craft Company'], importers: [], distributors: [] } });
  assert.equal(matchRecall(drb, r)?.level, 'product');
});

test('only records about children are kept', () => {
  assert.equal(isChildRelated(rec({ title: 'Philips Respironics Recalls CPAP Machines' })), false);
  assert.equal(isChildRelated(rec({ title: 'Philips Recalls Avent Baby Bottles' })), true);
});

test('recallsFor returns newest first and flags model matches', () => {
  const recs = [
    rec({ id: 'a', date: '2019-05-01', title: 'Bugaboo Recalls Bee Strollers', firms: { manufacturers: ['Bugaboo International BV'], importers: [], distributors: [] }, products: [{ name: 'Bugaboo Bee stroller' }] }),
    rec({ id: 'b', date: '2023-02-01', title: 'Bugaboo Recalls Fox Renew Stroller Wheels', firms: { manufacturers: ['Bugaboo'], importers: [], distributors: [] }, products: [{ name: 'Fox 5 Renew stroller' }] }),
    rec({ id: 'c', date: '2024-01-01', title: 'Acme Recalls Toasters', firms: { manufacturers: ['Acme'], importers: [], distributors: [] } }),
  ];
  const out = recallsFor({ name: 'Bugaboo Fox 5 Renew' }, indexRecalls(recs));
  assert.deepEqual(out.map((r) => r.id), ['b', 'a']);
  assert.equal(out[0].modelHit, true);
  assert.equal(out[1].modelHit, false);
  assert.deepEqual(recallsFor({ name: 'Bugaboo Fox 5 Renew' }, indexRecalls(recs), { exclude: ['b'] }).map((r) => r.id), ['a']);
});

test('Health Canada titles yield the firm before "recalled", "brand" or the Transport Canada suffix', async () => {
  const { recallFirms } = await import('../lib/match.mjs');
  assert.ok(recallFirms(rec({ title: 'Bugaboo Fox 5 strollers recalled due to fall hazard' })).includes('bugaboo fox 5 strollers'));
  assert.ok(recallFirms(rec({ title: 'Gerber brand Teething Wafers recalled due to choking' })).includes('gerber'));
  assert.ok(recallFirms(rec({ title: 'Transport Canada Recall - 2024718 - DIONO' })).includes('diono'));
});

test('a monitor recall is not about children unless it says so', () => {
  assert.equal(isChildRelated(rec({ title: 'Philips Recalls HP Flat Panel Monitors', products: [{ name: 'HP L2035 Flat Panel Monitor' }], hazards: ['risk of electrical shock to consumers'] })), false);
  assert.equal(isChildRelated(rec({ title: 'Philips Avent Digital Video Baby Monitors Recalled' })), true);
});

test('a two-word brand is not mistaken for a brand plus a model', () => {
  const r = rec({ title: 'Fisher-Price Recalls Rattles', firms: { manufacturers: ['Fisher-Price'], importers: [], distributors: [] }, products: [{ name: 'Fisher-Price baby rattle' }] });
  const only = (k) => k === 'fisher price' || k === 'safety 1st';
  assert.equal(recallsFor({ name: 'Fisher-Price' }, indexRecalls([r]), { only })[0].modelHit, false);
  assert.deepEqual(modelWords({ name: 'Safety 1st' }, ['safety', 'safety 1st'], ['safety 1st']), []);
});

test('a brand name repeated in a product title is not a model', () => {
  assert.deepEqual(modelWords({ name: 'Tiny Love 딸랑이 - Tiny Love' }, ['tiny', 'tiny love'], ['tiny love']), []);
});
