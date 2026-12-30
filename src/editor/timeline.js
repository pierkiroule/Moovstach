// Timeline rows represent independent root collages. Nested pieces keep their
// own loops, but the parent collage owns the row at this level.
export function timelineRows(roots,shapes=new Map()){
  const animated=clip=>Boolean(clip.tracks.length||shapes.get(clip.id)?.keys?.length||clip.children.some(animated));
  return [...roots].reverse().map(clip=>({id:clip.id,name:clip.name,animated:animated(clip),children:clip.children.length}));
}
