// A still first image of the storyteller's own video, made in this browser when the story is shared.
// It travels only inside the shared story's data (no address of its own), so it goes away with the story.
export async function firstFrame(src, { width = 480, max = 40000, timeout = 5000 } = {}) {
  if (!src) return null;
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = src;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(reject, timeout);
      video.addEventListener('loadeddata', () => { clearTimeout(timer); resolve(); }, { once: true });
      video.addEventListener('error', () => { clearTimeout(timer); reject(); }, { once: true });
    });
    if (!video.videoWidth) return null;
    for (const [size, quality] of [[width, .72], [320, .6], [240, .5]]) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(size, video.videoWidth); canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= max) { let text = ''; for (const byte of new Uint8Array(await blob.arrayBuffer())) text += String.fromCharCode(byte); return btoa(text); }
    }
    return null;
  } catch { return null; }
  finally { video.removeAttribute('src'); video.load(); }
}
// The reader turns the image back into a local address that lives only in this page.
export function posterUrl(base64) {
  if (!base64) return '';
  return URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], { type: 'image/jpeg' }));
}
