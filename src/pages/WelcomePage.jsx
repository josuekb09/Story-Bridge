import Rich from '../components/Rich.jsx';
import { say } from '../lib/say.js';
import '../styles/components/signin.css';
import { ContactWarning } from '../components/ProfileLinks.jsx';
import { useState } from 'react';

export default function WelcomePage({ saving, error, onComplete, initialDisplayName = '' }) {
  const [name,setName]=useState(initialDisplayName);
  const [country,setCountry]=useState('');
  const [languages,setLanguages]=useState('');
  const [photo,setPhoto]=useState(null);
  const [terms,setTerms]=useState(false);
  const [nameError,setNameError]=useState('');
  const submit=event=>{event.preventDefault();if(!name.trim()){setNameError(say('Enter the name you want to appear on your posts.'));document.getElementById('welcome-display-name')?.focus();return;}if(terms)onComplete({displayName:name.trim(),country,languages:languages.split(',').map(item=>item.trim()).filter(Boolean),photo});};
  return <main className="signin"><section className="account-card welcome-card"><form className="form" onSubmit={submit}>
    <h1>{say('Welcome to Story Bridge')}</h1><p className="muted">{say('A few details help you make this space yours.')}</p>
    <label>{say('Display name')}<input id="welcome-display-name" required maxLength="80" autoComplete="name" value={name} onChange={event=>{setName(event.target.value);setNameError('');}} placeholder={say('How you would like to be known')} aria-invalid={!!nameError} aria-describedby={nameError?'welcome-name-error':undefined}/></label>{nameError&&<p id="welcome-name-error" role="alert" className="field-error">{nameError}</p>}
    <label>{say('Country')}<input maxLength="100" autoComplete="country-name" value={country} onChange={event=>setCountry(event.target.value)}/></label>
    <label>{say('Languages you speak')}<input maxLength="500" value={languages} onChange={event=>setLanguages(event.target.value)} placeholder={say('For example: English, Swahili')}/><small>{say('Separate languages with commas.')}</small></label>
    <ContactWarning values={[name, country, languages]}/>
    <label>{say('Photo (optional)')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>setPhoto(event.target.files?.[0]||null)}/></label>
    <label className="check"><input type="checkbox" checked={terms} onChange={event=>setTerms(event.target.checked)}/><span><Rich newTab text="I accept the [Terms](/terms) and [Privacy notice](/privacy)."/></span></label>
    {error&&<p role="alert" className="field-error">{error}</p>}
    <button className="primary" disabled={!terms||saving}>{saving?say('Saving…'):say('Continue')}</button>
  </form></section></main>;
}
