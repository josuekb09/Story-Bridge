# Story Bridge × Nebius AI Builder Hackathon: plan and status

Any person or tool continuing this work reads this file first, then `nebius-spec.md`, then runs the next unticked prompt in `nebius-prompts.md`. All four files live in `docs/nebius/`.

Written 26 December 2026 against commit `64aaabb`.

## Status (update at the end of every session)

- [ ] Gate A: Nebius account answers a request without adding a bank card
- [ ] Gate B: 20 stories promised, at least 10 in an African language
- [x] Stage 0: baseline frozen, licence, AI page (due 3 Jan)
- [ ] Stage 1: all translation runs on Nebius (due 17 Jan)
- [ ] Stage 2: Kept Words and the /try page (due 7 Feb)
- [ ] Stage 3: The Bridge (due 21 Feb)
- [ ] Stage 4, optional: Photo Questions with Nemotron (go/no-go 22 Feb, due 28 Feb)
- [ ] Stage 5: video and submission (submit 7 Mar)

Next action: Gate A, then put `NEBIUS_API_KEY` in `.env` and run the two commands below.

### Build log (newest last)

Each step has its own branch, and each branch starts from the one before it. Merge the pull requests in this order.

| Step | Branch | State |
|---|---|---|
| 1. AI layer, `/ai`, licence | `nebius/stage-1` | done, pull request 1 |
| 2. Foundations: tag, `BEFORE.md`, smoke script | `nebius/2-foundations` | done |
| 3. Safe translation | `nebius/3-safe-translation` | done |
| 4. Kept Words, author side | `nebius/4-kept-words-author` | done |
| 5. Kept Words, reader side, `/try` | `nebius/5-kept-words-reader` | done, with placeholder passages |
| 6. The Bridge | `nebius/6-bridge` | done, threshold not calibrated |
| 7. Bench tools | `nebius/7-bench` | tools done, not run |
| 8. Nebius only | `nebius/8-nebius-only` | skipped on 26 December 2026: no `NEBIUS_API_KEY` in `.env`, so no real call has worked yet |

**Merged and live.** Pull requests 1 to 7 are merged into `main`, and version `02b4d3e` was live on 26 December 2026. The owner has applied the three pending migrations in Supabase: `202612090001_feed_indexes.sql`, `202612100001_analytics_daily.sql` and `202701100001_nebius.sql`.

Outside this plan: reactions to stories, on the branch `social/reactions`. They do not use Nebius.

**The real Nebius API has never been called.** On 26 December 2026 there was no `NEBIUS_API_KEY` in `.env`, so every test uses a fake server. With a key, run:

```sh
node scripts/nebius-smoke.mjs
node --env-file=.env --test test/ai.test.js
```

Notes, step 1:
- MIT licence, `server/ai/` with Nebius behind `AI_PROVIDER` (default `legacy`), the `/ai` page, tests.
- Do not set `AI_PROVIDER=nebius` on Render before step 3 is merged. Before that, `/api/read-translate` accepts any text from anyone, so strangers could spend credit.
- Google, MyMemory and OpenAI are still in the code as fallbacks. The rules require hosted inference to go through Token Factory, so step 8 removes them before submitting.

Notes, step 2:
- The tag `before-nebius` is on `64aaabb` and is on GitHub. `BEFORE.md` was written from the code at that tag.
- `npm test` does not load `.env`, so the one test that needs a key is skipped there. Use the command above.

Notes, step 3:
- `/api/read-translate` takes `{ storyId, field, target }`. Free text gets HTTP 400. The access rule is the one for opening a story, and it is tested for private, pending, withdrawn, members-only and restricted-object stories.
- The owner must apply `supabase/migrations/202701100001_nebius.sql`. It holds all four tables, with `field` in the key of `story_translations`, `hidden` on `story_bridges`, and a null `to_id` meaning "nothing fitted". Before that, translations are remembered in memory only.
- The token budget holds the most a call could use before sending it, so parallel calls cannot pass the limit together. It is in memory and resets at midnight UTC or on a restart.
- In legacy mode the browser still calls Google first, as before. Step 8 removes that.
- Authors see a notice before "Read in" sends a story that is not public.
- New interface text uses keys starting with `nebius.`, in English and French only. Other languages fall back to English.

Notes, step 4:
- Rules for kept words live once in `src/lib/keeps.js`, for the browser and the server. `server/ai/locked.js` makes the locked translation and checks it in code: one retry that names the lost words, then an answer that says which words changed.
- "Find words to keep" (`POST /api/keeps/suggest`) needs an account: 15 requests an hour. The prompt is `prompts/keep-words.md`. A question that looks like an explanation is replaced by our own neutral question. This filter works on wording, so it cannot catch everything; read real answers once a key works.
- A term of three letters or fewer must stand alone. A longer one may carry a prefix, so it can also match inside an unrelated longer word.
- The publishing question is asked on the review page each time a story is about to be shared, also with members only. The server refuses to share a story sent with "not sure". It does not refuse a request that leaves the answer out, so older tools keep working.
- If kept words cannot be read, translation stops instead of dropping them silently.
- `scripts/nebius-browser.mjs` checks the interface with a fake Nebius. CI runs it.
- `scripts/run-browser-tests.js` (local only, not in CI) already failed 8 checks before this step.

Notes, step 5:
- `src/components/KeptText.jsx` shows kept words as buttons. It builds React text nodes only; a test fails if any page writes raw HTML.
- `src/lib/nebius-languages.js` lists how far each language is trusted. All are "experimental" because no speaker has rated any yet.
- `/try` works, but `server/try-passages.json` holds three marked placeholders. The owner must supply real passages, the author's name, written permission, and the author's own words to keep. The server refuses a passage without a permission and never spends tokens on a placeholder. While one remains, `/try` is not linked, not in the sitemap and marked noindex.
- `/try` uses Nebius only, 10 live runs per visitor per hour. With Nebius off it shows a saved result, if the file has one.
- The unexplained failure from step 4 is explained: on Windows the file store could not replace a file while another request read it. Fixed in `server/file-account-store.js`, with a test. The live site uses Supabase and was not affected.

Notes, step 6:
- `server/bridge.js` does matching and search. Both use only posts a signed-out visitor can read, and read that list again for every answer.
- `SIMILARITY_THRESHOLD` (0.55) is a guess marked "not yet calibrated". Set it from the bench.
- "Country" is read from a story's region when it names a country on the Cultures page. An unknown country does not count as different, so most bridges will come from a difference in language.
- Bridges need the migration. Without the tables nothing is sent. At most 100 bridges are built a day, so opening many pages cannot use the tokens that translation needs.
- When the model finds that nothing fits, that is remembered for 7 days, but only for the same candidates. A new story is considered at once. Hiding a bridge survives a rebuild.
- Quotes are checked letter for letter in code. The "reason" sentence cannot be checked in code; the page says no person checked the link.
- The gist from spec 6.2 is not built: it depends on bench results. The `gist` column stays empty.
- The CI job for pull request 4 failed once because Google Translate refused GitHub's server in the older "new visitor" check. It is not related to this work, and step 8 removes that call.

Notes, step 7:
- `scripts/nebius-bench.mjs` and `docs/nebius/bench/README.md`. The bench has not been run: there are no real passages, and no price in `prices.json` has been checked (the current model's price comes from this plan, without a date).
- The script prints an estimated cost and stops without `--yes`. It also stops when a case is a placeholder or a price has no source and date.
- Raw answers and rating sheets stay in `_tmp/nebius-bench/`, outside Git. Models have no name on the sheets.
- Nebius's API reference lists a price field for models but not its unit, so prices are typed by hand from the price page.

Notes, review of the whole change (26 December 2026), fixed on `nebius/7-bench`:
- Translating a story that is not public now also counts against the account (30 an hour), so one author cannot use the whole daily budget on their own drafts.
- Administrators see an author's kept words and explanations before they approve a first post.
- Still open: explanations edited after approval are not reviewed again, as with story text. With Nebius on and failing, the feed falls back to Google without knowing the kept words, and cannot say which were changed; the story page can. Step 8 removes that fallback.

To do step 8 later: add the key to `.env`, run `node scripts/nebius-smoke.mjs` and `node --env-file=.env --test test/ai.test.js`, record the result here, then start the branch from `nebius/7-bench` or from `main` once it is merged.

## The idea in one sentence

Machine translation erases the words that matter most in a culture. Story Bridge asks the author which words must survive, keeps them through every translation, and lets only the author explain them.

## Rules that shape the work

Source: https://nebiusaibuilderhackathon.devpost.com/rules (read 26 Dec 2026).

- Submission period: 18 Dec 2026, 10:00 PT to 11 Mar 2027, 12:00 PT. The deadline is **22:00 in Cape Town on 11 March**.
- An existing project must be significantly updated after 18 December. The page does not define "significantly".
- Hosted model inference must call Token Factory directly.
- Judging: four equal criteria. Technological Implementation, Presentation & Documentation, Potential Impact, Quality of the Idea. Ties are broken in that order.
- The demo must stay free and usable until judging ends on **9 April 2027**.
- Video under 3 minutes, public on YouTube, with audio explaining the Nebius use.
- One bonus prize per project, and it can be combined with a main prize. Best Use of NVIDIA is 5,000 USD and needs meaningful use of Nemotron 3.5 Super VL.
- Required feedback questions about Nebius: keep notes in "Nebius feedback" below as you build.

## Where the project really stands

Checked in the repo at `64aaabb` (10 Dec 2026).

| Fact | Consequence |
|---|---|
| Last commit is 10 Dec; the period opened 18 Dec | Everything in the repo today is "before". The boundary is clean. |
| "Read in" already translates every post into 36 languages | Translation alone is not a new feature. |
| "Read in" calls unofficial Google endpoints, then MyMemory. "Draft with AI" calls OpenAI | Likely conflicts with the Token Factory rule. Remove both. |
| No LICENSE file | Entry would fail the requirements. Fix first. |
| 8 public stories on 11 Nov, in English and French only | Search and recommendations have nothing to work on. This is the biggest risk. |
| `/api/read-translate` accepted any text from anyone (fixed in step 3) | With a paid key behind it, strangers could spend your credits. Must accept story ids only. |
| New accounts wait for review; sign-in needs an emailed code | A judge cannot try the author side. A no-login `/try` page is needed. |
| 141 of 141 tests pass after `npm run build` | Good base. Run the build before the tests. |

## Decisions on the six ideas

| Idea | Decision | Why |
|---|---|---|
| a. Translation | Merge into Kept Words | Exists already. Alone it is a provider swap. |
| c. Culture glossary | **Demo feature 1: Kept Words** | The original idea in the list. Changed: the model must not write the explanations. It asks; the author answers. |
| f. Bridge | **Demo feature 2: The Bridge** | It is the name of the product. Needs 30 or more stories. |
| b. Semantic search | Small extra on the same index | Cheap once embeddings exist. Ten seconds of video, no more. |
| d. Sensitivity pass | Cut as AI | A model cannot know what is sacred to a community, and a wrong "safe" is worse than no check. Replace with one plain question to the author at publishing. |
| e. Listener summary | Cut | Stories are short, and a summary invites people to skip the author's words. |

## Gates: settle these before writing features

**Gate A, the bank card.** Nebius billing docs say onboarding needs a bank card, and that a card is charged automatically when the balance goes negative. The Builder Program (https://dev.nebius.com/builders) gives 25 USD of Token Factory credit; approval can take 2 business days.
1. Apply for the Builder Program and register on Devpost.
2. Create a key and send one request to `Qwen/Qwen3-30B-A3B-Instruct-2507`.
3. If a card is demanded, ask on the sponsor's Discord for card-free credit. Do not start Stage 1 until this is solved.

Ask on Discord at the same time: "May a project keep the browser's built-in speech recognition for dictation, if all our own model calls go to Token Factory?" The app uses it in `src/RecordingCapture.jsx`. Until they say yes, plan to hide it.

**Gate B, the stories.** Target by 14 February: **30 real stories, 6 languages, at least 15 written in an African language.** Start with the seven people who already posted. Ask each for one story of 150 to 400 words in the language they speak at home, and for one friend. Every story needs the author's consent. Never publish invented stories as real ones. If fewer than 20 exist on 14 February, show The Bridge on hand-checked pairs only and say so.

**Speakers.** Find one fluent speaker for each language shown in the video. They rate translations, and their names go in the credits if they agree.

## Stages

About 8 to 10 hours a week is assumed. Each stage ends live on https://story-bridge.onrender.com.

### Stage 0: freeze and prepare (27 Dec to 3 Jan)
Tag the old state, add MIT licence, add these docs, add the Nebius client.
**Visible:** `/ai`, a page saying which model does what, and whether Nebius is answering now.

### Stage 1: all AI runs on Nebius (4 to 17 Jan)
Run the bench, choose the model from numbers, then replace Google, MyMemory and OpenAI.
**Visible:** "Read in" shows a Nebius translation with the model name. Languages that fail the bench say so and link out.

### Stage 2: Kept Words (18 Jan to 7 Feb)
Suggestion, author panel, locked translation, tappable words, `/try`.
**Visible:** a reader taps a kept word inside a translation and reads the author's own explanation. Anyone can try it with no account.
**This stage alone is a complete entry.** If time runs out, submit this.

### Stage 3: The Bridge (8 to 21 Feb)
Embeddings, one matched story per story, a reason with a checked quote from each side, meaning search.
**Visible:** at the end of a story, one story from another language or country, and why they meet.

### Stage 4, optional: Photo Questions (22 to 28 Feb)
Nemotron 3.5 Super VL looks at the author's photos and asks up to two questions about objects ("What is this blanket called in your language?"). It never states facts. Answers become Kept Words.
**Go only if** Stage 3 is live, and in a test on 10 real photos at least 8 questions are useful and none is offensive or about a person's body or identity. Otherwise skip it without regret.

### Stage 5: film and submit (1 to 7 March)
Feature freeze on 28 February. Film, write, test signed out on a phone, submit on 7 March. Four days of buffer.

## Risks

| Risk | Plan |
|---|---|
| Open models are weak in African languages | The bench decides which languages are offered. Never claim all 36. Tshiluba may well fail. |
| Nebius retires models without rerouting requests | Model ids live in one file, `server/ai/providers.js`. Check the deprecation notices each month. |
| Credits run out or are abused | Story ids only, results saved in the database, per-visitor limits, a daily token budget. |
| Render sleeps, Supabase pauses | Keep the `keep-alive` workflow on until 9 April. Put a note about a possible one-minute first load in the testing instructions. |
| Private stories reach a third party | Private text goes to Nebius only when the author presses a button that says so. |

Cost estimate at listed prices (0.10 USD in, 0.30 USD out per million tokens): suggesting words and translating one story is about 4,000 tokens in and 2,000 out, or roughly 0.001 USD. 25 USD of credit covers far more than this project needs.

## Nebius feedback (needed on the form)

- Worked well:
- Confusing or missing:
- Bugs, with dates:
