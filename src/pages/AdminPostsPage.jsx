import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import AdminChecked from '../components/AdminChecked.jsx';
import PostImage from '../components/PostImage.jsx';
import '../styles/components/admin.css';
import '../styles/components/checkers.css';

function dateLabel(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function excerpt(text) {
  const value = String(text || '').trim();
  return value.length > 280 ? `${value.slice(0, 280).trimEnd()}…` : value || 'No written excerpt.';
}

export default function AdminPostsPage({ posts = [], error = '', busyId = '', onAction = () => {}, onRetry = () => {} }) {
  const [confirmation, setConfirmation] = useState(null);
  const [tab,setTab]=useState('posts');
  const [stats,setStats]=useState(null);
  const [statsError,setStatsError]=useState('');
  const [reports,setReports]=useState([]);
  const [reportsError,setReportsError]=useState('');
  const [reportsBusy,setReportsBusy]=useState(false);
  const [messageReports,setMessageReports]=useState([]);
  const [talkReports,setTalkReports]=useState([]);
  const [reportBusyId,setReportBusyId]=useState('');
  const [hideTarget,setHideTarget]=useState('');
  const [hideNote,setHideNote]=useState('');
  const [notifyBusy,setNotifyBusy]=useState(false);
  const [notifyStatus,setNotifyStatus]=useState('');
  async function loadStats(){try{setStatsError('');setStats(await api('/api/admin/stats'));}catch(cause){setStats(null);setStatsError(cause.message||'Admin statistics are unavailable.');}}
  async function loadReports(){setReportsBusy(true);setReportsError('');try{const rows=await api('/api/admin/reports');if(!Array.isArray(rows))throw Error('Invalid reports response');setReports(rows);setMessageReports(await api('/api/admin/message-reports').catch(()=>[]));setTalkReports(await api('/api/admin/conversation-reports').catch(()=>[]));}catch(cause){setReportsError(cause.message||'The reports queue is unavailable.');}finally{setReportsBusy(false);}}
  useEffect(()=>{loadStats();},[]);
  useEffect(()=>{if(tab==='reports')loadReports();},[tab]);
  async function dismissReport(id){setReportBusyId(id);setReportsError('');try{await api(`/api/admin/reports/${encodeURIComponent(id)}/dismiss`,{method:'POST'});setReports(rows=>rows.filter(row=>row.id!==id));setMessageReports(rows=>rows.filter(row=>row.id!==id));setTalkReports(rows=>rows.filter(row=>row.id!==id));await loadStats();}catch(cause){setReportsError(cause.message||'The report could not be dismissed.');}finally{setReportBusyId('');}}
  async function hideMessage(id){setReportBusyId(id);setReportsError('');try{await api(`/api/admin/messages/${encodeURIComponent(id)}/hide`,{method:'POST'});setMessageReports(rows=>rows.filter(row=>row.messageId!==id));await loadStats();}catch(cause){setReportsError(cause.message||'The comment could not be hidden.');}finally{setReportBusyId('');}}
  async function keepMessage(id){setReportBusyId(id);setReportsError('');try{await api(`/api/admin/messages/${encodeURIComponent(id)}/keep`,{method:'POST'});setMessageReports(rows=>rows.filter(row=>row.messageId!==id));await loadStats();}catch(cause){setReportsError(cause.message||'The comment could not be kept.');}finally{setReportBusyId('');}}
  async function closeTalk(id){setReportBusyId(id);setReportsError('');try{await api(`/api/admin/conversations/${encodeURIComponent(id)}/close`,{method:'POST'});setTalkReports(rows=>rows.filter(row=>row.conversationId!==id));await loadStats();}catch(cause){setReportsError(cause.message||'The conversation could not be closed.');}finally{setReportBusyId('');}}
  async function hidePost(postId){if(!hideNote.trim())return;setReportBusyId(postId);setReportsError('');try{await api(`/api/admin/posts/${encodeURIComponent(postId)}/hide`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({note:hideNote})});setReports(rows=>rows.filter(row=>row.postId!==postId));setHideTarget('');setHideNote('');await loadStats();}catch(cause){setReportsError(cause.message||'The post could not be hidden.');}finally{setReportBusyId('');}}
  async function sendTestAlert(){setNotifyBusy(true);setNotifyStatus('');try{const result=await api('/api/admin/notify-test',{method:'POST'});setNotifyStatus(result.configured?'Sent':'Email alerts are not configured');}catch{setNotifyStatus('Email alert test could not be sent.');}finally{setNotifyBusy(false);}}
  return <main className="admin-main">
    <header className="admin-head">
      <p className="eyebrow">Moderation</p>
      <h1>Admin review</h1>
      <p className="muted">Review first posts before they become public.</p>
      <div className="admin-actions"><button type="button" className="secondary" disabled={notifyBusy} onClick={sendTestAlert}>{notifyBusy?'Sending…':'Send me a test email'}</button>{notifyStatus&&<span role="status">{notifyStatus}</span>}</div>
    </header>
    <section className="admin-stats" aria-label="Platform numbers">
      {stats ? [['Accounts',stats.accounts],['Completed profiles',stats.profilesCompleted],['Public posts',stats.publicPosts],['Pending first posts',stats.pendingFirstPosts],['Open reports',stats.openReports]].map(([label,value])=><article className="admin-stat" key={label}><b>{value}</b><span>{label}</span></article>) : <p className="muted" role={statsError?'alert':'status'}>{statsError||'Loading platform numbers…'}</p>}
    </section>
    {stats?.traffic && <section className="admin-traffic" aria-labelledby="admin-traffic-title">
      <h2 id="admin-traffic-title">Where visitors come from (last {stats.traffic.days} days)</h2>
      {!stats.traffic.stored && <p className="muted">Counts since the last server restart only: apply the analytics migration to keep them.</p>}
      {stats.traffic.sources.length ? <table><thead><tr><th scope="col">Source</th><th scope="col">Visits</th><th scope="col">Page views</th><th scope="col">Sign-ups</th></tr></thead>
        <tbody>{stats.traffic.sources.map(row=><tr key={row.source}><th scope="row">{row.source}</th><td>{row.visits}</td><td>{row.views}</td><td>{row.signups}</td></tr>)}</tbody></table> : <p className="muted">No visits counted yet.</p>}
    </section>}
    <div className="admin-tabs" role="tablist" aria-label="Moderation queues">
      <button type="button" role="tab" aria-selected={tab==='posts'} onClick={()=>setTab('posts')}>First posts</button>
      <button type="button" role="tab" aria-selected={tab==='reports'} onClick={()=>setTab('reports')}>Reports</button>
      <button type="button" role="tab" aria-selected={tab==='checked'} onClick={()=>setTab('checked')}>Translations</button>
    </div>
    {tab==='checked' && <AdminChecked/>}
    {tab==='reports' && <section className="admin-report-queue" aria-label="Open reports">
      {reportsError && <section className="panel" role="alert"><p>{reportsError}</p><button type="button" className="secondary" onClick={loadReports}>Try again</button></section>}
      {reportsBusy && <p role="status">Loading reports…</p>}
      {!reportsBusy&&!reportsError&&!reports.length&&!messageReports.length&&!talkReports.length&&<p className="admin-empty">No open reports.</p>}
      {!reportsBusy&&!reportsError&&reports.length>0&&<ul className="admin-post-list">{reports.map(report=>{
        const busy=reportBusyId===report.id||reportBusyId===report.postId;
        return <li key={report.id}><article className="admin-post admin-report">
          <div className="admin-post-heading"><div><h2><a href={`/stories/${encodeURIComponent(report.postId)}`}>{report.postTitle}</a></h2><p>{report.reportCount} open report{report.reportCount===1?'':'s'} for this post</p></div><time dateTime={report.created_at}>{dateLabel(report.created_at)}</time></div>
          <p><b>Reason:</b> {({wrong_or_harmful_information:'Wrong or harmful information',disrespectful:'Disrespectful',sacred_or_restricted:'Sacred or restricted knowledge',privacy:'Private information',spam:'Spam',other:'Other'})[report.reason]||report.reason}</p>
          {report.details&&<p className="admin-report-details"><b>Details:</b> {report.details}</p>}
          <div className="admin-actions"><button type="button" className="danger" disabled={!!reportBusyId} onClick={()=>{setHideTarget(report.postId);setHideNote('');}}>Hide post</button><button type="button" className="secondary" disabled={!!reportBusyId} onClick={()=>dismissReport(report.id)}>{busy?'Working…':'Dismiss'}</button></div>
          {hideTarget===report.postId&&<div className="admin-confirm" role="alertdialog" aria-label="Hide reported post"><label>Short moderator note<input value={hideNote} maxLength={240} onChange={event=>setHideNote(event.target.value)}/></label><div className="admin-actions"><button type="button" className="secondary" disabled={!!reportBusyId} onClick={()=>setHideTarget('')}>Cancel</button><button type="button" className="danger" disabled={!hideNote.trim()||!!reportBusyId} onClick={()=>hidePost(report.postId)}>{busy?'Hiding…':'Confirm hide'}</button></div></div>}
        </article></li>;
      })}</ul>}
      {!reportsBusy&&messageReports.length>0&&<><h2>Reported comments</h2><ul className="admin-post-list">{messageReports.map(report=><li key={report.id}><article className="admin-post admin-report">
        <div className="admin-post-heading"><div><h3><a href={`/stories/${encodeURIComponent(report.storyId)}`}>Open the story</a></h3><p>Written by {report.name||'Community member'}</p>{report.hidden&&<p><b>Hidden now: three people reported it. You decide.</b></p>}</div><time dateTime={report.at||undefined}>{dateLabel(report.at)}</time></div>
        <p dir="auto">{report.text}</p>
        <p><b>Reason:</b> {report.reason}</p>
        {report.details&&<p className="admin-report-details"><b>Details:</b> {report.details}</p>}
        <div className="admin-actions"><button type="button" className="danger" disabled={!!reportBusyId} onClick={()=>hideMessage(report.messageId)}>Hide comment</button><button type="button" className="secondary" disabled={!!reportBusyId} onClick={()=>keepMessage(report.messageId)}>Keep comment</button></div>
      </article></li>)}</ul></>}
      {!reportsBusy&&talkReports.length>0&&<><h2>Reported conversations</h2><p className="muted">You can read a conversation only while a report about it is open.</p><ul className="admin-post-list">{talkReports.map(report=><li key={report.id}><article className="admin-post admin-report">
        <div className="admin-post-heading"><div><h3>{report.asker||'Community member'} and {report.owner||'Community member'}</h3><p>Reported by {report.reporter||'Community member'}</p></div><time dateTime={report.at||undefined}>{dateLabel(report.at)}</time></div>
        <p><b>Reason:</b> {report.reason}</p>
        {report.details&&<p className="admin-report-details"><b>Details:</b> {report.details}</p>}
        <details><summary>Read the conversation ({report.messages.length})</summary><ol className="admin-talk">{report.messages.map(message=><li key={message.id}><b>{(message.by==='asker'?report.asker:report.owner)||'Community member'}</b> <time dateTime={message.at}>{dateLabel(message.at)}</time><p dir="auto">{message.text}</p></li>)}</ol></details>
        <div className="admin-actions"><button type="button" className="danger" disabled={!!reportBusyId} onClick={()=>closeTalk(report.conversationId)}>Close conversation</button><button type="button" className="secondary" disabled={!!reportBusyId} onClick={()=>dismissReport(report.id)}>Dismiss</button></div>
      </article></li>)}</ul></>}
    </section>}
    {tab==='posts'&&<>
    {error && <section className="panel" role="alert"><p>{error}</p><button type="button" className="secondary" onClick={onRetry}>Try again</button></section>}
    {!error && posts.length === 0 && <p className="admin-empty">No posts are waiting for review.</p>}
    {posts.length > 0 && <ul className="admin-post-list">{posts.map(post => {
      const busy = busyId === post.id;
      return <li key={post.id}><article className="admin-post">
        <div className="admin-post-heading">
          <div><h2>{post.title || 'Untitled post'}</h2><p>{post.originalLanguage || 'Language not set'}{post.region ? ` · ${post.region}` : ''}</p></div>
          <time dateTime={post.createdAt || undefined}>{dateLabel(post.createdAt)}</time>
        </div>
        <p className="admin-excerpt">{excerpt(post.text)}</p>
        {post.keeps?.length > 0 && <div className="admin-keeps"><b>Words the author keeps</b><ul>{post.keeps.map(keep => <li key={keep.term}>{keep.term}{keep.note && `: ${keep.note}`}</li>)}</ul></div>}
        {post.keepsUnavailable && <p className="muted">The words this author keeps could not be loaded.</p>}
        {post.images?.length > 0 && <ul className="admin-photos" aria-label="Post photos">{post.images.map(image => <li key={image.id}>
          <PostImage image={image} story={post} className="admin-post-image"/>
          <small>{image.credit || 'Photo credit unavailable'}</small>
        </li>)}</ul>}
        <div className="admin-actions">
          <button type="button" className="primary" disabled={busy} onClick={() => setConfirmation({ id: post.id, action: 'approve' })}>Approve and publish</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => setConfirmation({ id: post.id, action: 'keep-private' })}>Keep private</button>
        </div>
        {confirmation?.id === post.id && <div className="admin-confirm" role="alertdialog" aria-label="Confirm moderation action">
          <p>{confirmation.action === 'approve' ? 'Publish this post now?' : 'Keep this post private and remove it from the review queue?'}</p>
          <div className="admin-actions">
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</button>
            <button type="button" className="primary" disabled={busy} onClick={async () => { await onAction(post.id, confirmation.action); setConfirmation(null); }}>{confirmation.action === 'approve' ? 'Confirm publish' : 'Confirm keep private'}</button>
          </div>
        </div>}
      </article></li>;
    })}</ul>}
    </>}
  </main>;
}
