// How we use AI (/ai). Plain English, like the policy pages. The provider and model come from
// the server, so this page always shows what is running and not what was planned.
import { useEffect, useState } from 'react';
import { getAiStatus, usesNebius } from '../lib/ai-status.js';
import '../styles/components/legal.css';

const TASKS = {
  translate: {
    title: 'Read a post in another language',
    text: 'When a reader presses "Read in", it translates that post and labels the result as machine translation; it does not change or replace the original, and no speaker has checked it.',
  },
  draft: {
    title: 'Draft a translation for an author',
    text: 'When an author presses "Draft with AI", it writes a first translation for the author to edit; it does not publish anything, and it is not saved unless the author approves it.',
  },
  suggest: {
    title: 'Suggest words to keep',
    text: 'When an author presses "Find words to keep", it points at words in their story that a translation might lose and asks the author about them; it is told never to explain a word, and only the author\'s own explanation is shown to readers.',
  },
  bridge: {
    title: 'Suggest a story from elsewhere',
    text: 'It compares public stories from different languages or countries and may link two of them; the server checks that both quotes are really in the stories, but no person checks the link, and when nothing fits nothing is shown.',
  },
  embed: {
    title: 'Find stories that are close in meaning',
    text: 'It turns public stories, and the words you search by meaning, into numbers that can be compared; members-only and private stories are never included.',
  },
};

export default function AiPage() {
  const [status, setStatus] = useState(undefined); // undefined: loading, null: could not be read
  useEffect(() => {
    let mounted = true;
    document.title = 'How we use AI — Story Bridge';
    getAiStatus().then(value => { if (mounted) setStatus(value); });
    return () => { mounted = false; };
  }, []);

  return <main className="legal-page info-page">
    <h1>How we use AI</h1>
    <p className="legal-lede">AI on Story Bridge helps with translation and with protecting words from it. People write the stories.</p>
    {status === undefined && <p role="status">Checking which provider is in use…</p>}
    {status === null && <p role="alert">The current provider could not be read. Reload the page to try again.</p>}
    {Object.entries(TASKS).map(([id, task]) => {
      const live = status?.tasks?.find(item => item.task === id);
      return <section key={id}>
        <h2>{task.title}</h2>
        <p>{task.text}</p>
        {live && <ul>
          <li><b>Provider:</b> {live.provider}{!live.available && ' (not set up at the moment)'}</li>
          <li><b>Model:</b> {live.model || 'not published by the provider'}</li>
        </ul>}
      </section>;
    })}
    {usesNebius(status) && <p>If Nebius does not answer, reading falls back to Google Translate and then MyMemory, and drafting falls back to OpenAI if it is set up.</p>}
    <section>
      <h2>Turn speech into text while recording</h2>
      <p>If your browser supports it, its own speech recognition suggests a transcript for you to correct; Story Bridge does not run this, and your browser may send the sound to its maker.</p>
      <ul>
        <li><b>Provider:</b> your browser</li>
        <li><b>Model:</b> chosen by your browser</li>
      </ul>
    </section>
    {status?.notifications && <section>
      <h2>Not AI: notifications</h2>
      <p>These messages are written from fixed sentences, without AI, and are sent only to people who asked for them.</p>
      <ul>
        <li><b>On your phone:</b> {status.notifications.phone ? 'working' : 'not set up at the moment'}</li>
        <li><b>By email:</b> {status.notifications.email ? 'working' : 'not set up at the moment'}</li>
      </ul>
    </section>}
    <h2>Text already on the site</h2>
    <p>The menus and buttons in 18 languages were drafted by machine and still need checking by speakers. English and French were written by a person, except the newer text about words to keep, which was drafted with AI and still needs checking.</p>
    <p>See the <a href="/privacy">privacy notice</a> for what is sent to each service.</p>
  </main>;
}
