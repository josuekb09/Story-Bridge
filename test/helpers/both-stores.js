// Runs the same test on the file store and on a real Postgres with the Supabase adapter.
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createFileAccountStore } from '../../server/file-account-store.js';
import { createSupabaseStore } from '../../server/supabase-store.js';
import { auth, config, serverFor } from './account-fixture.js';
import { database, person, supabaseClient } from './postgres.js';

export async function openStore(t, kind) {
  if (kind === 'postgres') {
    const db = await database(); t.after(() => db.close());
    const emails = {};
    const store = createSupabaseStore(config, supabaseClient(db));
    const newcomer = (email = `${crypto.randomUUID()}@example.test`, confirmed = true) => person(db, email, confirmed);
    // Most tests are about people who have had their account for a while.
    return { store, db, newcomer, person: async (...options) => { const id = await newcomer(...options); await db.query("update auth.users set created_at = now() - interval '30 days' where id = $1", [id]); return id; }, emails };
  }
  fs.mkdirSync('.test-data', { recursive: true });
  const directory = fs.mkdtempSync(path.join('.test-data', 'social-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = createFileAccountStore(directory), emails = new Map();
  store.contactEmail = async id => emails.get(id) || '';
  const since = new Map(), newcomer = async (email = 'someone@example.test', confirmed = true) => { const id = crypto.randomUUID(); if (confirmed) emails.set(id, email); return id; };
  store.accountSince = async id => since.get(id) || new Date().toISOString();
  return { store, newcomer, person: async (...options) => { const id = await newcomer(...options); since.set(id, new Date(Date.now() - 30 * 24 * 60 * 60_000).toISOString()); return id; } };
}
export async function openSite(t, kind, routeOptions = {}, options = {}) {
  const opened = await openStore(t, kind);
  const { base, server } = await serverFor(opened.store, { ...options, routeOptions });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = async (method, url, user, body, headers = {}) => {
    const response = await fetch(base + url, { method, redirect: 'manual', headers: { ...(user ? auth(user) : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: response.status, body: json, text, headers: response.headers };
  };
  const story = async (owner, changes = {}) => (await opened.store.create({ owner_user_id: owner, owner_hash: null, original_language: 'English', text: 'Synthetic story text.', translation_language: '', translation: '', translation_checked: false, checked_by: '', storyteller_name: '', show_name: true, visibility: 'public', status: 'shared', title: 'Synthetic title', access: 'Public', moderation_status: 'approved', ...changes })).id;
  return { ...opened, base, call, story };
}
export const onBoth = (name, run) => { for (const kind of ['file', 'postgres']) test(`${name} [${kind}]`, t => run(t, kind)); };
// The routes save a notification after they have answered.
export async function until(check, message = 'did not happen') { for (let tries = 0; tries < 1000; tries++) { const value = await check(); if (value) return value; await new Promise(resolve => setTimeout(resolve, 20)); } throw new Error(message); }
