import {GUIDE,iconMarkup,setControlIcon} from './ui-icons.js';

const $=id=>document.getElementById(id);
export function initWelcome(){
  const dialog=$('welcome'),ring=$('guide-ring'),start=$('welcome-start');
  if(!dialog||!ring||!start)return;
  for(const control of document.querySelectorAll('button[data-icon]')){
    setControlIcon(control,control.dataset.icon,control.getAttribute('aria-label')||control.textContent.trim());
  }
  const buttons=GUIDE.map((step,index)=>{
    const button=document.createElement('button');
    button.className='guide-step';
    button.type='button';
    button.dataset.step=step.id;
    button.style.setProperty('--position',index);
    button.innerHTML='<span class="guide-icon">'+iconMarkup(step.id)+'</span><span>'+step.label+'</span>';
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>select(index);
    ring.append(button);
    return button;
  });
  function select(index){
    const step=GUIDE[index];
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    $('guide-title').textContent=step.label;
    $('guide-detail').textContent=step.text;
    $('guide-center').dataset.step=step.id;
  }
  select(0);
  let returnTo=null;
  function open(){
    if(dialog.open)return;
    returnTo=document.activeElement;
    dialog.showModal();
    start.focus({preventScroll:true});
  }
  function close(){if(dialog.open)dialog.close();}
  start.addEventListener('click',close);
  $('help-open').addEventListener('click',open);
  dialog.addEventListener('close',()=>{
    try{sessionStorage.setItem('daliloop-welcome-seen','1');}catch{}
    if(returnTo?.isConnected&&returnTo!==document.body)returnTo.focus({preventScroll:true});
    else $('phase-toggle').focus({preventScroll:true});
  });
  // Once per browser session, with the same guide always available from the workbench.
  let seen=false;
  try{seen=sessionStorage.getItem('daliloop-welcome-seen')==='1';}catch{}
  if(!seen)open();
}
