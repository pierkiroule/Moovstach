import {deserializeDocument, validateDocument} from '../core/index.js';
import {donorCanvasOf} from '../renderer/assets.js';

const IMAGE_TYPE = 'image/png';
async function masterBlob(asset){
  if(asset.masterBlob)return asset.masterBlob;
  const source=asset.matter?.catalogId&&asset.original?.type==='image/webp'?asset.original:await canvasToBlob(asset.source);
  asset.masterBlob=source;return source;
}

export function canvasToBlob(canvas, type = IMAGE_TYPE, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Encodage de l’image impossible.')), type, quality);
  });
}

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Lecture du média impossible.'));
    reader.readAsDataURL(blob);
  });
}

export function dataURLToBlob(url) {
  const comma = url.indexOf(',');
  if (comma < 0) throw new Error('Média embarqué invalide.');
  const meta = url.slice(0, comma), binary = atob(url.slice(comma + 1));
  const type = /data:([^;]+)/.exec(meta)?.[1] ?? 'application/octet-stream';
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], {type});
}

export async function blobToCanvas(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Décodage du média impossible.');
  context.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return canvas;
}

// Media pixels stay outside the document: every asset references blobs by id.
// The same document therefore feeds both IndexedDB and the portable file.
export async function encodeMedia(document, assets, write, previous = null) {
  const stored = structuredClone(document);
  const known = new Map((previous?.assets ?? []).map(record => [record.id, record]));
  for (const record of stored.assets) {
    const asset = assets.get(record.id);
    if (!asset) throw new Error('Média manquant : ' + record.name);
    const prior = known.get(record.id);
    record.mediaId = prior?.mediaId ?? await write(await masterBlob(asset), 'source');
    const donorCanvas = donorCanvasOf(asset);
    if (donorCanvas) record.donorId = prior?.donorId ?? await write(await canvasToBlob(donorCanvas), 'donor');
    else delete record.donorId;
    delete record.media;
    delete record.donor;
  }
  return validateDocument(stored);
}

export async function decodeMedia(document, read, assets) {
  for (const record of document.assets) {
    const source = record.mediaId ? await read(record.mediaId) : null;
    if (!source) throw new Error('Média introuvable : ' + record.name);
    const donor = record.donorId ? await read(record.donorId) : null;
    const asset=assets.restore(record, await blobToCanvas(source), donor ? await blobToCanvas(donor) : null);asset.masterBlob=source;
  }
  return document;
}

export function mediaIdsOf(document) {
  const ids = [];
  for (const record of document.assets ?? []) {
    if (record.mediaId) ids.push(record.mediaId);
    if (record.donorId) ids.push(record.donorId);
  }
  if (document.audio?.mediaId) ids.push(document.audio.mediaId);
  return ids;
}

// A single portable file: the document with its pixels embedded as data URLs.
export async function exportDocumentFile(document, assets, audio) {
  const portable = structuredClone(document);
  for (const record of portable.assets) {
    const asset = assets.get(record.id);
    if (!asset) throw new Error('Média manquant : ' + record.name);
    record.media = await blobToDataURL(await masterBlob(asset));
    const donorCanvas = donorCanvasOf(asset);
    if (donorCanvas) record.donor = await blobToDataURL(await canvasToBlob(donorCanvas));
    delete record.mediaId;
    delete record.donorId;
  }
  if (portable.audio && audio?.blob) portable.audio = {...portable.audio, media: await blobToDataURL(audio.blob)};
  return JSON.stringify(validateDocument(portable));
}

export async function restoreDocument(document, assets) {
  for (const record of document.assets) {
    if (!record.media) throw new Error('Média embarqué absent : ' + record.name);
    const source=dataURLToBlob(record.media),canvas = await blobToCanvas(source);
    const donor = record.donor ? await blobToCanvas(dataURLToBlob(record.donor)) : null;
    const asset=assets.restore(record, canvas, donor);asset.masterBlob=source;
  }
  return document;
}

export async function importDocumentFile(json, assets) {
  return restoreDocument(deserializeDocument(json), assets);
}
