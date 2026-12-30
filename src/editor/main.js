import {createClip,createProject,LoopClock,identity,wrap} from '../core/index.js';
import {ImageAssets} from '../renderer/assets.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE,toLocal} from '../renderer/geometry.js';
import {movePivot} from './transforms.js';
import {makeMaterial,selectionPolygon} from '../mosh/material.js';
import {recordTracks,touchTransform} from '../mosh/loop-record.js';

const $=id=>document.getElementById(id);
const assets=new ImageAssets(),renderer=new MoovRenderer(assets);
const project=createProject([],4000),clock=new LoopClock(project.durationMs),effects=new Map();
let selected=null,tool='lasso',gesture=null,pending=false;
const message=text=>{$('status').textContent=text;};
const walk=(clips=project.roots,depth=0)=>clips.flatMap(clip=>[{clip,clips,depth},...walk(clip.children,depth+1)]);
const selection=()=>walk().find(x=>x.clip.id===selected);
const selectedFrame=()=>renderer.frames.find(f=>f.id===selected);
const effect=()=>effects.get(selected)??{mode:3,intensity:.65};
const render=(now=performance.now())=>renderer.render(project,clock.phase(now),selected,effects,gesture?.kind==='lasso'?gesture.points:[]);
const hints={lasso:'Entourez une zone ou touchez-la pour la modeler.',record:'Glissez avec un doigt. Pincez ou tournez avec deux. Relâchez : la boucle se crée.',pivot:'Touchez le nouveau pivot du fragment fixe.'};

function refresh(){
  $('empty').hidden=project.roots.length>0;
  $('clips').replaceChildren();
  for(const {clip,depth} of walk().reverse()){
    const b=document.createElement('button');
    b.textContent=(clip.tracks.length?'↻ ':'')+clip.name;b.title=clip.name;
    b.style.paddingLeft=(12+depth*14)+'px';b.setAttribute('aria-pressed',String(clip.id===selected));
    b.onclick=()=>{if(gesture)return;selected=clip.id;refresh();render();};
    $('clips').append(b);
  }
  const item=selection(),i=item?.clips.indexOf(item.clip)??-1,material=assets.get(item?.clip.assetId)?.material;
  $('up').disabled=i<0||i===item.clips.length-1;
  $('down').disabled=i<=0;$('remove').disabled=!item;
  $('reset-loop').disabled=!item?.clip.tracks.length;
  $('fx').hidden=!material;$('intensity').value=Math.round(effect().intensity*100);$('style').value=effect().mode;
  $('hint').textContent=hints[tool];
  for(const b of document.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
}
function setTool(next){if(!gesture){tool=next;message('');refresh();}}
function reorder(delta){
  if(gesture)return;
  const item=selection();if(!item)return;
  const {clips,clip}=item,i=clips.indexOf(clip),j=i+delta;
  if(j<0||j>=clips.length)return;
  [clips[i],clips[j]]=[clips[j],clips[i]];refresh();render();
}
function removeSelected(){
  if(gesture)return;
  const item=selection();if(!item)return;
  const removed=walk([item.clip]),ids=new Set(removed.map(x=>x.clip.assetId));
  item.clips.splice(item.clips.indexOf(item.clip),1);
  for(const {clip} of removed)effects.delete(clip.id);
  const kept=walk();selected=kept.at(-1)?.clip.id??null;
  refresh();render();
  for(const id of ids)if(!kept.some(x=>x.clip.assetId===id))assets.remove(id);
}
async function importFiles(files){
  if(pending||gesture)return;
  pending=true;message('Import…');
  const errors=[];
  for(const file of files)try{
    const asset=await assets.import(file),scale=Math.min(560/asset.width,370/asset.height);
    const clip=createClip({id:crypto.randomUUID(),assetId:asset.id,name:asset.name,
      transform:{x:SCENE.width/2,y:SCENE.height/2,scaleX:scale,scaleY:scale}});
    project.roots.push(clip);selected=clip.id;
  }catch(e){errors.push(file.name+' : '+e.message);}
  pending=false;tool='lasso';refresh();render();message(errors.join(' · '));
}
function createSelection(g){
  const {frame}=g,asset=assets.get(frame.clip.assetId);
  const local=g.points.map(p=>toLocal(frame.world,p)).filter(Boolean);
  if(!local.length)return;
  const poly=selectionPolygon(local,Math.min(asset.width,asset.height)*.14);
  const data=makeMaterial(asset,poly),fragment=assets.addMaterial(data,'Matière '+(walk().length),asset.original);
  const clip=createClip({id:crypto.randomUUID(),assetId:fragment.id,name:fragment.name,transform:data.rest});
  frame.clip.children.push(clip);selected=clip.id;effects.set(clip.id,{mode:3,intensity:.65});
  tool='record';refresh();render();message('Matière prête. Animez-la avec les doigts.');
}
function parentWorld(frame){return renderer.frames.find(f=>f.id===frame.parentId)?.world??identity();}
function updateRecord(g,force=false){
  const frame=renderer.frames.find(f=>f.id===g.clip.id);
  if(!frame)return;
  const points=[...g.pointers.values()].map(p=>toLocal(parentWorld(frame),p)).filter(Boolean);
  if(points.length!==g.initial.length||!points.length)return;
  const transform=touchTransform(g.base,g.initial,points,g.elastic);
  g.clip.transform=transform;
  const time=Math.min(60000,performance.now()-g.start);
  if(time>g.samples.at(-1).time&&(force||time-g.samples.at(-1).time>=16)){
    g.samples.push({time,transform:{...transform}});
  }
  render();
}
function rebase(g){
  const frame=renderer.frames.find(f=>f.id===g.clip.id);
  g.base={...g.clip.transform};
  g.initial=[...g.pointers.values()].map(p=>toLocal(parentWorld(frame),p)).filter(Boolean);
}
function finishRecord(g){
  const changed=g.samples.some(s=>Object.keys(s.transform).some(k=>Math.abs(s.transform[k]-g.samples[0].transform[k])>.001));
  if(!changed){
    g.clip.transform=g.oldTransform;g.clip.tracks=g.oldTracks;message('Enregistrez un mouvement pour créer la boucle.');return;
  }
  g.clip.transform={...g.samples[0].transform};
  const phase=clock.phase(performance.now());
  const tracks=recordTracks(g.samples,project.durationMs,phase);
  // Start playback from the released pose, then close smoothly; other clips keep playing.
  for(const track of tracks)track.offset=wrap(track.keys.at(-1).phase-phase*track.cycles);
  g.clip.tracks=tracks;
  if(!clock.playing){clock.play(performance.now());$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  message('Boucle créée · '+tracks[0].cycles+' cycle(s) par scène.');
}
async function start(){
  const host=$('stage');await renderer.mount(host);
  new ResizeObserver(()=>{renderer.resize(host.clientWidth,host.clientHeight);render();}).observe(host);
  const canvas=renderer.canvas;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||pending)return;
    const point=renderer.scenePoint(e);
    if(gesture){
      if(gesture.kind==='record'&&gesture.pointers.size<2&&!gesture.pointers.has(e.pointerId)){
        gesture.pointers.set(e.pointerId,point);rebase(gesture);canvas.setPointerCapture(e.pointerId);
      }return;
    }
    const picked=renderer.pick(point);
    if(tool==='lasso'){
      if(!picked)return;
      selected=picked.id;gesture={kind:'lasso',id:e.pointerId,frame:picked,points:[point]};
    }else if(tool==='pivot'){
      const frame=selectedFrame();if(!frame||frame.clip.tracks.length){message('Effacez la boucle avant de déplacer le pivot.');return;}
      const target=toLocal(frame.world,point);if(!target)return;
      const next=movePivot(frame.clip,target);frame.clip.pivot=next.pivot;frame.clip.transform=next.transform;render();return;
    }else{
      // Record the touched matter, not the entire scene.
      const frame=selectedFrame()??picked;if(!frame)return;
      selected=frame.id;
      const clip=frame.clip,oldTracks=clip.tracks,oldTransform=clip.transform;
      clip.transform={...frame.transform};clip.tracks=[];
      gesture={kind:'record',clip,oldTracks,oldTransform,pointers:new Map([[e.pointerId,point]]),
        elastic:[1,2].includes(effect().mode),start:performance.now(),samples:[{time:0,transform:{...clip.transform}}]};
      rebase(gesture);$('rec').classList.add('recording');message('Enregistrement…');
    }
    canvas.setPointerCapture(e.pointerId);refresh();render();
  });
  canvas.addEventListener('pointermove',e=>{
    const g=gesture;if(!g)return;const point=renderer.scenePoint(e);
    if(g.kind==='lasso'&&g.id===e.pointerId){
      if(g.points.length<2000&&Math.hypot(point.x-g.points.at(-1).x,point.y-g.points.at(-1).y)>1)g.points.push(point);
      render();
    }else if(g.kind==='record'&&g.pointers.has(e.pointerId)){
      g.pointers.set(e.pointerId,point);updateRecord(g);
    }
  });
  canvas.addEventListener('pointerup',e=>{
    const g=gesture;if(!g)return;
    if(g.kind==='lasso'&&g.id===e.pointerId){
      g.points.push(renderer.scenePoint(e));gesture=null;
      try{createSelection(g);}catch(err){message(err.message);refresh();render();}
    }else if(g.kind==='record'&&g.pointers.has(e.pointerId)){
      g.pointers.set(e.pointerId,renderer.scenePoint(e));updateRecord(g,true);
      g.pointers.delete(e.pointerId);
      if(g.pointers.size){rebase(g);return;}
      gesture=null;$('rec').classList.remove('recording');finishRecord(g);refresh();render();
    }
  });
  const cancel=e=>{
    const g=gesture;if(!g)return;
    if(g.kind==='lasso'&&g.id===e.pointerId)gesture=null;
    else if(g.kind==='record'&&g.pointers.has(e.pointerId)){
      g.clip.transform=g.oldTransform;g.clip.tracks=g.oldTracks;gesture=null;$('rec').classList.remove('recording');
    }else return;
    message('Geste annulé.');refresh();render();
  };
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
  $('import').onchange=e=>{const files=[...e.target.files];e.target.value='';importFiles(files);};
  host.addEventListener('dragover',e=>e.preventDefault());host.addEventListener('drop',e=>{e.preventDefault();importFiles([...e.dataTransfer.files]);});
  for(const b of document.querySelectorAll('[data-tool]'))b.onclick=()=>setTool(b.dataset.tool);
  $('up').onclick=()=>reorder(1);$('down').onclick=()=>reorder(-1);$('remove').onclick=removeSelected;
  $('reset-loop').onclick=()=>{
    if(gesture)return;const clip=selection()?.clip;if(!clip)return;
    clip.tracks=[];
    const rest=assets.get(clip.assetId)?.material?.rest;
    if(rest){clip.transform={...rest};clip.pivot={x:0,y:0};}
    refresh();render();message('Boucle effacée.');
  };
  $('style').onchange=e=>{if(selected)effects.set(selected,{...effect(),mode:Number(e.target.value)});render();};
  $('intensity').oninput=e=>{if(selected)effects.set(selected,{...effect(),intensity:Number(e.target.value)/100});render();};
  $('play').onclick=()=>{
    if(clock.playing){clock.pause(performance.now());$('play').textContent='▶';$('play').ariaLabel='Lire';}
    else{clock.play(performance.now());$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  };
  $('duration').onchange=e=>{
    const secs=Number(e.target.value);if(gesture||!Number.isFinite(secs)||secs<1||secs>60){e.target.value=project.durationMs/1000;return;}
    project.durationMs=secs*1000;clock.setDuration(project.durationMs,performance.now());
  };
  clock.play(performance.now());refresh();
  const tick=now=>{
    render(now);const phase=clock.phase(now);$('bar').style.width=phase*100+'%';$('progress').setAttribute('aria-valuenow',String(Math.floor(phase*100)));
    requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
}
start().catch(e=>{message('Rendu indisponible : '+e.message);$('empty').querySelector('span').textContent='WebGL est nécessaire pour modeler la photo.';});
