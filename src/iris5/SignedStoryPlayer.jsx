export default function SignedStoryPlayer({ t, videoRef, src, expanded, setExpanded, onMetadata, onError }) {
  return <section className="iris-player" aria-label={t('iris.originalVideo')}>
    <video ref={videoRef} src={src || undefined} className="iris-video" controls muted playsInline preload="metadata" aria-label={t('iris.originalVideo')} onLoadedMetadata={onMetadata} onDurationChange={onMetadata} onError={() => onError?.('VIDEO_FORMAT')}/>
    <div className="actions"><label>{t('iris.speed')}<select defaultValue="1" onChange={event => { if (videoRef.current) videoRef.current.playbackRate = Number(event.target.value); }}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option></select></label><button type="button" className="secondary" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? t('iris.reduce') : t('iris.enlarge')}</button></div>
    <p className="muted">{t('iris.videoHelp')}</p>
  </section>;
}
