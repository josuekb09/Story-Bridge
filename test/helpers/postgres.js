// A real Postgres in memory (PGlite) with small stand-ins for what Supabase provides, and a client
// that turns the supabase-js calls this app makes into SQL. No network and no real project.
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const dir = path.resolve('supabase/migrations');
export const MIGRATIONS = fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort();

// Applied to the live project in November, before the rule that a file can run twice. It adds three
// checks without looking whether they exist. An applied file is not rewritten; it is run once here.
const RUN_ONCE = '202611080004_storyteller_profiles.sql';

const SUPABASE = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select ''service_role''::text';
  create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;`;

// Running every migration takes seconds, so it is done once in each test file and then copied.
let ready;
export async function database(options) {
  if (options) return build(options);
  ready ||= build().then(db => db.dumpDataDir('none'));
  return new PGlite({ loadDataDir: await ready });
}
async function build({ until = '~', times = 1 } = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE);
  for (let round = 0; round < times; round++) for (const name of MIGRATIONS.filter(file => file <= until && !(round && file === RUN_ONCE))) {
    try { await db.exec(fs.readFileSync(path.join(dir, name), 'utf8')); } catch (error) { throw new Error(`${name} (run ${round + 1}): ${error.message}`); }
  }
  return db;
}

// The parts of the supabase-js query builder that this app uses.
export function supabaseClient(db) {
  const quote = name => `"${String(name).replaceAll('"', '')}"`;
  const value = item => item && typeof item === 'object' && !(item instanceof Date) && !Array.isArray(item) || Array.isArray(item) && item.some(part => part && typeof part === 'object') ? JSON.stringify(item) : item;
  const from = table => {
    const q = { action: 'select', columns: '*', where: [], params: [], order: [], returning: '' };
    const add = item => `$${q.params.push(value(item))}`;
    const compare = operator => (column, item) => { q.where.push(`${quote(column)} ${operator} ${add(item)}`); return chain; };
    const run = async () => {
      const where = q.where.length ? ` where ${q.where.join(' and ')}` : '', name = `public.${quote(table)}`, returning = q.returning ? ` returning ${q.returning}` : '';
      const list = columns => columns === '*' ? '*' : columns.split(',').map(quote).join(',');
      let sql;
      if (q.action === 'select') sql = q.head ? `select count(*)::int as count from ${name}${where}` : `select ${list(q.columns)} from ${name}${where}${q.order.length ? ` order by ${q.order.join(', ')}` : ''}${q.limit === undefined ? '' : ` limit ${q.limit}`}${q.offset ? ` offset ${q.offset}` : ''}`;
      if (q.action === 'delete') sql = `delete from ${name}${where}${returning}`;
      if (q.action === 'update') sql = `update ${name} set ${Object.entries(q.values).map(([column, item]) => `${quote(column)} = ${add(item)}`).join(', ')}${where}${returning}`;
      if (q.action === 'insert') {
        const rows = [q.values].flat(), columns = [...new Set(rows.flatMap(Object.keys))];
        const conflict = q.conflict ? ` on conflict (${q.conflict.split(',').map(quote).join(',')}) ${q.ignore ? 'do nothing' : `do update set ${columns.map(column => `${quote(column)} = excluded.${quote(column)}`).join(', ')}`}` : '';
        sql = `insert into ${name} (${columns.map(quote).join(',')}) values ${rows.map(row => `(${columns.map(column => row[column] === undefined ? 'default' : add(row[column])).join(',')})`).join(',')}${conflict}${returning}`;
      }
      try {
        const { rows } = await db.query(sql, q.params);
        const plain = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, item]) => [key, item instanceof Date ? item.toISOString() : item])));
        if (q.head) return { data: null, count: plain[0].count, error: null };
        return { data: q.single ? plain[0] || null : q.action === 'select' || q.returning ? plain : null, error: null };
      } catch (error) { return { data: null, count: null, error: { code: error.code, message: error.message } }; }
    };
    const chain = {
      select(columns = '*', options = {}) { if (q.action === 'select') { q.columns = columns; q.head = options.head; } else q.returning = columns === '*' ? '*' : columns; return chain; },
      insert(values) { q.action = 'insert'; q.values = values; return chain; },
      upsert(values, { onConflict, ignoreDuplicates = false }) { q.action = 'insert'; q.values = values; q.conflict = onConflict; q.ignore = ignoreDuplicates; return chain; },
      update(values) { q.action = 'update'; q.values = values; return chain; },
      delete() { q.action = 'delete'; return chain; },
      eq: compare('='), neq: compare('<>'), lt: compare('<'), lte: compare('<='), gt: compare('>'), gte: compare('>='),
      in(column, items) { q.where.push(`${quote(column)} in (${items.map(add).join(',')})`); return chain; },
      is(column, item) { q.where.push(`${quote(column)} is ${item === null ? 'null' : item}`); return chain; },
      not(column, _is, item) { q.where.push(`${quote(column)} is not ${item === null ? 'null' : item}`); return chain; },
      order(column, { ascending = true } = {}) { q.order.push(`${quote(column)} ${ascending ? 'asc' : 'desc'}`); return chain; },
      limit(count) { q.limit = count; return chain; },
      range(first, last) { q.offset = first; q.limit = last - first + 1; return chain; },
      maybeSingle() { q.single = true; return chain; }, single() { q.single = true; return chain; },
      then: (resolve, reject) => run().then(resolve, reject),
    };
    return chain;
  };
  return {
    from,
    storage: { from: () => ({ remove: async () => ({ data: [], error: null }) }) },
    auth: { admin: {
      async deleteUser(id) { await db.query('delete from auth.users where id = $1', [id]); return { error: null }; },
      async getUserById(id) { const { rows } = await db.query('select * from auth.users where id = $1', [id]); return { data: { user: rows[0] || null }, error: rows[0] ? null : { status: 404 } }; },
      async listUsers() { return { data: { users: [] }, error: null }; },
    } },
  };
}
export async function person(db, email = '', confirmed = true) {
  const { rows } = await db.query('insert into auth.users (email, email_confirmed_at) values ($1, $2) returning id', [email, confirmed ? new Date() : null]);
  return rows[0].id;
}
