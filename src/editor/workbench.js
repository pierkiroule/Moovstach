// The creative journey has two explicit stages. Internal tools may temporarily
// use the animation engine (e.g. live cutting), without changing the stage.
export function workbenchState({phase='compose',workshop='compose',tool='record',navigating=false,selected=false,children=false,empty=false}={}){
  const active=navigating?'navigate':workshop==='cut'?'source':workshop==='animate'?tool:null;
  const idle=!active;
  const hints={
    navigate:'Drag or pinch to frame.',source:'Trace the area, then confirm.',
    subclip:'Trace part of the object, then release.',record:'Move the object or its handles. Release to loop.',
    erase:'Erase the area with your finger.',flow:'Draw a flow with your finger.',
    typo:'Place the text on the photo.',frames:'Set frames for your journey.'
  };
  return {
    active,idle,
    canCut:idle&&['compose','animate'].includes(phase)&&selected,
    canRecord:idle&&phase==='animate'&&selected,
    canStash:idle&&selected,
    canEnter:idle&&selected&&children,
    canMore:idle&&selected,
    hint:active?(active==='source'&&empty?'Open Library and choose a photo.':hints[active]):empty?'Open Library and add a fragment.':selected?
      (phase==='compose'?'Drag, pinch or rotate the object.':'Touch to freeze. Drag or use handles to loop.'):
      (phase==='compose'?'Tap an object to edit it.':'Tap an object to freeze, drag to animate.'),
  };
}

// Contextual default; the Library remains one destination with explicit tabs.
export function libraryDestination(phase){
  return phase==='mount'?{mode:'scene',tab:'scenes'}:{mode:'matter',tab:phase==='cut'?'sources':'fragments'};
}
