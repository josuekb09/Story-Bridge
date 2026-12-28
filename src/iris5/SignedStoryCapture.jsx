import { useEffect, useRef, useState } from 'react';

export default function SignedStoryCapture({ t, onFile, onError, disabled }) {
  const [recording, setRecording] = useState(false), [seconds, setSeconds] = useState(0), [opening, setOpening] = useState(false);
  const camera = useRef(null), recorder = useRef(null), preview = useRef(null), timer = useRef(null), mounted = useRef(true);
  const stopTracks = () => { camera.current?.getTracks().forEach(track => track.stop()); camera.current = null; clearInterval(timer.current); };
  useEffect(() => () => { mounted.current = false; if (recorder.current?.state === 'recording') recorder.current.stop(); stopTracks(); }, []);
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return onError('CAMERA');
    setOpening(true); onError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 25 } }, audio: false });
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
      camera.current = stream; preview.current.srcObject = stream;
      const mime = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error('FORMAT');
      const capture = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 900000 }); recorder.current = capture;
      const chunks = []; let size = 0;
      capture.ondataavailable = event => { if (event.data.size) { chunks.push(event.data); size += event.data.size; if (size > 10 * 1024 * 1024 && capture.state === 'recording') capture.stop(); } };
      capture.onstop = () => {
        stopTracks(); if (!mounted.current) return;
        setRecording(false);
        if (size > 10 * 1024 * 1024) return onError('VIDEO_SIZE');
        onFile(new File(chunks, `signed-story.${mime.includes('mp4') ? 'mp4' : 'webm'}`, { type: mime.split(';')[0] }));
      };
      capture.onerror = () => { stopTracks(); setRecording(false); onError('CAMERA'); };
      capture.start(250); setSeconds(0); setRecording(true);
      const began = performance.now();
      timer.current = setInterval(() => { const elapsed = (performance.now() - began) / 1000; setSeconds(Math.floor(elapsed)); if (elapsed >= 29 && capture.state === 'recording') capture.stop(); }, 200);
    } catch { stopTracks(); onError('CAMERA'); }
    finally { if (mounted.current) setOpening(false); }
  }
  return <section className="form" aria-labelledby="iris-add-video">
    <h2 id="iris-add-video">{t('iris.addVideo')}</h2>
    <p className="muted" id="iris-limits">{t('iris.limits')}</p>
    <label>{t('iris.chooseFile')}<input type="file" accept="video/mp4,video/webm,.mp4,.webm" disabled={disabled || recording || opening} aria-describedby="iris-limits" onChange={event => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ''; }}/></label>
    <div className="actions"><button type="button" className="secondary" disabled={disabled || recording || opening} onClick={start}>{opening ? t('iris.openingCamera') : t('iris.record')}</button>{recording && <button type="button" className="primary" onClick={() => recorder.current?.stop()}>{t('iris.stop')}</button>}</div>
    <p role="status" aria-live="polite">{recording ? `${t('iris.recording')} ${seconds} / 29 s` : t('iris.cameraLocal')}</p>
    <video ref={preview} muted autoPlay playsInline hidden={!recording} className="iris-video" aria-label={t('iris.cameraPreview')}/>
  </section>;
}
