# Submission: video and description

Text in [square brackets] must be replaced with real results. Delete any claim that did not ship.

**Not true yet (26 December 2026). Do not submit these claims before they are:** the Google, MyMemory and OpenAI code is gone; the results of a bench on real passages; languages switched off because speakers rated them; `/try` with real passages. The bridge threshold is not calibrated either.

## The video: 2 minutes 45 seconds

Record the live site, on a phone-sized screen where possible. English voice, your own. No music unless you own it. No other company's logo in shot. Use a real story and a real author, with permission.

| Time | Picture | Voice |
|---|---|---|
| 0:00–0:15 | One sentence of a real story in its own language. A plain translation appears. One word turns red: it was replaced. | "This is [author]'s story. A translator read this word and gave us [plain result]. The meaning is gone." |
| 0:15–0:28 | Your face, then the Story Bridge home page. | "I'm Josue, a student developer in Cape Town. Story Bridge is where people tell their culture in their own language. I built it so these words survive." |
| 0:28–1:00 | The author panel. Press "Find words to keep". Questions appear. The author keeps two, skips one, writes a short note. | "A model on Nebius Token Factory finds words that may matter. It does not explain them. It asks. Only the author answers." |
| 1:00–1:28 | Choose a language. The translation appears with kept words underlined. Tap one: the author's note. Show "5 of 5 words kept". | "Every kept word survives. Our server checks each one in code. If the model drops a word, it tries again, and if it still fails, we show it." |
| 1:28–1:58 | Scroll to the end of the story. The Bridge appears: another country, another language, two quotes side by side. Open it. | "Then the bridge. Nebius embeddings find a story from somewhere else that meets this one. Both quotes are checked against the originals." |
| 1:58–2:08 | Search "leaving home" in English. A story in another language comes up. | "The same index lets you search by meaning, across languages." |
| 2:08–2:30 | The architecture picture, then the bench table. | "Two Nebius models: [text model] for words and translation, Qwen3 Embedding for the bridge. On [N] real passages, plain translation kept [X] percent of the words. Ours kept [Y] percent. Where speakers said a language was not good enough, we switched it off." |
| 2:30–2:45 | An author's face or voice, then the address of `/try`. | "[One sentence from an author on what it meant.] Try it now, no account needed." |

If Photo Questions ships, take 12 seconds from the bench section and show one question about one object.

Film a full rehearsal on 28 February, with whatever works that day. That is the emergency entry.

## Description draft

**Title:** Story Bridge: translation that keeps the words a culture cannot lose

**Tagline:** The AI asks which words matter. Only the author says what they mean.

**The problem.** Families hold stories in languages the internet barely serves. Machine translation opens those stories to the world, but it often swaps the most important words, such as names, rituals and foods, for the nearest foreign idea. An AI glossary makes it worse, because the machine then explains a culture it does not belong to.

**What it does.** An author writes in their own language. A model suggests words that may need to survive and asks the author about them. The author keeps, skips or adds words and explains them in their own voice. Every translation must carry those words. Readers tap them to read the author's explanation. At the end of a story, the Bridge offers one story from another language or country that meets it, with a line quoted from each.

**How it uses Nebius Token Factory.** All model calls go from our Node server straight to the Token Factory API.
- `[text model]`, with JSON schema output, suggests kept words, translates with locked words, and writes the one-sentence reason for a bridge.
- `Qwen/Qwen3-Embedding-8B` powers the Bridge and search by meaning.
- [Only if shipped: `nvidia/Nemotron-3.5-Super-VL` looks at the author's photos and asks what an object is called.]

We do not trust the model's word. Code checks that each kept word is in the translation and that each quote is in the original.

**Results.** On [N] real passages in [L] languages, a plain prompt kept [X]% of marked words and ours kept [Y]%. Speakers rated [n] of [m] languages usable. The full results, including the failures, are in `docs/nebius/bench/`.

**Limits.** This is a small test set. Translations are not checked by a speaker unless marked. Languages that did not pass are switched off. Voice-only stories are not translated.

## What existed before, and what we built now

> Story Bridge existed before this hackathon. It was built in November and December 2026, and an earlier version was entered in a Codex hackathon in November 2026. The state before the submission period is frozen at the git tag `before-nebius` (commit 64aaabb, 10 December 2026), and `docs/nebius/BEFORE.md` lists what it did.
>
> **Before 18 December 2026:** accounts, writing, voice recording and photos, a public feed, culture pages, word search, moderation, an interface in 20 languages, reader translation through public Google and MyMemory endpoints, and optional author drafts through OpenAI. It did not use Nebius.
>
> **Built during the submission period:**
> 1. Kept Words: suggestion, author control, locked translation, checking in code, and the reader view.
> 2. The Bridge and search by meaning, on Nebius embeddings.
> 3. All model calls moved to Nebius Token Factory. The Google, MyMemory and OpenAI code is gone.
> 4. A published test of models on real passages, which decides the languages we offer.
> 5. A `/try` page that needs no account.
> 6. [Only if shipped: Photo Questions with Nemotron 3.5 Super VL.]
>
> See every change: https://github.com/josuekb09/Story-Bridge/compare/before-nebius...main

**AI tools used to build it:** [Name them. The November submission already credits Codex and Claude, so stay consistent.]

## Testing instructions for judges

1. Open https://story-bridge.onrender.com/try. No account is needed. The first load can take about a minute, because the free server sleeps.
2. Choose a passage and a language, and press the button. Compare the two translations.
3. Turn one kept word off and run it again.
4. Open [link to one strong story], tap an underlined word, then scroll to the Bridge.

## Before pressing submit

- [ ] LICENSE shows in the repo's About section
- [ ] `/try` works signed out, on a phone, on mobile data
- [ ] Video is public, under 3:00, with a spoken explanation of the Nebius use
- [ ] Every number in the text matches `results.md`
- [ ] Feedback questions answered
- [ ] Bonus prize chosen only if Photo Questions shipped
- [ ] Enough credit left to run until 9 April
- [ ] `keep-alive` workflow is enabled
- [ ] Submitted, not saved as a draft, by 7 March
