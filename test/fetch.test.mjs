import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchSnapshot } from '../scripts/fetch-genrank.mjs';

test('the stored week is not read again; only missing brand details are added within the budget', async () => {
  const paths = [];
  const client = { used: 0, async get(p) { this.used++; paths.push(p); if (p === '/runs') return { data: { runs: [{ status: 'completed', week_start: '2026-12-20' }] } }; return { data: { entity: { id: p.split('/').pop(), name: 'n' } } }; } };
  const previous = { week_start: '2026-12-20', complete: false, leaves: [{ rankings: ['a', 'b', 'c', 'd'].map((id) => ({ id })) }], questions: {}, entities: { a: { id: 'a' } } };
  const { snapshot, changed } = await fetchSnapshot(client, { previous, detailBudget: 2 });
  assert.deepEqual(paths, ['/runs', '/entities/b', '/entities/c']);
  assert.equal(changed, true);
  assert.equal(snapshot.complete, true);
  assert.equal(snapshot.details_missing, 1);
});
