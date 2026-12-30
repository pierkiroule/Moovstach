import {createDocument,createProject} from '../core/index.js';
import {assetRecord} from '../renderer/assets.js';
import {encodeMedia,decodeMedia} from '../storage/codec.js';
import {mediaStore,projectStore} from '../storage/database.js';

export function kitDocument({ids,assets,materialStyle,symbols}){
  const reserve=ids.filter(id=>['photo','symbol'].includes(assets.get(id)?.matter?.kind));
  return createDocument({project:createProject([],4000),assets:reserve.map(id=>assetRecord(assets.get(id))),reserve,materialStyle,symbols});
}
export async function saveKit({name,ids,assets,materialStyle,symbols}){
  const document=kitDocument({ids,assets,materialStyle,symbols});
  const stored=await encodeMedia(document,assets,blob=>mediaStore.put(blob));
  return projectStore.save({id:crypto.randomUUID(),name,document:stored,kind:'reserve'});
}
export async function loadKit(id,assets){
  const record=await projectStore.get(id);
  if(!record||record.kind!=='reserve')throw new Error('Réserve introuvable.');
  // Reusing the same source identity permits fragments in the current scene to
  // keep their textures without reallocating them.
  const doc=record.document,missing={...doc,assets:doc.assets.filter(a=>!assets.get(a.id))};
  await decodeMedia(missing,mediaId=>mediaStore.get(mediaId),assets);
  return doc;
}
