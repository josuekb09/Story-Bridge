import test from 'node:test';
import assert from 'node:assert/strict';
import { database, MIGRATIONS, person } from './helpers/postgres.js';

// Runs the real files, in order, twice, in a real Postgres with stand-ins for Supabase.
test('all migrations run in order, and again, without an error', async () => {
  const db = await database({ times: 2 });
  const { rows } = await db.query("select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
  assert.ok(rows.length >= 15);
  assert.deepEqual(rows.filter(row => !row.relrowsecurity), [], 'every table has row level security');
  const { rows: open } = await db.query("select table_name, grantee from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')");
  assert.deepEqual(open, [], 'browsers can reach no table');
  await db.close();
});

test('the last migration can be applied to a database that already holds data', async () => {
  const last = MIGRATIONS.at(-1), db = await database({ until: MIGRATIONS.at(-2) });
  const author = await person(db), reader = await person(db);
  const { rows: [story] } = await db.query("insert into public.stories (owner_user_id, original_language, text) values ($1, 'English', 'Synthetic') returning id", [author]);
  await db.query("insert into public.notifications (user_id, type, actor_id, post_id) values ($1, 'reaction', $2, $3)", [author, reader, story.id]);
  const fs = await import('node:fs');
  await db.exec(fs.readFileSync(`supabase/migrations/${last}`, 'utf8'));
  assert.equal((await db.query('select * from public.notifications')).rows.length, 1);
  await db.close();
});
