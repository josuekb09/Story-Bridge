import { say } from '../lib/say.js';
import { useEffect, useState } from 'react';

export default function UnsavedAudioPreview({ file, fileKind }) {
  const [src, setSrc] = useState('');
  useEffect(()=>{
    if(!file){setSrc('');return undefined;}
    const url=URL.createObjectURL(file);setSrc(url);
    return()=>URL.revokeObjectURL(url);
  },[file]);
  if(!file)return null;
  return <div className="unsaved-audio-review"><p role="status">{fileKind==='recording'?say('Recording captured. Not saved yet.'):say('Audio file selected. Not saved yet.')}</p><audio aria-label={say('Preview of unsaved audio')} controls src={src||undefined} preload="metadata">{say('Audio playback is unavailable.')}</audio></div>;
}
