import {GUIDE,iconMarkup,setControlIcon} from './ui-icons.js';
const $=id=>document.getElementById(id);
export function initWelcome(){
  const dialog=$('welcome'),list=$('guide-list'),start=$('welcome-start');
  if(!dialog||!list||!start)return;
  for(const control of document.querySelectorAll('button[data-icon]')){
    setControlIcon(control,control.dataset.icon,control.getAttribute('aria-label')||control.textContent.trim());
  }
  const logo=$('logo-replay');
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const syncLogoMotion=()=>{if(logo)logo.disabled=reducedMotion.matches;};
  reducedMotion.addEventListener?.('change',syncLogoMotion);syncLogoMotion();
  function replayLogo(){
    if(!logo||reducedMotion.matches)return;
    logo.classList.remove('mark-playing');
    // Reset the animation timeline, including the detached paper fragment.
    void logo.offsetWidth;
    logo.classList.add('mark-playing');
  }
  logo?.addEventListener('click',replayLogo);
  function language(lang){
    const fr=lang==='fr';
    dialog.lang=lang;
    if(logo){logo.title=fr?'Rejouer le logo animé':'Replay logo animation';logo.setAttribute('aria-label',logo.title);}
    $('guide-en').setAttribute('aria-pressed',String(!fr));
    $('guide-fr').setAttribute('aria-pressed',String(fr));
    $('guide-heading').textContent=fr?'Guide rapide':'Quick guide';
    $('welcome-tagline').textContent=fr?'Découpe le réel. Anime l’imaginaire.':'Cut the real. Animate the imaginary.';
    $('welcome-description').textContent=fr?'Un atelier ludique de photocollage surréaliste animé.':'A playful studio for surreal photo collage and animation.';
    start.textContent=fr?'Entrer dans l’atelier →':'Start creating →';
    list.replaceChildren(...GUIDE.map((step,i)=>{
      const item=document.createElement('li');item.dataset.step=step.id;
      const number=document.createElement('span');number.className='guide-number';number.textContent=String(i+1);
      const icon=document.createElement('span');icon.className='guide-icon';icon.innerHTML=iconMarkup(step.id);
      const copy=document.createElement('div'),heading=document.createElement('strong'),text=document.createElement('p');
      heading.textContent=step.label;text.textContent=fr?step.fr:step.text;copy.append(heading,text);item.append(number,icon,copy);return item;
    }));
    try{localStorage.setItem('dalicut-guide-language',lang);}catch{}
    document.dispatchEvent(new Event('dalicut-guide-language'));
  }
  let preferred='en';try{preferred=localStorage.getItem('dalicut-guide-language')==='fr'?'fr':'en';}catch{}
  language(preferred);
  $('guide-en').onclick=()=>language('en');$('guide-fr').onclick=()=>language('fr');
  let returnTo=null;
  function open(){if(dialog.open)return;returnTo=document.activeElement;dialog.showModal();replayLogo();start.focus({preventScroll:true});}
  start.addEventListener('click',()=>dialog.close());
  $('help-open').addEventListener('click',open);
  $('phase-help')?.addEventListener('click',open);
  dialog.addEventListener('close',()=>{
    try{sessionStorage.setItem('dalicut-welcome-seen','1');}catch{}
    if(returnTo?.isConnected&&returnTo!==document.body)returnTo.focus({preventScroll:true});
    else $('phase-cut').focus({preventScroll:true});
  });
  let seen=false;try{seen=sessionStorage.getItem('dalicut-welcome-seen')==='1';}catch{}
  if(!seen)open();
}
