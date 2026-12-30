// Only formats the browser really offers are announced. No silent fallback
// is presented as a working export.
const CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
];

export function recordingSupport() {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof HTMLCanvasElement?.prototype?.captureStream !== 'function') return null;
  return CANDIDATES.find(type => MediaRecorder.isTypeSupported(type)) ?? null;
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
export function recordLoop({canvas, audioStream, durationMs, fps = 30, onProgress, signal}) {
  const type = recordingSupport();
  if (!type) return Promise.reject(new Error('Ce navigateur ne peut pas enregistrer de vidéo.'));
  if (!(durationMs > 0)) return Promise.reject(new RangeError('Durée de boucle invalide.'));
  const stream = canvas.captureStream(fps);
  for (const track of audioStream?.getAudioTracks() ?? []) stream.addTrack(track);
  const chunks = [];
  const recorder = new MediaRecorder(stream, {mimeType: type, videoBitsPerSecond: 6_000_000});
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  return new Promise((resolve, reject) => {
    let aborted = false, timer = null;
    const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    const tick = setInterval(() => onProgress?.(Math.min(1, (Date.now() - started) / durationMs)), 200);
    const started = Date.now();
    signal?.addEventListener('abort', () => { aborted = true; stop(); }, {once: true});
    recorder.onerror = event => {
      clearInterval(tick);
      for (const track of stream.getVideoTracks()) track.stop();
      reject(event.error ?? new Error('Enregistrement interrompu.'));
    };
    recorder.onstop = () => {
      clearInterval(tick);
      for (const track of stream.getVideoTracks()) track.stop();
      onProgress?.(1);
      if (aborted) reject(new DOMException('Enregistrement annulé.', 'AbortError'));
      else if (!chunks.length) reject(new Error('Aucune image enregistrée.'));
      else resolve({blob: new Blob(chunks, {type}), type, extension: recordingExtension(type)});
    };
    recorder.start(250);
    timer = setTimeout(stop, durationMs + 180);
    signal?.addEventListener('abort', () => clearTimeout(timer), {once: true});
  });
}

export function timestamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
