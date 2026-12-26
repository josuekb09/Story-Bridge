// Translates one text with words that must survive, and checks in code that they did.
import { cleanTerm, checkKept, inText } from '../../src/lib/keeps.js';

const MAX_NOTE_OUT = 900;

// Notes come back from the model. Only a word the author explained can have one.
function cleanNotes(notes, keeps) {
  const explained = new Set(keeps.filter(keep => keep.note).map(keep => keep.term)), out = new Map();
  for (const item of notes || []) {
    const term = cleanTerm(item?.term), note = typeof item?.note === 'string' ? item.note.trim() : '';
    if (explained.has(term) && note && note.length <= MAX_NOTE_OUT && !out.has(term)) out.set(term, note);
  }
  return [...out].map(([term, note]) => ({ term, note }));
}

// ai.complete as in ./index.js. Returns { translation, provider, detected, model, notes, kept }.
// kept: [{ term, ok }] for each word that is in this text. A lost word gets one more attempt. If
// it is still missing the translation is returned anyway with ok: false, so the reader is told.
export async function translateLocked(ai, task, { keeps = [], ...payload }) {
  const present = keeps.filter(keep => inText(payload.text, keep.term));
  if (!present.length) return { ...await ai.complete(task, payload), notes: [], kept: [] };
  const terms = present.map(keep => keep.term);
  const lost = result => checkKept(result.translation, terms).filter(item => !item.ok).map(item => item.term);
  let best = await ai.complete(task, { ...payload, keeps: present });
  const missing = lost(best);
  if (missing.length && best.provider === 'nebius') {
    try {
      const second = await ai.complete(task, { ...payload, keeps: present, missing, nebiusOnly: true });
      if (lost(second).length < missing.length) best = second;
    } catch { /* the first answer stands, with its lost words marked */ }
  }
  return { ...best, notes: cleanNotes(best.notes, present), kept: checkKept(best.translation, terms) };
}
