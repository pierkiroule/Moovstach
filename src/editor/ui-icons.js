// A single icon vocabulary, shared by the welcome guide and the workbench.
// All shapes are local, 24 × 24, monochrome and inherit the button colour.
export const ICONS=Object.freeze({
  spark:'<path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2ZM20 16v6m-3-3h6"/>',
  text:'<path d="M4 5h16M12 5v15M8 20h8"/>',
  images:'<rect x="3" y="5" width="15" height="15" rx="3"/><path d="M7 5V3h12a2 2 0 0 1 2 2v12M3 16l5-5 4 4 3-3 3 3"/><circle cx="13" cy="9" r="1"/>',
  cut:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.2 8.2 20 20M8.2 15.8 20 4M14 14l-2-2"/>',
  compose:'<rect x="3" y="3" width="12" height="12" rx="2"/><path d="M15 9h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-4"/>',
  animate:'<path d="M20 9a8 8 0 1 0 0 6M20 4v5h-5"/><path d="m10 9 5 3-5 3z"/>',
  mount:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4M7 12h10"/>',
  export:'<path d="M12 16V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/>',
  reserve:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 10v9M15 10v9"/>',
  record:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  new:'<path d="M12 5v14M5 12h14"/>',
  save:'<path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v6h10V3M7 21v-7h10v7"/>',
  tools:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="white"/><circle cx="15" cy="17" r="2.5" fill="white"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  play:'<path d="m8 5 12 7-12 7V5Z"/>',
  pause:'<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  more:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  undo:'<path d="M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6"/>',
  redo:'<path d="m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6"/>',
  expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  collapse:'<path d="M3 9h6V3m12 6h-6V3M9 21v-6H3m12 6v-6h6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1.2-1 2.2m0 3h.01"/>',
  enter:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 12h10m-4-4 4 4-4 4"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1.5 1.5 0 0 1 1-2.8h2.5A3.5 3.5 0 0 0 21 11a9 9 0 0 0-9-8Z"/><path d="M7.5 10h.01M10 6.5h.01M15 7h.01M18 10h.01" stroke-width="3"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>'
});

export const GUIDE=Object.freeze([
  {id:'cut',label:'Cut',text:'Choose an image. Trace a shape or use a stencil. Confirm to keep the fragment automatically, then cut again.',fr:'Choisis une image. Trace une forme ou utilise un emporte-pièce. Valide pour conserver automatiquement le fragment, puis découpe à nouveau.'},
  {id:'compose',label:'Stick',text:'Drag fragments from your library. Move, resize and rotate. Hold a piece for quick actions.',fr:'Glisse tes fragments depuis la bibliothèque. Déplace, redimensionne et tourne. Maintiens une pièce pour les actions rapides.'},
  {id:'animate',label:'Loop',text:'Tap to freeze an object; drag or use its handles and release to loop.',fr:'Touche une pièce pour figer la scène, manipule-la puis relâche pour créer sa boucle.'},
  {id:'export',label:'Export',text:'Sequence your automatically saved scenes, add titles, Morph transitions and sound, then export.',fr:'Assemble tes scènes sauvegardées automatiquement, ajoute textes, transitions Morph et son, puis exporte.'},
  {id:'reserve',label:'Library',text:'Swipe up on the bottom handle to find your materials. Swipe across the top steps to navigate.',fr:'Glisse la poignée du bas vers le haut pour retrouver tes matériaux. Balaye les étapes du haut pour naviguer.'},
  {id:'new',label:'New scene',text:'Start another collage. Your scenes, cuts and library are saved automatically on this device.',fr:'Commence un autre collage. Scènes, découpes et bibliothèque sont sauvegardées automatiquement sur cet appareil.'}
]);

export function iconMarkup(name){
  if(!Object.hasOwn(ICONS,name))return '';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>';
}
export function setControlIcon(button,name,label){
  if(!button||!Object.hasOwn(ICONS,name))return;
  if(label&&button.getAttribute('aria-label')!==label){button.setAttribute('aria-label',label);button.title=label;}
  if(button.dataset.icon===name&&button.style.getPropertyValue('--ui-icon'))return;
  button.dataset.icon=name;
  // Mask pseudo-element remains intact when the existing motor updates textContent.
  const svg=iconMarkup(name).replaceAll('currentColor','black');
  button.style.setProperty('--ui-icon','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")');
}
