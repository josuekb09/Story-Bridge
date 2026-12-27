import { elderLanguage, elderQuestions, elderText } from '../lib/elder-questions.js';
import { useUiLanguage } from '../lib/i18n.js';
import '../styles/components/ask.css';

// The chosen questions, beside the recorder.
export default function ElderQuestions({ elder }) {
  const { t, lang } = useUiLanguage(), questions = elderQuestions(elder.questions);
  return <section className="elder-questions" aria-labelledby="elder-questions-title">
    <h2 id="elder-questions-title">{t('ask.speaking').replace('{name}', () => elder.name)}</h2>
    {questions.length ? <ol tabIndex={0} aria-labelledby="elder-questions-title" lang={elderLanguage(lang)}>{questions.map(question => <li key={question.id}>{elderText(question, lang)}</li>)}</ol> : <p>{t('ask.noQuestions')}</p>}
  </section>;
}
