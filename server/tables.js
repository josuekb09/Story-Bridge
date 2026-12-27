// One small way to read and write the extra tables (notifications, messages and so on), so each
// feature is written once and works with Supabase and with the local file store.
//
// A filter is { column: value }. A value may also be { in: [...] }, { lt: x }, { lte: x }, { gt: x },
// { gte: x } or { not: null }; null means "is null". Every call throws an error with the code
// NOT_MIGRATED when the owner has not applied the migration yet: the feature is then off.
import crypto from 'node:crypto';

export const isNotMigrated = error => error?.code === 'NOT_MIGRATED';
const NOT_MIGRATED = new Set(['42P01', '42703', 'PGRST202', 'PGRST204', 'PGRST205']);
const OPERATORS = ['in', 'lt', 'lte', 'gt', 'gte', 'not'];
const operatorOf = value => value && typeof value === 'object' && !Array.isArray(value) ? OPERATORS.find(name => Object.hasOwn(value, name)) : '';
const PAGE = 1000; // the most rows PostgREST returns at once

export function supabaseTables(client) {
  const check = ({ data, error }) => {
    if (error?.code === '22P02') return []; // an id that is not a uuid: nothing has it
    if (error) throw Object.assign(new Error('storage-unavailable', { cause: error }), { code: NOT_MIGRATED.has(error.code) ? 'NOT_MIGRATED' : 'STORAGE' });
    return data;
  };
  const filter = (query, where) => {
    for (const [column, value] of Object.entries(where)) {
      const name = operatorOf(value);
      if (name === 'not') query = query.not(column, 'is', value.not);
      else if (name) query = query[name](column, value[name]);
      else query = value === null ? query.is(column, null) : query.eq(column, value);
    }
    return query;
  };
  // Filters travel in the address, which has a length limit, so a long list is asked for in parts.
  const parts = where => {
    const [column, value] = Object.entries(where).find(([, item]) => operatorOf(item) === 'in') || [];
    if (!column) return [where];
    return Array.from({ length: Math.ceil(value.in.length / 100) }, (_, at) => ({ ...where, [column]: { in: value.in.slice(at * 100, at * 100 + 100) } }));
  };
  const each = async (where, run) => { const rows = []; for (const part of parts(where)) rows.push(...check(await run(part)) || []); return rows; };
  return {
    async find(table, where = {}, { order = 'created_at', desc = false, limit = PAGE } = {}) {
      const rows = await each(where, part => filter(client.from(table).select('*'), part).order(order, { ascending: !desc }).limit(limit));
      return parts(where).length < 2 ? rows : rows.sort((a, b) => (a[order] < b[order] ? -1 : a[order] > b[order] ? 1 : 0) * (desc ? -1 : 1)).slice(0, limit);
    },
    async count(table, where = {}) {
      const { count, error } = await filter(client.from(table).select('*', { count: 'exact', head: true }), where);
      check({ error }); return count || 0;
    },
    async insert(table, row) { return check(await client.from(table).insert(row).select('*'))[0]; },
    // keep: leave a row that exists already as it is, and answer null.
    async upsert(table, row, keys, { keep = false } = {}) { return check(await client.from(table).upsert(row, { onConflict: keys.join(','), ignoreDuplicates: keep }).select('*'))?.[0] || null; },
    async update(table, where, changes) { return each(where, part => filter(client.from(table).update(changes), part).select('*')); },
    async remove(table, where) {
      if (!Object.keys(where).length) throw new Error('A filter is needed.');
      return (await each(where, part => filter(client.from(table).delete(), part).select('*'))).length;
    },
  };
}

// What the migrations say, for the file store: values a new row gets, and the columns that point to
// a story or a person, so rows disappear with them ("on delete cascade"). keepsWithoutStory: columns that
// are emptied when the story is deleted, and the row stays ("on delete set null").
const id = () => crypto.randomUUID();
export const LOCAL_TABLES = {
  notifications: { defaults: () => ({ id: id(), actor_id: null, post_id: null, comment_id: null, detail: '', event_key: null, read_at: null, pushed_at: null, emailed_at: null }), stories: ['post_id'], people: ['user_id', 'actor_id'] },
  notification_settings: { defaults: () => ({ email: false, email_asked_at: null, lang: 'en', last_push_on: '1970-01-01', last_email_on: '1970-01-01' }), people: ['user_id'] },
  comments: { defaults: () => ({ id: id(), parent_id: null, language: null, is_author_answer: false, edited_at: null, deleted_at: null, reviewed_at: null, state: 'waiting' }), stories: ['post_id'], people: ['user_id'] },
  reactions: { defaults: () => ({ named: false }), stories: ['post_id'], people: ['user_id'] },
  member_choices: { defaults: () => ({ names_seen_at: null, contact_open: false, contact_asked_at: null }), people: ['user_id'] },
  comment_approval: { defaults: () => ({}), stories: ['story_id'] },
  conversations: { defaults: () => ({ id: id(), state: 'asked', last_at: new Date().toISOString(), last_by: null, asker_read_at: null, owner_read_at: null }), keepsWithoutStory: ['story_id'], people: ['asker_id', 'owner_id'] },
  conversation_messages: { defaults: () => ({ id: id() }), people: ['sender_id'] },
  profile_links: { defaults: () => ({ links: {} }), people: ['user_id'] },
  checkers: { defaults: () => ({}), people: ['user_id'] },
  checker_trust: { defaults: () => ({ id: id() }), people: ['user_id'] },
  checked_translations: { defaults: () => ({ id: id(), state: 'waiting', show_name: false, for_bench: false, decided_at: null }), stories: ['story_id'], people: ['user_id'] },
  story_answers: { defaults: () => ({}), stories: ['story_id', 'answers_id'] },
  messages_off: { defaults: () => ({}), stories: ['story_id'] },
  message_blocks: { defaults: () => ({ id: id() }), people: ['author_id', 'blocked_id'] },
  reports: { defaults: () => ({ id: id(), status: 'open', details: null }), people: ['reporter_id'] },
  push_subscriptions: { defaults: () => ({ id: id(), lang: 'en', user_agent: '' }), people: ['user_id'] },
};

export function matches(row, where) {
  return Object.entries(where).every(([column, value]) => {
    const own = row[column] ?? null, name = operatorOf(value);
    if (name === 'in') return value.in.includes(own);
    if (name === 'not') return own !== value.not;
    if (!name) return own === value;
    if (own === null) return false;
    return { lt: own < value.lt, lte: own <= value.lte, gt: own > value.gt, gte: own >= value.gte }[name];
  });
}

// read(table) and write(table, rows) are the file store's own; change(fn) runs one change at a time.
export function fileTables({ read, write, change }) {
  const known = table => { if (!LOCAL_TABLES[table]) throw new Error(`Unknown table ${table}`); return LOCAL_TABLES[table]; };
  const added = (table, row) => ({ ...known(table).defaults(), created_at: new Date().toISOString(), ...row });
  return {
    async find(table, where = {}, { order = 'created_at', desc = false, limit = PAGE } = {}) {
      known(table);
      const rows = (await read(table)).filter(row => matches(row, where));
      rows.sort((a, b) => (a[order] < b[order] ? -1 : a[order] > b[order] ? 1 : 0) * (desc ? -1 : 1));
      return rows.slice(0, limit);
    },
    async count(table, where = {}) { known(table); return (await read(table)).filter(row => matches(row, where)).length; },
    insert: (table, row) => change(async () => { const rows = await read(table), saved = added(table, row); rows.push(saved); await write(table, rows); return saved; }),
    upsert: (table, row, keys, { keep = false } = {}) => change(async () => {
      const rows = await read(table), at = rows.findIndex(item => keys.every(key => item[key] === row[key]));
      if (at >= 0 && keep) return null;
      const saved = at < 0 ? added(table, row) : { ...rows[at], ...row };
      if (at < 0) rows.push(saved); else rows[at] = saved;
      await write(table, rows); return saved;
    }),
    update: (table, where, changes) => change(async () => { known(table); const rows = await read(table), hit = rows.filter(row => matches(row, where)); if (hit.length) { for (const row of hit) Object.assign(row, changes); await write(table, rows); } return hit; }),
    remove: (table, where) => change(async () => { known(table); if (!Object.keys(where).length) throw new Error('A filter is needed.'); const rows = await read(table), kept = rows.filter(row => !matches(row, where)); if (kept.length !== rows.length) await write(table, kept); return rows.length - kept.length; }),
  };
}
