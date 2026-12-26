import { useEffect, useRef, useState } from 'react';
import { Wordmark } from '../Brand.jsx';
import { useUiLanguage } from '../lib/i18n.js';
import { EMAIL_CODE_LENGTH, isEmailCodeComplete, normalizeEmailCode } from '../lib/email-code.js';

export default function SignInPage({ accountConfig, authStep, authBusy, authEmail, setAuthEmail, authCode, setAuthCode, sendEmailCode, resendEmailCode, verifyEmailCode, supabase, setError, setAuthBusy, setAuthStep, setShowSignIn, toReact = false, error, dismissError }) {
  const codeLength = accountConfig.emailCodeLength || EMAIL_CODE_LENGTH;
  const { t } = useUiLanguage();
  const fill = (key, values) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key));
  const [digits,setDigits]=useState(Array(codeLength).fill(''));
  const [seconds,setSeconds]=useState(0);
  const refs=useRef([]);
  useEffect(()=>{if(authStep!=='code')return;setSeconds(30);const timer=setInterval(()=>setSeconds(value=>Math.max(0,value-1)),1000);return()=>clearInterval(timer)},[authStep]);
  useEffect(()=>{if(authStep==='code')refs.current[0]?.focus()},[authStep]);
  useEffect(()=>setDigits(Array(codeLength).fill('')),[codeLength]);
  function changeDigit(index,value){const next=[...digits];const chars=normalizeEmailCode(value);if(chars.length>1){for(let i=0;i<codeLength;i++)next[i]=chars[i]||'';}else next[index]=chars.slice(-1);setDigits(next);setAuthCode(next.join(''));if(chars.length>1)refs.current[Math.min(chars.length,codeLength-1)]?.focus();else if(chars&&index<codeLength-1)refs.current[index+1]?.focus();if(next.every(Boolean)&&isEmailCodeComplete(next.join(''),codeLength))queueMicrotask(()=>refs.current[index]?.form?.requestSubmit());}
  const handlePaste=event=>{const pasted=normalizeEmailCode(event.clipboardData.getData('text'));if(!pasted)return;event.preventDefault();const next=Array.from({length:codeLength},(_,i)=>pasted[i]||'');setDigits(next);setAuthCode(pasted);if(isEmailCodeComplete(pasted,codeLength))queueMicrotask(()=>refs.current[codeLength-1]?.form?.requestSubmit());else refs.current[Math.min(pasted.length,codeLength-1)]?.focus()};
  return <div className="app account-app"><header aria-label="Story Bridge"><button className="brand-button" onClick={()=>setShowSignIn(false)} aria-label={t('signin.back')}><Wordmark light/></button><p>{t('signin.tagline')}</p></header>
    {error&&<div className="error" role="alert">{error}<button onClick={dismissError} aria-label={t('signin.dismiss')}>{t('signin.dismiss')}</button></div>}
    <main className="signin-layout"><section className="signin-intro"><h1>{t('signin.title')}</h1><p>{t('signin.lede')}</p>{toReact&&<p className="signin-reason" role="status">{t('reactions.signIn')}</p>}</section><section className="account-card"><h2>{authStep==='email'?t('signin.welcome'):t('signin.checkEmail')}</h2>
      {accountConfig.google&&<button className="secondary account-action" disabled={authBusy} onClick={async()=>{setAuthBusy(true);try{const {error:cause}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin,scopes:'openid email profile'}});if(cause)throw cause;}catch{setError(t('signin.googleError'));setAuthBusy(false)}}}>{t('signin.google')}</button>}
      {accountConfig.google&&accountConfig.email&&<p className="auth-divider"><span>{t('signin.or')}</span></p>}
      {accountConfig.email&&(authStep==='email'?<form className="form auth-form" onSubmit={sendEmailCode}><label>{t('signin.email')}<input required type="email" autoComplete="email" value={authEmail} onChange={event=>setAuthEmail(event.target.value)}/></label><button className="primary" disabled={authBusy}>{authBusy?t('signin.sending'):t('signin.send')}</button><p>{t('signin.newHere')}</p></form>:<form className="form auth-form" onSubmit={verifyEmailCode}><p>{fill('signin.enterCode',{length:codeLength,email:authEmail})}</p><div className="otp-digits" role="group" aria-label={fill('signin.codeGroup',{length:codeLength})}>{digits.map((digit,index)=><input key={index} ref={element=>refs.current[index]=element} aria-label={fill('signin.digit',{n:index+1})} inputMode="numeric" autoComplete={index===0?'one-time-code':'off'} maxLength="1" value={digit} onChange={event=>changeDigit(index,event.target.value)} onPaste={handlePaste} onKeyDown={event=>{if(event.key==='Backspace'&&!digit&&index>0)refs.current[index-1]?.focus()}} disabled={authBusy}/>)}</div><button className="primary" disabled={authBusy||!isEmailCodeComplete(authCode,codeLength)}>{authBusy?t('signin.checking'):t('signin.confirm')}</button><button type="button" className="secondary" disabled={authBusy||seconds>0} onClick={async()=>{setDigits(Array(codeLength).fill(''));setAuthCode('');await resendEmailCode();setSeconds(30)}}>{seconds>0?fill('signin.resendIn',{seconds}):t('signin.resend')}</button><button type="button" className="text-button" onClick={()=>{setAuthStep('email');setAuthCode('');setDigits(Array(codeLength).fill(''))}}>{t('signin.differentEmail')}</button></form>)}
      {!accountConfig.email&&!accountConfig.google&&<p>{t('signin.notConfigured')}</p>}<p className="legal-links"><a href="/terms" target="_blank" rel="noreferrer">{t('policy.terms')}</a> · <a href="/privacy" target="_blank" rel="noreferrer">{t('policy.privacy')}</a></p>
    </section></main><footer>Story Bridge</footer>
  </div>;
}
