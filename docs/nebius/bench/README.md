# The bench

It compares models on real passages, and tells us which languages and which similarity threshold to trust.
**It has not been run.** `cases.json` holds placeholders, and most prices in `prices.json` are empty.

## Before a run
1. Fill `cases.json`. At least 12 passages in at least 4 languages, each with its author, a written permission and hand-marked `terms` (the words that must survive, exactly as in the text). At least 15 `questions`, each with the `expect`ed passage id. `targets` are language codes from `src/lib/languages.js`; a passage may have its own `targets`.
2. Fill `prices.json` from the Nebius price page, with the source and the date.
3. `node scripts/nebius-bench.mjs --check` lists every problem. It calls nothing.
4. `node scripts/nebius-bench.mjs` prints the number of calls and the estimated cost, and stops. It calls nothing.

## A run
`node scripts/nebius-bench.mjs --yes` needs `NEBIUS_API_KEY` in `.env`. Raw answers are kept in `_tmp/nebius-bench/` (not in Git), so a stopped run continues where it was. It writes `results.json` and `results.md` here, and rating sheets in `_tmp/nebius-bench/sheets/`.

## Ratings by speakers
Give each fluent speaker the sheet of their language. Models have letters, in a different order on each row. Do not give them `key.json`. They write 1 (wrong), 2 (understandable) or 3 (good) and their name. Put the filled sheets back and run `node scripts/nebius-bench.mjs --ratings`.

Publish bad results too. Then set `SIMILARITY_THRESHOLD` in `server/bridge.js` (`node scripts/nebius-scores.mjs` shows the scores of the real public stories) and the languages in `src/lib/nebius-languages.js`.
