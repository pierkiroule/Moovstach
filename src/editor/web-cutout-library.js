// A web asset is already cut. Keep it as a reusable library fragment instead
// of forcing it through another Cut step. Identity is stable across searches.
export function webFragmentId(original){
  return 'dalicut:web-fragment:'+original;
}
export async function keepWebCutout({entry,file,assets,projectStore,makeDocument,makeThumbnail,saveRecord}){
  const id=webFragmentId(entry.original),previous=await projectStore.get(id);
  if(previous&&!previous.deletedAt)return {id,added:false};
  if(previous?.deletedAt){await projectStore.restoreTrash(id);return {id,added:true};}
  const asset=await assets.import(file);
  try{
    asset.name=entry.title;
    asset.matter={kind:'photo',webSource:{provider:entry.source,page:entry.page,original:entry.original,license:entry.license,licenseUrl:entry.licenseUrl,creator:entry.creator,hash:entry.hash,verification:entry.verification||'provider-metadata'}};
    const {document,clip}=makeDocument(asset);
    await saveRecord({id,name:clip.name,kind:'matter',document,thumbnail:makeThumbnail(clip)});
    return {id,added:true};
  }finally{assets.remove(asset.id);}
}
