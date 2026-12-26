import test from 'node:test';
import assert from 'node:assert/strict';
import { translationDraftHandler } from '../server/translation-draft.js';
import { editAiTranslationDraft, translationApprovalCanContinue } from '../src/translation-draft.js';
import express from 'express';

const input = { text: 'Synthetic community story.', originalLanguage: 'Kiswahili', targetLanguage: 'English' };
const fakeCredential = ['not', 'a', 'real', 'credential'].join('-');

test('editing an approved AI draft clears approval and blocks continuing', () => {
  const approved = { translation: 'Approved text', translationOrigin: 'ai_draft', translationApproved: true };
  const edited = editAiTranslationDraft(approved, 'Edited by the storyteller');
  assert.equal(edited.translationApproved, false);
  assert.equal(translationApprovalCanContinue(edited), false);
  assert.equal(translationApprovalCanContinue({ ...edited, translationApproved: true }), true);
});

test('translation endpoint returns only a translation and never a server credential', async () => {
  const app = express(); app.use(express.json());
  app.post('/api/translation-draft', translationDraftHandler(async () => 'Mock-only translation.'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/translation-draft`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body, { translation: 'Mock-only translation.', origin: 'ai_draft_unapproved' });
    assert.doesNotMatch(JSON.stringify(body), new RegExp(fakeCredential));
  } finally { await new Promise(resolve => server.close(resolve)); }
});
