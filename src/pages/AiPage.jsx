// How we use AI (/ai). The provider and model come from
// the server, so this page always shows what is running and not what was planned.
import { useEffect, useState } from 'react';
import { getAiStatus } from '../lib/ai-status.js';
import Rich from '../components/Rich.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { say } from '../lib/say.js';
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
  useUiLanguage(); // draws the page again when the language changes
  const [status, setStatus] = useState(undefined); // undefined: loading, null: could not be read
  useEffect(() => {
    let mounted = true;
    getAiStatus().then(value => { if (mounted) setStatus(value); });
    return () => { mounted = false; };
  }, []);

  return <main className="legal-page info-page">
    <h1>{say('How we use AI')}</h1>
    <p className="legal-lede">{say('AI on Story Bridge helps with translation and with protecting words from it. People write the stories.')}</p>
    {status === undefined && <p role="status">{say('Checking which provider is in use…')}</p>}
    {status === null && <p role="alert">{say('The current provider could not be read. Reload the page to try again.')}</p>}
    {Object.entries(TASKS).map(([id, task]) => {
      const live = status?.tasks?.find(item => item.task === id);
      return <section key={id}>
        <h2>{say(task.title)}</h2>
        <p>{say(task.text)}</p>
        {live && <ul>
          <li><b>{say('Provider:')}</b> {live.provider}{!live.available && ` (${say('not set up at the moment')})`}</li>
          <li><b>{say('Model:')}</b> {live.model || say('not published by the provider')}</li>
        </ul>}
      </section>;
    })}
    <p>{say('No other AI service is used. If Nebius does not answer, readers get the translation already saved, or a link that opens Google Translate in a new tab; nothing is sent to Google unless they press it.')}</p>
    <section>
      <h2>{say('Turn speech into text while recording')}</h2>
      <p>{say('If your browser supports it, its own speech recognition suggests a transcript for you to correct; Story Bridge does not run this, and your browser may send the sound to its maker.')}</p>
      <ul>
        <li><b>{say('Provider:')}</b> {say('your browser')}</li>
        <li><b>{say('Model:')}</b> {say('chosen by your browser')}</li>
      </ul>
    </section>
    {status?.notifications && <section>
      <h2>{say('Not AI: notifications')}</h2>
      <p>{say('These messages are written from fixed sentences, without AI, and are sent only to people who asked for them.')}</p>
      <ul>
        <li><b>{say('On your phone:')}</b> {say(status.notifications.phone ? 'working' : 'not set up at the moment')}</li>
        <li><b>{say('By email:')}</b> {say(status.notifications.email ? 'working' : 'not set up at the moment')}</li>
      </ul>
    </section>}
    <h2>{say('Text already on the site')}</h2>
    <p>{say('The menus and buttons in 18 languages were drafted by machine and still need checking by speakers. The English text was written by a person, with newer parts drafted with AI. The longer pages in French and Swahili were drafted with AI and still need checking.')}</p>
    <p><Rich text="See the [privacy notice](/privacy) for what is sent to each service."/></p>
  </main>;
}
