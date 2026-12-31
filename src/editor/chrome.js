// A tap is selection, not manipulation. Keep the contextual controls stable
// until a piece actually moves; other gesture types are deliberate drawing.
export function gestureHidesChrome(gesture){
  return !!gesture&&(!['compose','record','background'].includes(gesture.kind)||!!gesture.moved);
}

// Resting chrome can fade, but never when validation or a tool needs attention.
export function canQuietChrome({gesture=false,pending=false,proposal=false,busy=false,drawer=false,dialog=false,activeTool=false}={}){
  return !(gesture||pending||proposal||busy||drawer||dialog||activeTool);
}

export function contextVisible({montage=false,activeTool=false,selection=false,source=false,toolsOpen=false}={}){
  return !montage&&(activeTool||selection||(source&&!toolsOpen));
}
