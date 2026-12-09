import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSource, createAnalytics, pathGroup } from '../server/analytics.js';
import { sourceFrom } from '../src/lib/analytics.js';
import { auth, fixtureStore, serverFor } from './helpers/account-fixture.js';

test('sources and paths are reduced to short, non-personal buckets', () => {
  assert.equal(cleanSource('TikTok'), 'tiktok');
  assert.equal(cleanSource(''), 'direct');
  assert.equal(cleanSource('someone@example.com'), 'other');
  assert.equal(cleanSource('x'.repeat(40)), 'other');
  assert.equal(pathGroup('/stories/abc-123?x=1'), '/stories');
  assert.equal(pathGroup('/cultures/za-zulu'), '/cultures');
  assert.equal(pathGroup('/'), '/');
  assert.equal(pathGroup('/anything/else'), 'other');
  assert.equal(sourceFrom('?utm_source=TikTok', '', 'site.test'), 'tiktok');
  assert.equal(sourceFrom('', 'https://l.instagram.com/?u=x', 'site.test'), 'instagram');
  assert.equal(sourceFrom('', 'https://www.google.co.za/', 'site.test'), 'google');
  assert.equal(sourceFrom('', 'https://site.test/discover', 'site.test'), '');
});

test('counts are aggregated per day, flushed in batches and kept in memory without the table', async () => {
  const saved = [];
  let tableExists = false;
  const analytics = createAnalytics({ flushMs: 0, clock: () => Date.parse('2026-12-10T12:00:00Z'), persist: async rows => { if (!tableExists) return false; saved.push(...rows); return true; }, load: async () => (tableExists ? saved : null) });
  analytics.record('visit', 'tiktok', '/'); analytics.record('visit', 'tiktok', '/'); analytics.record('signup', 'tiktok', '/welcome');
  assert.equal(analytics.record('purchase', 'tiktok', '/'), false);
  let summary = await analytics.summary(30);
  assert.equal(summary.stored, false);
  assert.deepEqual(summary.sources, [{ source: 'tiktok', visits: 2, views: 0, signups: 1 }]);
  tableExists = true;
  analytics.record('visit', 'instagram', '/stories/a');
  summary = await analytics.summary(30);
  assert.equal(summary.stored, true);
  assert.deepEqual(saved, [{ day: '2026-12-10', event: 'visit', source: 'instagram', path: '/stories', count: 1 }]);
  assert.equal(summary.sources.find(row => row.source === 'tiktok').visits, 2, 'earlier counts are kept until restart');
});

test('collect endpoint accepts known events only, and only admins can read the totals', async t => {
  const { base, server } = await serverFor(fixtureStore(), { objectAdminId: 'admin-user' });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = body => fetch(`${base}/api/collect`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({ event: 'visit', source: 'tiktok', path: '/' })).status, 204);
  assert.equal((await post({ event: 'steal', source: 'tiktok', path: '/' })).status, 400);
  assert.equal((await fetch(`${base}/api/admin/stats`, { headers: auth('reader') })).status, 403);
  const stats = await fetch(`${base}/api/admin/stats`, { headers: auth('admin-user') }).then(response => response.json());
  assert.deepEqual(stats.traffic.sources, [{ source: 'tiktok', visits: 1, views: 0, signups: 0 }]);
});
