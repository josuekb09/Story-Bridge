import { say } from '../lib/say.js';
import Rich from '../components/Rich.jsx';
import '../styles/components/write.css';
import RecordingCapture from '../RecordingCapture.jsx';
import { useEffect, useRef, useState } from 'react';
import AuthorAvatar from '../components/AuthorAvatar.jsx';
import { findLanguage, LANGUAGES } from '../lib/languages.js';
import { useUiLanguage } from '../lib/i18n.js';
import UnsavedAudioPreview from '../components/UnsavedAudioPreview.jsx';
import { createImageDetails, languagesMatch, mapShareSubmissionError, shareFieldId, validateShareStep } from '../share-validation.js';
import { AUDIENCE_CHOICES, audienceLabelKey } from '../audience.js';
import { getAiStatus, usesNebius } from '../lib/ai-status.js';
import { checkKept, keepsInText } from '../lib/keeps.js';
import ElderQuestions from '../components/ElderQuestions.jsx';
import { KINDS, SECTIONS } from '../data/story-kinds.js';
import KeepWords from '../components/KeepWords.jsx';

export default function SharePage({ elder = null, answerContext = null, onForgetAnswer = () => {}, objectContext, form, setForm, change, postMeta, setPostMeta, file, fileKind, audioSaved, saving, captureBusy, onAudioChange, onCaptureBusyChange, shareStep, setShareStep, postImages, setPostImages, imageDetails, setImageDetails, translationBusy, translationError, requestTranslationDraft, translationApprovalCanContinue, createDraft, profileName = '', profileAvatar = '', requireAuthorName = false, onSaveAuthorName = async () => {}, onEditProfile = () => {}, submissionError = '', clearSubmissionError = () => {}, uploadProgress = null, draftRestored = false, onDiscardDraft = () => {} }) {
  const { lang: uiLanguage, t } = useUiLanguage();
  const [otherLanguageMode, setOtherLanguageMode] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [authorNameInput, setAuthorNameInput] = useState(profileName);
  const [nebius, setNebius] = useState(false);
  useEffect(() => { let mounted = true; getAiStatus().then(value => { if (mounted) setNebius(usesNebius(value)); }); return () => { mounted = false; }; }, []);
  const lostWords = requireAuthorName && form.translationOrigin === 'ai_draft' && form.translation ? checkKept(form.translation, keepsInText(form.text, form.keeps).map(keep => keep.term)).filter(item => !item.ok).map(item => item.term) : [];
  const translationDefaulted = useRef(false);
  const languageSuggestions = [...new Set(LANGUAGES.flatMap(({ name, nativeName }) => [name, nativeName]))];

  useEffect(() => { if (profileName) setAuthorNameInput(profileName); }, [profileName]);

  useEffect(() => {
    if (translationDefaulted.current || !form.translation?.trim() || form.translationLanguage?.trim()) return;
    const preferred = findLanguage(uiLanguage);
    if (preferred && !languagesMatch(form.originalLanguage, preferred.name)) {
      translationDefaulted.current = true;
      change('translationLanguage', preferred.nativeName);
    }
  }, [form.originalLanguage, form.translation, form.translationLanguage, uiLanguage, change]);

  function focusField(field) {
    const element = document.getElementById(shareFieldId(field, otherLanguageMode));
    if (!element) return;
    element.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    element.focus?.({ preventScroll: true });
  }

  function focusAfterRender(field) {
    const focus = () => requestAnimationFrame(() => focusField(field));
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focus);
    else setTimeout(() => focusField(field), 0);
  }

  useEffect(() => {
    if (!submissionError) return;
    const mapped = mapShareSubmissionError(submissionError);
    if (mapped) {
      const imageMetadataError = /add alt text and credit|every image needs/i.test(submissionError);
      const field = mapped.field === 'images' && imageMetadataError && postImages.length ? 'image-credit-0' : mapped.field;
      setFormError('');
      setFieldErrors({ [field]: mapped.message });
      setShareStep(mapped.step);
      focusAfterRender(field);
    } else {
      setFormError(say(submissionError));
    }
    clearSubmissionError();
  }, [submissionError]);

  function clearFieldError(field) {
    setFieldErrors(previous => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
    setFormError('');
  }

  function setStepError(errors, step) {
    const firstField = Object.keys(errors)[0];
    setFormError('');
    setFieldErrors(errors);
    setShareStep(step);
    if (firstField) focusAfterRender(firstField);
  }

  function valuesForValidation() {
    return {
      originalLanguage: form.originalLanguage,
      title: postMeta.title,
      text: form.text,
      translation: form.translation,
      translationLanguage: form.translationLanguage,
      hasAudio: !!file,
      consentConfirmed: postMeta.consentConfirmed,
      postImages,
      imageDetails,
      region: postMeta.region,
      people: postMeta.people,
      tags: postMeta.tags,
      sources: postMeta.sources,
      authorDisplayName: authorNameInput,
      requireAuthorName: requireAuthorName && !profileName.trim(),
    };
  }

  function continueFromLanguage() {
    const errors = validateShareStep(1, valuesForValidation());
    if (Object.keys(errors).length) return setStepError(errors, 1);
    clearSubmissionError();
    setFieldErrors({});
    setShareStep(2);
  }

  function continueFromStory() {
    const errors = validateShareStep(2, valuesForValidation());
    if (Object.keys(errors).length) return setStepError(errors, 2);
    clearSubmissionError();
    setFieldErrors({});
    setShareStep(3);
  }

  function continueToReview() {
    const errors = validateShareStep(3, valuesForValidation());
    if (Object.keys(errors).length) return setStepError(errors, 3);
    if (!translationApprovalCanContinue(form)) {
      setStepError({ translationApproval: say('Approve the AI translation before continuing.') }, 3);
      return;
    }
    clearSubmissionError();
    setFieldErrors({});
    setShareStep(4);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const checks = [
      [1, validateShareStep(1, valuesForValidation())],
      [2, validateShareStep(2, valuesForValidation())],
      [3, validateShareStep(3, valuesForValidation())],
      [4, validateShareStep(4, valuesForValidation())],
    ];
    const invalid = checks.find(([, errors]) => Object.keys(errors).length);
    if (invalid) return setStepError(invalid[1], invalid[0]);
    if (!translationApprovalCanContinue(form)) {
      setStepError({ translationApproval: say('Approve the AI translation before saving.') }, 3);
      return;
    }
    if (requireAuthorName && !profileName.trim()) {
      try {
        const savedName = await onSaveAuthorName(authorNameInput.trim());
        if (!savedName) throw new Error('Profile name save failed.');
        setAuthorNameInput(savedName);
      } catch {
        setStepError({ authorName: say('Your name could not be saved. Try again.') }, 4);
        return;
      }
    }
    clearSubmissionError();
    setFieldErrors({});
    setFormError('');
    createDraft(event);
  }

  function fieldError(field) {
    const message = fieldErrors[field];
    if (!message) return null;
    return <p className="field-error" id={`share-error-${field}`} role="alert">{say(message)}</p>;
  }

  function updateMeta(key, value) {
    clearFieldError(key);
    setPostMeta(previous => ({ ...previous, [key]: value }));
  }

  const wider = !!elder && AUDIENCE_CHOICES.indexOf(postMeta.audience || 'private') < AUDIENCE_CHOICES.indexOf(elder.audience);
  const recorder = <RecordingCapture file={file} fileKind={fileKind} saved={audioSaved} disabled={saving} language={form.originalLanguage} onTranscript={value => { clearFieldError('text'); change('text', value); }} onChange={onAudioChange} transcribe={!elder} onBusyChange={onCaptureBusyChange}/>;

  return <main>
    <p className="eyebrow">{say('Create a story')}</p><h1>{say('Share a story')}</h1><p className="intro">{say('Your story remains private until you review and explicitly approve it.')}</p>
    {answerContext && <section className="object-context"><b>{t('answer.context')}</b><p dir="auto">{answerContext.title}</p><p>{t('answer.contextHelp')}</p><button type="button" className="link-button" onClick={onForgetAnswer}>{t('answer.forget')}</button></section>}
    {!elder && !answerContext && !objectContext && shareStep === 1 && <p><a href="/ask">{t('ask.fromShare')}</a></p>}
    {objectContext && <section className="object-context"><b>{say('Adding a speaker’s voice to')}</b><p>{objectContext.title}</p><p>{objectContext.region}</p>{objectContext.question && <p><b>{say('Question:')}</b> {objectContext.question}</p>}<p>{say('Write your own words. They will be saved as a separate story with your name choice and story record.')}</p></section>}
    <ol className="share-progress" aria-label={say('Story creation progress')}>{[say('Language'),say('Tell'),say('Translate'),say('Review')].map((label,index) => <li key={label} aria-current={shareStep === index + 1 ? 'step' : undefined} className={shareStep >= index + 1 ? 'step-done' : ''}><span>{index + 1}</span>{label}</li>)}</ol>
    {draftRestored && <p className="notice share-restored" role="status">{say('We restored the text you had not saved yet.')} <button type="button" className="link-button" onClick={onDiscardDraft}>{say('Start over')}</button></p>}
    <form onSubmit={handleSubmit} className="form" aria-busy={saving} noValidate>
      {shareStep === 1 && <>
        <label>{say('Language told in')}<input id={otherLanguageMode ? 'share-language-choice' : 'share-language'} list="story-language-options" autoComplete="off" value={otherLanguageMode ? say('Other') : form.originalLanguage} onChange={event => { clearFieldError('language'); if (event.target.value === say('Other')) { setOtherLanguageMode(true); change('originalLanguage', ''); } else { setOtherLanguageMode(false); change('originalLanguage', event.target.value); } }} maxLength="80" placeholder={say('Start typing: Tshiluba, isiZulu, Kiswahili…')} aria-invalid={!!fieldErrors.language} aria-describedby={fieldErrors.language ? 'share-error-language' : undefined}/></label>{!otherLanguageMode && fieldError('language')}
        <datalist id="story-language-options">{languageSuggestions.map(language => <option key={language} value={language}/>)}<option value={say('Other')}/></datalist>
        {otherLanguageMode && <><label>{say('Enter your language')}<input id="share-language-other" autoComplete="off" value={form.originalLanguage} onChange={event => { clearFieldError('language'); change('originalLanguage', event.target.value); }} maxLength="80" placeholder={say('Your language name')} aria-invalid={!!fieldErrors.language} aria-describedby={fieldErrors.language ? 'share-error-language' : undefined}/></label>{fieldError('language')}</>}
        <p className="muted">{say('Not in the list? Choose Other or type your language’s name.')}</p><p className="muted">{say('Your original language stays attached to the first version.')}</p>
        <button type="button" className="primary" onClick={continueFromLanguage}>{say('Continue to your story')}</button>
      </>}
      {shareStep === 2 && <>
        {elder && <><ElderQuestions elder={elder}/>{recorder}<p className="muted">{t('ask.recordingHelp')}</p></>}
        <label>{say('Post title')}<input id="share-title" maxLength="160" value={postMeta.title} onChange={event => updateMeta('title', event.target.value)} aria-invalid={!!fieldErrors.title} aria-describedby={fieldErrors.title ? 'share-error-title' : undefined}/></label>{fieldError('title')}
        <label>{say('Post type')}<select id="share-kind" value={postMeta.kind} onChange={event => updateMeta('kind', event.target.value)}>{KINDS.map(([value,label]) => <option key={value} value={value}>{say(label)}</option>)}</select></label>{fieldError('kind')}
        <label>{say('Section')}<select id="share-section" value={postMeta.section} onChange={event => updateMeta('section', event.target.value)}>{SECTIONS.map(([value,label]) => <option key={value} value={value}>{say(label)}</option>)}</select></label>{fieldError('section')}
        <div className="prompt-chips"><span>{say('Try a prompt')}</span>{[say('Tell us about a meal you remember'),say('A sound from home'),say('A time a neighbour helped')].map(prompt => <button type="button" key={prompt} className="secondary" onClick={() => change('text',`${form.text}${form.text?'\n\n':''}${prompt}: `)}>{prompt}</button>)}</div>
        <label>{say('Your story')}<textarea id="share-text" value={form.text} onChange={event => { clearFieldError('text'); change('text', event.target.value); }} maxLength="12000" rows="7" placeholder={say('Write in your own words')} aria-invalid={!!fieldErrors.text} aria-describedby={fieldErrors.text ? 'share-error-text' : undefined}/></label>{fieldError('text')}
        {requireAuthorName && <KeepWords text={form.text} originalLanguage={form.originalLanguage} keeps={form.keeps} onChange={value => change('keeps', value)} disabled={saving}/>}
        {!elder && recorder}
        <label>{say('Images (up to 6, JPEG/PNG/WebP; 8 MB each)')}<input id="share-images" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-invalid={!!fieldErrors.images} aria-describedby={fieldErrors.images ? 'share-error-images' : undefined} onChange={event => { const selected = [...event.target.files].slice(0,6); setPostImages(selected); setImageDetails(createImageDetails(selected.length, profileName)); clearFieldError('images'); setFieldErrors(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== 'images' && !key.startsWith('image-')))); }}/></label>{fieldError('images')}
        {postImages.map((image,index) => <fieldset className="image-details" key={index}><legend>{say('Image {number}', { number: index + 1 })}</legend>
          <label>{say('Alt text')} <span className="muted">{say("Describe the photo for people who can't see it (recommended)")}</span><input id={`share-image-alt-${index}`} maxLength="500" value={imageDetails[index]?.altText || ''} onChange={event => { clearFieldError(`image-alt-${index}`); setImageDetails(items => items.map((item,i) => i === index ? {...item,altText:event.target.value} : item)); }} aria-invalid={!!fieldErrors[`image-alt-${index}`]} aria-describedby={fieldErrors[`image-alt-${index}`] ? `share-error-image-alt-${index}` : undefined}/></label>{fieldError(`image-alt-${index}`)}
          <label>{say('Credit')}<input id={`share-image-credit-${index}`} maxLength="240" value={imageDetails[index]?.credit || ''} onChange={event => { clearFieldError(`image-credit-${index}`); setImageDetails(items => items.map((item,i) => i === index ? {...item,credit:event.target.value} : item)); }} aria-invalid={!!fieldErrors[`image-credit-${index}`]} aria-describedby={fieldErrors[`image-credit-${index}`] ? `share-error-image-credit-${index}` : undefined}/></label>{fieldError(`image-credit-${index}`)}
        </fieldset>)}
        <label>{say('Region (optional)')}<input id="share-region" maxLength="120" value={postMeta.region} onChange={event => updateMeta('region', event.target.value)} aria-invalid={!!fieldErrors.region} aria-describedby={fieldErrors.region ? 'share-error-region' : undefined}/></label>{fieldError('region')}
        <label>{say('People (optional)')}<input id="share-people" maxLength="180" value={postMeta.people} onChange={event => updateMeta('people', event.target.value)} aria-invalid={!!fieldErrors.people} aria-describedby={fieldErrors.people ? 'share-error-people' : undefined}/></label>{fieldError('people')}
        <label>{say('Tags (comma separated)')}<input id="share-tags" value={postMeta.tags} onChange={event => updateMeta('tags', event.target.value)} aria-invalid={!!fieldErrors.tags} aria-describedby={fieldErrors.tags ? 'share-error-tags' : undefined}/></label>{fieldError('tags')}
        <label>{say('Sources (one per line: label | https://…)')}<textarea id="share-sources" value={postMeta.sources} onChange={event => updateMeta('sources', event.target.value)} rows="3" aria-invalid={!!fieldErrors.sources} aria-describedby={fieldErrors.sources ? 'share-error-sources' : undefined}/></label>{fieldError('sources')}
        <label>{say('Trust label')}<select id="share-trustLabel" value={postMeta.trustLabel} onChange={event => updateMeta('trustLabel', event.target.value)}>{['Told by a community member','Research note','Museum record'].map(value => <option key={value} value={value}>{say(value)}</option>)}</select></label>{fieldError('trustLabel')}
        <label>{say('Licence')}<select id="share-licence" value={postMeta.licence} onChange={event => updateMeta('licence', event.target.value)}>{['All rights reserved','CC BY 4.0','CC BY-SA 4.0'].map(value => <option key={value} value={value}>{say(value)}</option>)}</select></label>{fieldError('licence')}
        <button type="button" className="primary" disabled={captureBusy} onClick={continueFromStory}>{say('Continue to translation')}</button>
      </>}
      {shareStep === 3 && <>
        <p className="muted">{say('A translation is optional. The original remains unchanged and is always shown first.')}</p>
        <label>{say('Translation language')}<input id="share-translation-language" value={form.translationLanguage} onChange={event => { translationDefaulted.current = true; clearFieldError('translationLanguage'); change('translationLanguage', event.target.value); }} maxLength="80" placeholder={say('e.g. English')} aria-invalid={!!fieldErrors.translationLanguage} aria-describedby={fieldErrors.translationLanguage ? 'share-error-translationLanguage' : undefined}/></label>{fieldError('translationLanguage')}
        <label>{say('Your translation or AI draft')}<textarea id="share-translation" aria-label={say('Your translation or AI draft')} value={form.translation} onChange={event => { clearFieldError('translationApproval'); clearFieldError('translation'); change('translation', event.target.value); }} maxLength="12000" rows="6" aria-invalid={!!fieldErrors.translation} aria-describedby={fieldErrors.translation ? 'share-error-translation' : undefined}/></label>{fieldError('translation')}
        {lostWords.length > 0 && <p className="notice" role="status">{t('nebius.keep.lost').replace('{words}', () => lostWords.join(', '))}</p>}
        {form.translationOrigin === 'ai_draft' && <><p className="notice" role="status">{say(form.translationApproved ? 'AI draft: approved by you' : 'AI draft: not yet approved by you')}</p><div className="actions"><button id="share-translation-approve" type="button" className="primary" disabled={!form.translation.trim()} onClick={() => { clearFieldError('translationApproval'); setForm(previous => ({ ...previous, translationApproved:true })); }}>{say('Approve translation')}</button><button type="button" className="secondary" onClick={() => { clearFieldError('translationApproval'); setForm(previous => ({ ...previous, translationOrigin:'storyteller', translationApproved:false })); }}>{say('Write this translation yourself')}</button></div>{fieldError('translationApproval')}</>}
        {form.translation && form.translationOrigin === 'storyteller' && <p className="notice">{say('Written by the storyteller.')}</p>}
        <p className="muted ai-consent">{say(requireAuthorName && form.keeps?.length ? 'If enabled, this sends the original text, your words to keep and your explanations to {service} to draft a translation. It is not saved by Story Bridge until you approve it and save your story.' : 'If enabled, this sends the original text to {service} to draft a translation. It is not saved by Story Bridge until you approve it and save your story.', { service: nebius ? say('Nebius Token Factory (or OpenAI if Nebius does not answer)') : 'OpenAI' })}</p>
        <button type="button" className="secondary" disabled={translationBusy || !form.text.trim() || !form.originalLanguage.trim() || !form.translationLanguage.trim()} onClick={requestTranslationDraft}>{translationBusy ? say('Drafting translation…') : say('Draft with AI')}</button>
        <p className="muted ai-unavailable">{t('audience.aiUnavailable')}</p>
        {translationError && <div className="field-error" role="alert">{translationError}</div>}
        <button type="button" className="primary" disabled={translationBusy} onClick={continueToReview}>{say('Continue to review')}</button>
      </>}
      {shareStep === 4 && <>
        <section className="review-summary"><h2>{postMeta.title}</h2><p className="notice">{say(postMeta.trustLabel)}</p><h3>{say('Original')} · {form.originalLanguage}</h3><p className="story-text">{form.text || say('Audio recording only')}</p>{file && <UnsavedAudioPreview file={file} fileKind={fileKind}/>} {form.translation && <div><h3>{form.translationOrigin === 'ai_draft' ? (form.translationApproved ? say('AI draft: approved by you') : say('AI draft: not yet approved by you')) : say('Written by the storyteller')} · {form.translationLanguage}</h3><p className="story-text">{form.translation}</p></div>}</section>
        <fieldset className="share-author-choice"><legend>{say('Author')}</legend><div className="share-author"><AuthorAvatar story={{author:{name:profileName||authorNameInput.trim()||say('Community member'),anonymous:!profileName&&!authorNameInput.trim()}}} avatarUrl={profileAvatar||undefined} size="small"/>{profileName ? <b>{say('Posting as {name}', { name: profileName })}</b> : requireAuthorName ? <label>{say('Your name as it appears on posts')}<input id="share-author-name" maxLength="80" autoComplete="name" value={authorNameInput} onChange={event=>{setAuthorNameInput(event.target.value);clearFieldError('authorName');}} aria-invalid={!!fieldErrors.authorName} aria-describedby={fieldErrors.authorName?'share-error-authorName':undefined}/></label> : <a href="/profile" onClick={event => { event.preventDefault(); onEditProfile(); }}>{say('Add your name in your profile')}</a>}</div>{!profileName&&requireAuthorName&&fieldError('authorName')}<details className="share-privacy-options"><summary>{say('Privacy options')}</summary><p className="muted">{say('Post as Community member to hide your name and photo on this post.')}</p><label className="check"><input type="checkbox" checked={!!form.postAsCommunityMember} onChange={event => change('postAsCommunityMember',event.target.checked)}/> {say('Post as Community member')}</label></details></fieldset>
        <fieldset className="audience-choice"><legend>{t('audience.heading')}</legend>{AUDIENCE_CHOICES.map(choice => <label className="check audience-option" key={choice}><input type="radio" name="share-audience" value={choice} checked={(postMeta.audience || 'private') === choice} onChange={() => updateMeta('audience', choice)}/><span><b>{t(audienceLabelKey(choice))}</b><small>{t(`audience.${choice}Description`)}</small></span></label>)}</fieldset>
        {wider && <p className="notice" role="status">{t('ask.wider').replace('{name}', () => elder.name).replace('{choice}', () => t(audienceLabelKey(elder.audience)))}</p>}
        <label className="check"><input id="share-consent" type="checkbox" checked={postMeta.consentConfirmed} onChange={event => updateMeta('consentConfirmed', event.target.checked)} aria-invalid={!!fieldErrors.consent} aria-describedby={fieldErrors.consent ? 'share-error-consent' : undefined}/><span><Rich text="This is mine, or I have permission from the person telling it. I follow the [community guidelines](/guidelines)."/></span></label>{fieldError('consent')}
        <p className="consent-copy">{say('Nothing becomes public until you review and explicitly approve it. You can withdraw this post at any time. Its fingerprint and version record remain attached.')}</p>
        <div className="actions"><button type="button" className="secondary" onClick={() => setShareStep(3)}>{say('Back to translation')}</button><button type="submit" className="primary" disabled={captureBusy || saving}>{saving ? say('Saving draft…') : say('Save draft and open review')}</button></div>
        {saving && uploadProgress !== null && <div className="upload-progress" role="status"><progress max="100" value={Math.round(uploadProgress * 100)} aria-label={say('Upload progress')}/><span>{uploadProgress < 1 ? say('Uploading… {percent}%', { percent: Math.round(uploadProgress * 100) }) : say('Processing…')}</span></div>}
        {formError && <p className="field-error" role="alert">{formError}</p>}
      </>}
    </form>
  </main>;
}
