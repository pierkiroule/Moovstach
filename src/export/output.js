// Only formats the browser really offers are announced. No silent fallback
// is presented as a working export.
const CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export function recordingSupport(format=null) {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof globalThis.HTMLCanvasElement?.prototype?.captureStream !== 'function') return null;
  return CANDIDATES.find(type => (!format||type.startsWith('video/'+format))&&MediaRecorder.isTypeSupported(type)) ?? null;
}

export function recordingExtension(type) {
  return type?.includes('mp4') ? 'mp4' : 'webm';
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  // Removing the anchor or revoking too early cancels the transfer in some
  // browsers, especially for several megabytes of video.
  setTimeout(() => link.remove(), 1500);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function downloadText(text, filename, type = 'application/json') {
  download(new Blob([text], {type}), filename);
}

// Records exactly one loop of the animated canvas, with the soundtrack when
// the engine provides one. The scene clock is driven by the caller.
export function recordLoop({canvas, audioStream, durationMs, fps = 30, onProgress, signal, format=null, onStart}) {
  const type = recordingSupport(format);
  if (!type) return Promise.reject(new Error('Ce navigateur ne peut pas enregistrer de vidéo.'));
  if (signal?.aborted) return Promise.reject(new DOMException('Enregistrement annulé.', 'AbortError'));
  if (!(durationMs > 0)) return Promise.reject(new RangeError('Durée de boucle invalide.'));
  const stream = canvas.captureStream(fps);
  for (const track of audioStream?.getAudioTracks() ?? []) stream.addTrack(track);
  const chunks = [];
  let recorder;
  try{recorder = new MediaRecorder(stream, {mimeType: type, videoBitsPerSecond: 4_000_000});}
  catch(error){for(const track of stream.getVideoTracks())track.stop();return Promise.reject(error);}
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  return new Promise((resolve, reject) => {
    let aborted = false, timer = null;
    const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    const tick = setInterval(() => onProgress?.(Math.min(1, (Date.now() - started) / durationMs)), 200);
    const started = Date.now();
    const abort = () => { aborted = true; clearTimeout(timer); stop(); };
    signal?.addEventListener('abort', abort, {once:true});
    const cleanup=()=>{clearInterval(tick);clearTimeout(timer);signal?.removeEventListener('abort',abort);for(const track of stream.getVideoTracks())track.stop();};
    recorder.onerror = event => {
      cleanup();
      reject(event.error ?? new Error('Enregistrement interrompu.'));
    };
    recorder.onstop = () => {
      cleanup();
      onProgress?.(1);
      if (aborted) reject(new DOMException('Enregistrement annulé.', 'AbortError'));
      else if (!chunks.length) reject(new Error('Aucune image enregistrée.'));
      else {const actual=recorder.mimeType||type;resolve({blob:new Blob(chunks,{type:actual}),type:actual,extension:recordingExtension(actual)});}
    };
    try{recorder.start(250);onStart?.();if(signal?.aborted)abort();else timer=setTimeout(stop,durationMs);}
    catch(error){cleanup();aborted=true;stop();reject(error);}
  });
}

export function timestamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
