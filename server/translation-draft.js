import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const promptPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../prompts/translation.md');
export const TRANSLATION_PROMPT = fs.readFileSync(promptPath, 'utf8').trim();

export class TranslationDraftError extends Error {
  constructor(code, status, message) {
    super(message);
    this.name = 'TranslationDraftError';
    this.code = code;
    this.status = status;
    this.publicMessage = message;
  }
}

export const isTranslationApproved = value => value === true || value === 'true';

export function translationDraftHandler(draftTranslation) {
  return async (req, res) => {
    try {
      const result = await draftTranslation(req.body || {});
      res.json({ ...(typeof result === 'string' ? { translation: result } : result), origin: 'ai_draft_unapproved' });
    } catch (error) {
      const status = error instanceof TranslationDraftError ? error.status : 502;
      const message = error instanceof TranslationDraftError ? error.publicMessage : 'AI translation is temporarily unavailable. Your story has not been saved. You can write the translation yourself or retry.';
      res.status(status).json({ error: message });
    }
  };
}
