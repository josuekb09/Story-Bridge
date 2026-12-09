import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Static audit of supabase/migrations: browsers never talk to tables or storage directly.
// The Express server uses the secret key and checks access on every request.
const dir = path.resolve('supabase/migrations');
const files = fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort();
const sql = Object.fromEntries(files.map(name => [name, fs.readFileSync(path.join(dir, name), 'utf8').replace(/--.*$/gm, '')]));
const all = Object.values(sql).join('\n').toLowerCase();

test('migrations have timestamped names', () => {
  assert.ok(files.length > 0);
  for (const name of files) assert.match(name, /^\d{12}_[a-z0-9_]+\.sql$/, name);
});

test('every public table has RLS enabled and no anon or authenticated grants', () => {
  const tables = [...all.matchAll(/create table if not exists public\.([a-z_]+)/g)].map(m => m[1]);
  assert.ok(tables.length >= 10, `found ${tables.length} tables`);
  const revoked = new Set();
  for (const m of all.matchAll(/revoke all on (?:table\s+)?([^;]+?)\s+from\s+([^;]+);/g)) {
    if (!/\banon\b/.test(m[2]) || !/\bauthenticated\b/.test(m[2])) continue;
    for (const t of m[1].matchAll(/public\.([a-z_]+)/g)) revoked.add(t[1]);
  }
  for (const table of tables) {
    assert.match(all, new RegExp(`alter table public\\.${table} enable row level security`), `${table} has RLS`);
    assert.ok(revoked.has(table), `${table} revokes anon and authenticated`);
  }
  assert.doesNotMatch(all, /grant [^;]+ to [^;]*\b(anon|authenticated|public)\b/, 'no grants to browser roles');
  assert.doesNotMatch(all, /create policy [^;]+ to [^;]*\b(anon|authenticated|public)\b/, 'no policies for browser roles');
});

test('the media bucket stays private and storage policies are server-only', () => {
  for (const m of all.matchAll(/storage\.buckets[^;]*;/g)) assert.doesNotMatch(m[0], /public\s*=\s*true|,\s*true\s*,\s*\d/, m[0].slice(0, 120));
  for (const m of all.matchAll(/create policy [^;]+on storage\.objects[^;]*;/g)) assert.match(m[0], /to service_role/);
});

test('migrations contain no destructive statements', () => {
  assert.doesNotMatch(all, /\bdrop table\b/);
  assert.doesNotMatch(all, /\btruncate\b/);
  assert.doesNotMatch(all, /\bdelete from\b(?![^;]*\bwhere\b)/);
  assert.doesNotMatch(all, /\bdrop column\b/);
});

test('indexes and tables are idempotent', () => {
  assert.doesNotMatch(all, /create (unique )?index (?!if not exists)/);
  assert.doesNotMatch(all, /create table (?!if not exists)/);
});
