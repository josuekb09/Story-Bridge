# Story Bridge × Nebius: technical spec

Read with `nebius-plan.md`. Existing rules in `AGENTS.md` still apply. The file ownership table in `docs/COLLAB.md` is historical; ignore it.

Not yet tested: nothing here has been run against a live Nebius key. Prompt 2 exists to test the assumptions.

## 1. Configuration (server only)

| Variable | Default |
|---|---|
| `NEBIUS_API_KEY` | none; when missing, AI features show "not available" and the app works |
| `NEBIUS_BASE_URL` | `https://api.tokenfactory.nebius.com/v1/` |
| `AI_PROVIDER` | `legacy`; set to `nebius` to switch |
| `NEBIUS_DAILY_TOKEN_BUDGET` | `1500000` |

Models are named in `server/ai/providers.js`, one entry per task, starting with `Qwen/Qwen3-30B-A3B-Instruct-2507`. Later entries: `Qwen/Qwen3-Embedding-8B` for the Bridge, `nvidia/Nemotron-3.5-Super-VL` for Photo Questions.

Never use a `VITE_` prefix. Add `NEBIUS_API_KEY` to `scripts/check-dist-secrets.js` the same way `OPENAI_API_KEY` is handled.

## 2. `server/ai/`

Built on 26 December: `providers.js` (task registry), `nebius.js` (`complete({ task, messages, schema })` through the `openai` package, typed `AppError`), `index.js` (`complete(task, payload)` with the legacy fallback). `GET /api/ai/status` reports the active provider and models.

Still to add, from the list below: `embed`, `Retry-After`, the daily token budget and usage logging.

- `complete` calls `POST chat/completions` with `response_format: { type: 'json_schema', json_schema: {...} }` and also describes the schema in the prompt. Validates the parsed result. Handles refusals and unparseable output as errors.
- `embed(texts)` calls `POST embeddings`.
- Timeout 30 s. On 429, honour `Retry-After` once, up to 10 s. No other automatic retries.
- Counts tokens from `usage` against the daily budget. The counter is in memory and resets on restart; accept that and say so in a comment.
- Logs status, model, tokens and duration. Never logs story text.

Mount new routes before the `/api` catch-all in `server/index.js`.

## 3. Database (additive, idempotent, applied by the owner)

File: `supabase/migrations/202701100001_nebius.sql`. RLS on, all rights revoked from `anon` and `authenticated`, granted to `service_role`. Every table cascades when a story is deleted. The app must keep working before this file is applied.

- `story_keeps`: `id`, `story_id`, `term` (1 to 80 characters), `kind` (`name|place|food|object|ritual|title|greeting|other`), `note` (0 to 280, written by the author), `sort`, `created_at`. Unique on `(story_id, term)`.
- `story_translations`: `story_id`, `target`, `source_hash`, `model`, `translation`, `notes` jsonb, `kept` jsonb, `created_at`. Primary key `(story_id, target)`.
- `story_embeddings`: `story_id` primary key, `model`, `source_hash`, `vector` real[], `gist` text.
- `story_bridges`: `from_id` primary key, `to_id`, `theme`, `reason`, `quote_from`, `quote_to`, `score`, `model`, `source_hash`, `created_at`.

`source_hash` covers the original text, title and keeps. When it no longer matches, the row is stale and is rebuilt.

No pgvector. The embedding model returns 4,096 numbers and there will be fewer than 1,000 stories, so load vectors into memory and compute cosine similarity in Node.

Implement the same methods in `server/file-account-store.js` so local development and tests work.

## 4. Kept Words

**Principle: the model proposes which words matter. Only the author says what they mean.**

### Suggest
`POST /api/keeps/suggest`, signed in, `{ text, originalLanguage }`, returns up to 8 of `{ term, kind, question }`.

- `question` is a short question to the author, in the story's language when the bench shows that works, otherwise in English. Example: "You wrote *lobola*. What should a reader from outside know?"
- The prompt forbids definitions and claims about the culture.
- The server drops any `term` that is not an exact substring of the original (compare after Unicode NFC).
- Runs only when the author presses "Find words to keep". The button text says the story is sent to Nebius.

### Author panel
In Share, after the story text and before translation. For each suggestion: Keep, Skip, and an optional note. The author can add a word by hand. Zero kept words is valid. Editing later is allowed; removing a term from the text removes its keep.

### Locked translation
`POST /api/read-translate` changes to `{ storyId, target }`. The server loads the story and checks that this visitor may read it. Free text is no longer accepted.

1. Return a saved row if it is fresh.
2. Otherwise ask for JSON: `{ translation, notes: [{ term, note }] }`. Kept terms are listed as words that must appear unchanged. Author notes are translated in the same call.
3. **Check in code, not by asking the model:** each kept term must appear in the output (NFC, case-insensitive).
4. If any are missing, retry once and name them.
5. If any are still missing, return the translation anyway with `kept: [{ term, ok: false }]`. The reader sees "The translation changed this word. The author wrote: …". Never hide a failure.
6. Save and return `{ translation, notes, kept, model }`.

Why not placeholders: many African languages attach prefixes to nouns, and a placeholder breaks the grammar around it.

Text over 5,000 characters is split at paragraphs, with the same kept list each time.

### Reader view
- The original stays first. The label reads "Machine translation by [model] on Nebius. Not checked by a speaker."
- Kept words are underlined and are real buttons, usable by keyboard. Tapping shows the author's note, the author's name, and "explained by the author". A word without a note shows "The author kept this word."
- One line under the translation: "5 of 5 words kept."

### Draft with AI
`server/translation-draft.js` uses the same function. The author's approval step stays exactly as it is. Remove the OpenAI path and its variables.

### Languages offered
`src/lib/nebius-languages.js` lists each target as `checked` (a speaker rated it usable), `experimental` (labelled as such) or `off`. For `off`, keep the existing link that opens Google Translate in a new tab. That is the reader's own choice and not a call by the app.

## 5. `/try` (no account)

Three short passages from real stories, used with the author's permission. The visitor sees the plain translation and the kept translation side by side, can toggle which words are kept, and runs both live. Saved results show instantly if Nebius is slow or the limit is reached, labelled "saved result".

Limits: 10 live runs per visitor per hour, target languages from the offered list only, server-side passages only. Nothing is stored about the visitor.

## 6. The Bridge

`GET /api/stories/:id/bridge` returns one match or `{ match: null }`.

1. Only public, approved stories with text. Never "Community only".
2. If the bench shows embeddings of the original are weak in a language, embed a two-sentence English gist instead, stored in `gist` and never shown to readers.
3. Candidates must differ in language or country. Take the top 5 above a threshold set by the bench.
4. The text model picks one, or none, and returns `{ toId, theme, reason, quoteFrom, quoteTo }`. The reason is one sentence about what the two stories share. No claims beyond the texts.
5. **Check in code:** both quotes must be exact substrings of the two originals. If not, retry once, then return no match.
6. Save the result. When nothing fits, show nothing. A weak bridge is worse than none.

Built when a story is published or edited, and on first view if missing. An admin can hide a bridge.

**Meaning search:** `POST /api/search/meaning` with `{ q }`, up to 200 characters. Embed the query, return the top 5 above the threshold under the heading "Close in meaning", below the existing word search. 20 per visitor per hour.

## 7. Photo Questions (Stage 4, only after a "go")

On request by the author, send up to 3 of their photos, resized to 1024 px, to the vision model. Returns up to 2 `{ imageIndex, question }`. Questions are about objects, clothing, food or places. Never about a person's identity, ethnicity, age or body. No statements about culture. An answer becomes a Kept Word with the author's note.

## 8. Publishing question (replaces the AI sensitivity pass)

One required choice before a story becomes public: "Is any part of this meant only for certain people, such as initiates, elders or family?" *No, anyone may read it* / *I am not sure*. "Not sure" keeps the story private and links to the community guidelines. No model is involved.

## 9. Bench (`scripts/nebius-bench.mjs`)

Input: `docs/nebius/bench/cases.json`. At least 12 real passages with permission, in at least 4 source languages, each with hand-marked terms. At least 15 search questions with the expected story.

| Measure | How |
|---|---|
| Kept-word survival, plain prompt against locked prompt | automatic |
| Valid JSON rate, median seconds, cost | automatic |
| Search: right story in the top 3, original against gist | automatic |
| Translation quality: 1 wrong, 2 understandable, 3 good | a named speaker, on paper or in a sheet |

Text models to compare: `Qwen/Qwen3-30B-A3B-Instruct-2507`, `deepseek-ai/DeepSeek-V4.1-Flash-1017`, `zai-org/GLM-5.3-Flash`, `nvidia/Nemotron-3.5-Super-VL`. All were listed as active on 24 December 2026; confirm with `GET models` first.

Write results to `docs/nebius/bench/results.json` and `results.md`. Publish bad results too.

## 10. Done means

- `npm run build && npm test && npm run check:dist-secrets` pass, plus `npm run test:browser` when the interface changed. Build first: two tests failed when run without a build.
- No request from browser or server to Google Translate, MyMemory or OpenAI.
- Privacy page, `/ai` page, README and `.env.example` match the behaviour.
- With no key, with a bad key and with the budget spent, stories still open and read normally.
