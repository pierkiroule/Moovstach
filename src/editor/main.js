import {createClip,createProject,LoopClock,identity} from '../core/index.js';
import {ImageAssets} from '../renderer/assets.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE} from '../renderer/geometry.js';
import {beginTransform,updateTransform} from './transforms.js';

const $=id=>document.getElementById(id);
const assets=new ImageAssets(), renderer=new MoovRenderer(assets);
const project=createProject(), clock=new LoopClock(project.durationMs);
let selected=null, tool='move', gesture=null, pending=false;
const message=text=>{$('status').textContent=text;};
const hints={move:'Touchez une image et faites-la glisser.',pivot:'Touchez un endroit pour déplacer le pivot, même hors de l’image.',rotate:'Glissez autour du pivot pour tourner.',scale:'Éloignez ou rapprochez le doigt du pivot pour redimensionner.'};
const selection=()=>project.roots.find(c=>c.id===selected);
const render=()=>renderer.render(project,clock.phase(performance.now()),selected);

function refresh(){
  $('empty').hidden=project.roots.length>0;
  $('clips').replaceChildren();
  for(const clip of [...project.roots].reverse()){
    const b=document.createElement('button');
    b.textContent=clip.name;b.title=clip.name;b.setAttribute('aria-pressed',String(clip.id===selected));
    b.onclick=()=>{selected=clip.id;refresh();render();};
    $('clips').append(b);
  }
  const i=project.roots.findIndex(c=>c.id===selected);
  $('up').disabled=i<0||i===project.roots.length-1;
  $('down').disabled=i<=0;
  $('duplicate').disabled=i<0;$('remove').disabled=i<0;
}
function setTool(next){
  tool=next;
  for(const button of document.querySelectorAll('[data-tool]'))button.setAttribute('aria-pressed',String(button.dataset.tool===tool));
  $('hint').textContent=hints[tool];
}
async function importFiles(files){
  if(pending)return;
  pending=true;message('Import en cours…');
  const errors=[];
  for(const file of files){
    try{
      const asset=await assets.import(file);
      const offset=(project.roots.length%6)*12;
      const clip=createClip({id:crypto.randomUUID(),assetId:asset.id,name:asset.name,
        transform:{x:SCENE.width/2+offset,y:SCENE.height/2+offset}});
      project.roots.push(clip);selected=clip.id;
    }catch(error){errors.push(file.name+' : '+error.message);}
  }
  pending=false;refresh();render();
  message(errors.length?errors.join(' · '):'');
}
function reorder(delta){
  const i=project.roots.findIndex(c=>c.id===selected),j=i+delta;
  if(i<0||j<0||j>=project.roots.length)return;
  [project.roots[i],project.roots[j]]=[project.roots[j],project.roots[i]];
  refresh();render();
}
function cloneClip(clip){
  const copy=structuredClone(clip);
  const rename=c=>{c.id=crypto.randomUUID();c.children.forEach(rename);};rename(copy);
  copy.name+=' (copie)';copy.transform.x+=20;copy.transform.y+=20;
  return copy;
}
function referenced(id,clips=project.roots){
  return clips.some(c=>c.assetId===id||referenced(id,c.children));
}
function removeSelected(){
  const clip=selection();if(!clip)return;
  const ids=new Set();
  const collect=c=>{if(c.assetId)ids.add(c.assetId);c.children.forEach(collect);};collect(clip);
  project.roots=project.roots.filter(c=>c!==clip);selected=null;
  refresh();render();
  for(const id of ids)if(!referenced(id))assets.remove(id);
}

async function start(){
  const host=$('stage');
  await renderer.mount(host);
  const observer=new ResizeObserver(()=>{renderer.resize(host.clientWidth,host.clientHeight);render();});
  observer.observe(host);
  const canvas=renderer.canvas;
  canvas.addEventListener('pointerdown',event=>{
    if(gesture||event.button!==0)return;
    const point=renderer.scenePoint(event);
    if(tool==='move'){
      selected=renderer.pick(point)?.id??null;refresh();
    }else if(!selected){
      selected=renderer.pick(point)?.id??null;refresh();
    }
    const frame=renderer.frames.find(f=>f.id===selected);
    if(!frame)return;
    if(frame.clip.tracks.length){message('Les clips animés seront manipulables dans MoovLooper.');return;}
    const parent=renderer.frames.find(f=>f.id===frame.parentId);
    const session=beginTransform(frame,parent?.world??identity(),point,tool);
    if(!session)return;
    gesture={pointerId:event.pointerId,clip:frame.clip,session};
    canvas.setPointerCapture(event.pointerId);
    if(tool==='pivot')applyPoint(point);
  });
  const applyPoint=point=>{
    if(!gesture)return;
    const result=updateTransform(gesture.session,point);
    if(result){gesture.clip.transform=result.transform;gesture.clip.pivot=result.pivot;render();}
  };
  canvas.addEventListener('pointermove',event=>{
    if(gesture?.pointerId===event.pointerId)applyPoint(renderer.scenePoint(event));
  });
  const end=event=>{if(gesture?.pointerId===event.pointerId)gesture=null;};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
  $('import').onchange=event=>{const files=[...event.target.files];event.target.value='';importFiles(files);};
  host.addEventListener('dragover',e=>e.preventDefault());
  host.addEventListener('drop',e=>{e.preventDefault();importFiles([...e.dataTransfer.files]);});
  for(const button of document.querySelectorAll('[data-tool]'))button.onclick=()=>setTool(button.dataset.tool);
  $('up').onclick=()=>reorder(1);$('down').onclick=()=>reorder(-1);
  $('duplicate').onclick=()=>{const clip=selection();if(clip){const copy=cloneClip(clip);project.roots.push(copy);selected=copy.id;refresh();render();}};
  $('remove').onclick=removeSelected;
  $('play').onclick=()=>{
    if(clock.playing){clock.pause(performance.now());$('play').textContent='▶';$('play').ariaLabel='Lire';}
    else{clock.play(performance.now());$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  };
  $('duration').onchange=e=>{
    const secs=Number(e.target.value);
    if(!Number.isFinite(secs)||secs<1||secs>60){e.target.value=project.durationMs/1000;return;}
    project.durationMs=secs*1000;clock.setDuration(project.durationMs,performance.now());
  };
  clock.play(performance.now());refresh();
  const tick=now=>{
    const phase=clock.phase(now);
    renderer.render(project,phase,selected);
    $('bar').style.width=(phase*100)+'%';
    $('progress').setAttribute('aria-valuenow',String(Math.floor(phase*100)));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
start().catch(e=>{message('Rendu indisponible : '+e.message);$('empty').querySelector('span').textContent='Le moteur graphique n’a pas pu démarrer.';});
