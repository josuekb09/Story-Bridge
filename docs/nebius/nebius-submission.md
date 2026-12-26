# Submission: video and description

Text in [square brackets] must be replaced with real results or real people. Delete any claim that is not proven on the day you submit.

## What is proven today, and what is not

Checked against the code of 27 December 2026 (branch `night/7-go-live`).

- **Proven**: automated tests check it. The tests use a fake Nebius and invented text, so they prove what our code does, not how good a model is.
- **Key**: waits for a real answer from Nebius (`node scripts/nebius-go-live.mjs`).
- **People**: waits for a real story, a permission or a speaker.

| Claim | Proven | Still waits for |
|---|---|---|
| A model only points at words and asks; it never explains one. Our code drops a question that looks like an explanation | Yes, for the usual shapes of an explanation | Key: how useful the suggestions are |
| Only the author's own explanation is shown to readers | Yes | |
| Code checks that each kept word is in the translation, tries once more, and tells the reader which word was lost | Yes | Key: how often a word is lost |
| Readers tap a kept word to read the author's explanation | Yes | People: a real story with kept words |
| The Bridge shows a story from another language or country only when both quotes are in the originals, letter for letter | Yes | Key and people: whether the links make sense. The limit of 0.55 is a guess |
| Private, members-only and pending stories never reach Nebius for the Bridge or search | Yes | |
| A saved translation is not paid for twice, and a daily budget limits what is spent | Yes | Key: the real cost |
| A speaker can correct a translation, and readers see that version first | Yes | People: one real checked translation |
| Every model call goes to Token Factory | Only in pull request 16, not merged | Key. **The rules require it: merge it before you submit** |
| Plain translation keeps X% of words, ours Y% | No | Key and people: the bench has not been run |
| Languages that speakers rated badly are switched off | No. All are offered and labelled "experimental" | People: ratings |
| Anyone can try it on `/try` without an account | The page works; its passages are placeholders | People: real passages with written permission |

## The video: 2 minutes 35 seconds

It shows two things only: **Words to Keep** and **the Bridge**. Record the live site, on a phone-sized screen where possible. English voice, your own. No music unless you own it. No other company's logo in shot. Use real stories and real authors, with permission.

Do not film before the Nebius key works, pull request 16 is live, and two real stories really meet in a Bridge. Never film a result that you typed yourself.

| Time | Picture | Voice |
|---|---|---|
| 0:00–0:15 | One sentence of a real story in its own language. Its plain translation. One word is marked: it was replaced. | "This is [author]'s story. A translation turned this word into [plain result]. The most important word in the sentence is gone." |
| 0:15–0:27 | Your face, then the home page. | "I'm Josue, a student developer in Cape Town. On Story Bridge, people tell their culture in their own language. I wanted these words to survive." |
| 0:27–1:00 | **Words to Keep.** The author presses "Find words to keep". Questions appear. The author keeps one, skips one, adds one, and writes a short explanation. | "A model on Nebius Token Factory points at words that a translation might lose. It is not allowed to explain them. It asks. Only the author answers, in their own words." |
| 1:00–1:32 | A reader chooses a language. The translation appears, with the kept words underlined. Tap one: the author's explanation. Show the count of kept words. | "Now a reader opens the story in [language]. Nebius translates it, and our server checks in code that every kept word is still there. If one is lost, it tries again. If it is lost twice, the reader is told." |
| 1:32–2:12 | **The Bridge.** Scroll to the end of the story. Another story, another country, two quotes side by side. Open it. | "At the end of the story, a bridge. Nebius embeddings find a story from another place that is close in meaning, and a model says in one sentence what they share. Both quotes are checked against the originals, letter for letter. When nothing fits, we show nothing." |
| 2:12–2:25 | A simple picture: author, server, Nebius, two checks. | "Two Nebius models do this: Qwen3 30B for words and translation, Qwen3 Embedding for the bridge. The model proposes. Code checks. People explain." |
| 2:25–2:35 | The author's face or voice, with permission. Then the address of `/try`. | "[One sentence from the author.] Try it now, without an account." |

About 200 words, which leaves room to breathe. If a bench has been run, you may add one spoken number at 2:12, with the size of the test: "On [N] passages, …". Film a full rehearsal on 28 February, with whatever works that day. That is the emergency entry.

## Description draft

**Title:** Story Bridge: translation that keeps the words a culture cannot lose

**Tagline:** The AI asks which words matter. Only the author says what they mean.

**The problem.** Families hold stories in languages the internet barely serves. Machine translation opens those stories to the world, but it can swap the most important words, such as names, rituals and foods, for the nearest foreign idea. A glossary written by AI makes it worse, because the machine then explains a culture it does not belong to.

**What it does.** An author writes in their own language. A model suggests words that may need to survive and asks the author about them. The author keeps, skips or adds words and explains them in their own voice. Code checks every translation for those words, and tells the reader if one was lost. Readers tap a word to read the author's explanation. At the end of a story, the Bridge can offer one story from another language or country, with a line quoted from each.

**How it uses Nebius Token Factory.** Model calls go from our Node server straight to the Token Factory API. [True only after pull request 16 is merged.]
- `Qwen/Qwen3-30B-A3B-Instruct-2507`, with JSON schema output, suggests words, translates with words that must stay, and chooses a bridge with its one-sentence reason.
- `Qwen/Qwen3-Embedding-8B` finds the candidates for the Bridge, and powers search by meaning.

We do not trust the model's word. Code checks that each kept word is in the translation and that each quote is in the original.

**Results.** [Only after the bench: On N real passages in L languages, a plain prompt kept X% of the marked words and ours kept Y%. Speakers rated n of m languages usable. The full results, including the failures, are in `docs/nebius/bench/`. Without a bench, delete this paragraph.]

**Limits.** Translations are made by machine and labelled, unless a speaker has checked them. [No language has been rated by a speaker yet.] Voice-only stories are not translated. The Bridge depends on how many stories there are, so many stories have none.

## What existed before, and what we built now

> Story Bridge existed before this hackathon. It was built in November and December 2026, and an earlier version was entered in a Codex hackathon in November 2026. The state before the submission period is frozen at the git tag `before-nebius` (commit 64aaabb, 10 December 2026), and `docs/nebius/BEFORE.md` lists what it did.
>
> **Before 18 December 2026:** accounts, writing, voice recording and photos, a public feed, culture pages, word search, moderation, an interface in 20 languages, reader translation through public Google and MyMemory endpoints, and optional author drafts through OpenAI. It did not use Nebius.
>
> **Built during the submission period:**
> 1. Kept Words: suggestion, author control, locked translation, checking in code, and the reader view.
> 2. The Bridge and search by meaning, on Nebius embeddings.
> 3. [After pull request 16 is merged: All model calls moved to Nebius Token Factory. The Google, MyMemory and OpenAI code is gone.]
> 4. People who speak a language can check and correct a translation; readers see their version first.
> 5. Around the stories: reactions, notifications, short messages that the author accepts first, a story in answer to a story, sharing as an image, and questions to ask an elder.
> 6. A `/try` page that needs no account. [Only with real passages.]
> 7. [Only if it was run: a published test of models on real passages.]
>
> See every change: https://github.com/josuekb09/Story-Bridge/compare/before-nebius...main

**AI tools used to build it:** OpenAI Codex wrote most of the version before the hackathon. Claude Code wrote most of what was added since. The idea, the direction and the decisions are the author's. [Check that this is how you want to say it, and that it matches the November submission.]

## Answers to the Nebius feedback questions

Written from what is in the repository. **The real API has never answered this code**, so nothing here may praise or blame its speed, quality or reliability yet.

**What worked well?**
- The API is compatible with the OpenAI client. We kept one well-known npm package and changed the address; one small file (`server/ai/nebius.js`) holds the whole connection.
- Because the format is standard, we could write a fake Token Factory and test refused keys, busy answers, cut-off answers and lost words before we had a key.
- One provider offers both the text model and the embedding model, so one key and one budget cover both features.
- [Key: does JSON schema output hold on every call? How long does a translation take? How good is it in each language?]

**What was confusing or missing?**
- The billing pages say that a bank card is needed to start, and that it is charged automatically when the balance goes below zero. For a student that is a reason to stop. A hard limit that simply refuses calls would help. We had to build our own daily budget. [Check the pages again on the day you submit.]
- The client reads settings meant for OpenAI from the environment, such as an organisation id. We had to clear them by hand so they are not sent to Nebius. A line about it in the quick start would help.
- We wanted to know which languages each model handles well, above all African ones, and planned our own test for it. [Say if you found this in the documentation since.]
- [Key: anything unclear when you created the key and the account.]

**Bugs, with dates:** none seen, because no real call was made. [Key: add them here, with the date and the `nebius_call` line from the log.]

**Would you use it again, and for what?** [Yours to answer, after real use.]

## Where real people are needed

Nothing below can be written by a tool or by us in their place.

| Where | What is needed | Who | How many |
|---|---|---|---|
| Video, opening | One sentence that a plain translation really damages, in its own language | An author, with written permission to be filmed or quoted | 1 |
| Video, Words to Keep | A story whose author chose and explained the words | The same author | 1 |
| Video, the Bridge | A second story from another language or country that truly meets the first | Another author, with permission | 1 |
| Video, ending | One sentence about what it meant to them | One of the two | 1 |
| Video, every language shown | Someone fluent who confirms that the translation on screen is right | A speaker, named if they agree | 1 for each language |
| `server/try-passages.json` | Real passages with author, written permission and kept words | Authors | 3 or more |
| `docs/nebius/bench/cases.json` | Passages in 4 or more languages with the words marked by hand, and search questions | Authors and speakers | 12 passages, 15 questions |
| Rating sheets of the bench | Marks from 1 to 3 | Speakers | 1 or more for each language |
| `SIMILARITY_THRESHOLD` | Someone who reads the pairs and chooses the limit (`node scripts/nebius-scores.mjs`) | You, with one other reader if possible | |
| `src/lib/elder-questions.js` | Reading all 30 questions in both languages | You, and an elder if possible | |
| `/checkers` | People who correct translations | Speakers | 1 or more |
| The public feed | More real stories: the plan aims at 30, in 6 languages, with 15 in an African language | Members | 22 more than the 8 of 11 November |

A permission says who may use what, where (site, video, contest page) and until when, and that it can be withdrawn. Keep it outside Git.

## Testing instructions for judges

1. Open https://story-bridge.onrender.com/try. No account is needed. The first load can take about a minute, because the free server sleeps.
2. Choose a passage and a language, and press the button. Compare the two translations.
3. Turn one kept word off and run it again.
4. Open [link to one strong story], tap an underlined word, then scroll to the Bridge.

## Before pressing submit

- [ ] Every line of the first table is proven, or its claim is deleted
- [ ] Pull request 16 is live, and `/ai` shows Nebius for every task
- [ ] The organisers answered about the browser's own speech recognition while recording (Chrome sends the sound to Google)
- [ ] LICENSE shows in the repo's About section
- [ ] `/try` works signed out, on a phone, on mobile data, with real passages
- [ ] Video is public, under 3:00, with a spoken explanation of the Nebius use
- [ ] Every number in the text matches `results.md`
- [ ] Feedback questions answered, with no bracket left
- [ ] No bonus prize chosen: Photo Questions was not built
- [ ] Enough credit left to run until 9 April
- [ ] `keepalive` workflow is enabled
- [ ] Submitted, not saved as a draft, by 7 March
