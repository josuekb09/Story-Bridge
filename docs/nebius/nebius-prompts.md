# Claude Code prompts, in order

Run one prompt per session. Before the first one, copy the four `nebius-*.md` files into `docs/nebius/`. Tick the status list in `nebius-plan.md` after each.

If you switch tools midway, start the new one with: "Read AGENTS.md and docs/nebius/nebius-plan.md, then continue from the first unticked item."

---

## Prompt 1: freeze the past, add the Nebius client (Stage 0)

**Mostly done on 26 December 2026** on branch `nebius/stage-1`, as `server/ai/`. Still open: step 1 (the tag), step 4 (`BEFORE.md`) and step 8 (the smoke script; the integration test in `test/ai.test.js` covers part of it).

```
Read AGENTS.md, then docs/nebius/nebius-plan.md and docs/nebius/nebius-spec.md. Ignore the ownership table in docs/COLLAB.md, it is historical.

Goal: freeze what existed before the hackathon and add a tested Nebius client. Do not change translation behaviour yet.

1. Create the annotated git tag `before-nebius` on commit 64aaabb. Do not move any existing tag.
2. Create the branch `nebius/0-foundation`.
3. Add an MIT LICENSE at the root, copyright 2026 Josue Kabuya Tambwe. Add a README note that the licence covers the code, while stories and photos keep the licence shown on each one.
4. Add docs/nebius/BEFORE.md: the features that existed at that tag, taken from the code and not from memory.
5. Build server/nebius.js and GET /api/ai/status as in spec sections 1 and 2, with unit tests using a fake fetch: success, bad JSON, refusal, 429 with Retry-After, timeout, missing key, budget spent.
6. Extend scripts/check-dist-secrets.js and .env.example for NEBIUS_API_KEY.
7. Add the public page /ai, linked from the footer. It says in plain words which AI features exist today, who provides them, and whether Nebius is answering now. Describe today's real behaviour, including Google and OpenAI.
8. Add scripts/nebius-smoke.mjs: list the models, do one JSON chat call and one embedding, print model, tokens and time. Never print the key.
9. In AGENTS.md, point to docs/nebius/nebius-plan.md as the current plan.

Run the checks in spec section 10. Commit in small steps with clear messages. Update the status list. Do not push or merge. Finish by telling me what to click in Render and what to run myself.
```

**You check:** `node scripts/nebius-smoke.mjs` works with your key. Then push the branch **and the tag** (`git push origin before-nebius`), and merge when CI is green.

---

## Prompt 2: the bench (Stage 1)

You need `cases.json` material first: 12 real passages with permission and the words you would never translate.

```
Read AGENTS.md, docs/nebius/nebius-plan.md and spec sections 2, 4, 6 and 9.

Goal: choose models from evidence before building features. Branch `nebius/1-bench`.

1. Define the format of docs/nebius/bench/cases.json and add a validator. I will supply the passages. Do not invent passages, terms or translations. If a field is missing, list it for me.
2. Write scripts/nebius-bench.mjs. For every case and each candidate model, run a plain translation prompt and the locked prompt from spec section 4. Measure everything marked automatic in section 9.
3. Compare embeddings of the original against embeddings of an English gist for the search questions.
4. Print the estimated cost first and stop unless I pass --yes. Save raw outputs so the script can resume.
5. Write results.json and results.md, plus one simple rating sheet per language as a CSV that a speaker can fill in (1, 2 or 3 and a comment). Include all models in random order without their names.
6. Unit-test the kept-word check: accents, capitals, prefixes such as "ilobola", punctuation, repeated words.

Do not choose the model for me. Show the table and tell me what the numbers do and do not prove with this few cases.
```

**You check:** send the rating sheets to speakers. Write the chosen model and the language list into the plan.

---

## Prompt 3: all translation on Nebius (Stage 1)

```
Read AGENTS.md, docs/nebius/nebius-plan.md, the bench results, and spec sections 2, 3, 4 and 10.

Goal: every translation in the app runs on Nebius Token Factory. Branch `nebius/2-translate`.

1. Write the migration in spec section 3 with all four tables. Add store methods to both stores. The app must work before I apply it.
2. Change POST /api/read-translate to { storyId, target }. Reuse the existing rules on who may read a story. Reject free text. Save results in story_translations.
3. Add server/translate-story.js with the locked translation, the check in code, the single retry and the honest failure. Kept lists are empty for now; test it with sample lists.
4. Point "Draft with AI" at the same function. Keep the approval step unchanged.
5. Remove the Google endpoints and MyMemory from browser and server, the OpenAI code and variables, and translate.googleapis.com from the CSP. Keep the link that opens Google Translate in a new tab, for languages marked off.
6. Add src/lib/nebius-languages.js from the bench decisions I wrote in the plan.
7. Update the privacy page, /ai, the consent text in Share, README, .env.example and the affected tests.
8. Add a test that fails if server/ or src/ calls translate.googleapis.com, clients5.google.com, api.mymemory.translated.net or api.openai.com.

Tests must cover: a private story cannot be translated by a stranger, a stale saved row is rebuilt, a missing key, a spent budget. Run all checks, commit in small steps, update the status list. Do not push.
```

**You check:** apply the migration in Supabase, set the variables in Render, merge, then read one real story in two languages on your phone.

---

## Prompt 4: Kept Words, server and author side (Stage 2)

```
Read AGENTS.md, docs/nebius/nebius-plan.md and spec sections 4 and 8.

Goal: the author decides which words survive translation. Branch `nebius/3-kept-words-author`.

1. POST /api/keeps/suggest as specified. The prompt goes in prompts/keep-words.md. It must ask questions and never define or explain a cultural term. Drop terms that are not exact substrings.
2. Accept `keeps` when creating and editing a story. Validate on the server. Save in story_keeps. A change to keeps makes saved translations stale and appears in the story's version history.
3. Build the author panel in SharePage and in the edit screen: Find words to keep, Keep, Skip, a note, add by hand. Phone first, 360 px wide. Fully usable by keyboard. Nothing is sent to Nebius until the button is pressed.
4. Pass keeps into the locked translation for readers and for "Draft with AI".
5. Add the publishing question from spec section 8.
6. Add interface text to en.json and fr.json. Leave the other languages to fall back to English.

Tests: a suggestion that is not in the text is dropped, limits are enforced, only the owner can change keeps, the flow works with the AI unavailable, saved translations are rebuilt after an edit. Add a browser test for the whole author flow with a fake Nebius. Run all checks, commit in small steps, update the status list. Do not push.
```

**You check:** sit next to one real author and watch them use it without helping. Write down where they stop.

---

## Prompt 5: Kept Words, reader side, and /try (Stage 2)

```
Read AGENTS.md, docs/nebius/nebius-plan.md and spec sections 4 and 5.

Goal: a stranger understands Kept Words in 20 seconds without an account. Branch `nebius/4-kept-words-reader`.

1. In StoryDetailPage and ReadInMyLanguage, show kept words as underlined buttons inside the original and the translation. A tap opens the author's note with "explained by the author" and their name if they show it. Respect anonymous posts. Close with Escape and by tapping outside.
2. Show "5 of 5 words kept". When a word was changed, show the message in the spec. Never hide it.
3. Build text rendering from safe React nodes. No dangerouslySetInnerHTML.
4. Build /try as in spec section 5, linked from the home page and the README. Passages come from a file I approve; use clearly marked placeholders until I supply them.
5. Handle slow and failed answers: a visible wait state, then the saved result labelled as saved.
6. Add browser tests at 360 px and 1280 px, by keyboard, and with a right-to-left target language.
7. Update README with one screenshot and three sentences on how it works.

Run all checks, commit in small steps, update the status list. Do not push.
```

**You check:** give `/try` to someone who has never seen the app. Ask them what it does. If they cannot say it in one sentence, fix the page before Stage 3.

---

## Later prompts (short, because the spec holds the detail)

**Prompt 6, The Bridge:** "Read AGENTS.md, the plan and spec section 6. Build embeddings, matching, the quote check, the block at the end of a story, meaning search and the admin hide button on branch `nebius/5-bridge`. Then print every bridge for the current public stories in a table so I can judge them one by one. Follow spec section 10."

**Prompt 7, Photo Questions (only after a go):** "Read AGENTS.md, the plan and spec section 7. First write a test script that runs 10 photos I supply and prints the questions. Stop there until I approve."

**Prompt 8, submission check:** "Read AGENTS.md and docs/nebius/nebius-submission.md. Compare every claim with the code, the bench results and `git log before-nebius..HEAD`. List each claim that is false, unproven or out of date. Then test the setup steps in the README from a fresh clone. Change nothing until I have seen the list."
