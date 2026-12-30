import {createClip,createProject,LoopClock,localMatrix,wrap} from '../core/index.js';
import {ImageAssets} from '../renderer/assets.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE,toLocal} from '../renderer/geometry.js';
import {makeMaterial,selectionPolygon} from '../mosh/material.js';
import {recordTimeline,timelineTracks,touchTransform,sampleShape} from '../mosh/loop-record.js';
import {pullField,fieldActive,zeroField} from '../mosh/deform.js';

const $=id=>document.getElementById(id);
const assets=new ImageAssets(),renderer=new MoovRenderer(assets);
const project=createProject([],4000),clock=new LoopClock(project.durationMs),effects=new Map(),shapes=new Map();
let selected=null,tool='lasso',gesture=null,pending=false;
const message=text=>{$('status').textContent=text;};
const walk=(clips=project.roots,depth=0)=>clips.flatMap(clip=>[{clip,clips,depth},...walk(clip.children,depth+1)]);
const selection=()=>walk().find(x=>x.clip.id===selected);
const selectedFrame=()=>renderer.frames.find(f=>f.id===selected);
const effect=()=>effects.get(selected)??{mode:3,intensity:.65};
const render=(now=performance.now())=>{
  const lasso=gesture?.kind==='lasso'?gesture.points:[];
  renderer.render(project,clock.phase(now),gesture||tool==='lasso'||!selectedFrame()?.clip.tracks.length?selected:null,effects,lasso,shapes);
};
const hints={lasso:'Entourez une zone ou touchez-la pour la modeler.',record:'Tirez la matière avec un doigt. Pincez ou tournez avec deux. Relâchez pour boucler.'};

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
  const item=selection(),i=item?.clips.indexOf(item.clip)??-1;
  $('up').disabled=i<0||i===item.clips.length-1;
  $('down').disabled=i<=0;$('remove').disabled=!item;
  $('reset-loop').disabled=!item?.clip.tracks.length;
  $('fx').hidden=!item;$('intensity').value=Math.round(effect().intensity*100);$('style').value=effect().mode;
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
  for(const {clip} of removed){effects.delete(clip.id);shapes.delete(clip.id);}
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
  const local=g.local;
  if(!local.length)return;
  const poly=selectionPolygon(local,Math.min(asset.width,asset.height)*.14);
  const data=makeMaterial(asset,poly),fragment=assets.addMaterial(data,'Matière '+(walk().length),asset.original);
  const clip=createClip({id:crypto.randomUUID(),assetId:fragment.id,name:fragment.name,transform:data.rest});
  frame.clip.children.push(clip);selected=clip.id;effects.set(clip.id,{mode:3,intensity:.65});
  tool='record';refresh();render();message('Matière prête. Animez-la avec les doigts.');
}
function currentField(id){return sampleShape(shapes.get(id),clock.phase(performance.now()));}
function updateRecord(g,force=false){
  const frame=renderer.frames.find(f=>f.id===g.clip.id);
  if(!frame)return;
  const points=[...g.pointers.values()].map(frame.fromParent).filter(Boolean);
  if(points.length!==g.initial.length||!points.length)return;
  let transform=touchTransform(g.base,g.initial,points,g.elastic),field=g.baseField;
  if(points.length===1&&g.strength>0&&g.grab){
    const matrix=localMatrix(g.base,g.clip.pivot),a=toLocal(matrix,g.initial[0]),b=toLocal(matrix,points[0]),asset=assets.get(g.clip.assetId);
    if(a&&b&&asset){
      const d={x:b.x-a.x,y:b.y-a.y},pull=pullField(g.baseField,g.grab,d,asset.width,asset.height,g.strength);
      field=pull.field;
      // The unabsorbed portion moves the entire clip: the grabbed point
      // follows the finger even when the safe elastic limit is reached.
      transform.x-=matrix[0]*pull.applied.x+matrix[2]*pull.applied.y;
      transform.y-=matrix[1]*pull.applied.x+matrix[3]*pull.applied.y;
    }
  }
  g.clip.transform=transform;shapes.set(g.clip.id,{live:true,field});
  const time=Math.min(60000,performance.now()-g.start);
  if(time>g.samples.at(-1).time&&(force||time-g.samples.at(-1).time>=16)){
    g.samples.push({time,transform:{...transform},field});
  }
  render();
}
function rebase(g){
  const frame=renderer.frames.find(f=>f.id===g.clip.id),points=[...g.pointers.values()];
  g.base={...g.clip.transform};g.baseField=currentField(g.clip.id);
  g.initial=points.map(frame.fromParent).filter(Boolean);
  g.grab=points.length?frame.unmap(points[0]):null;
}
function restoreRecord(g){
  g.clip.transform=g.oldTransform;g.clip.tracks=g.oldTracks;
  if(g.oldShape)shapes.set(g.clip.id,g.oldShape);else shapes.delete(g.clip.id);
}
function finishRecord(g){
  const first=g.samples[0];
  const changed=g.samples.some(s=>Object.keys(s.transform).some(k=>Math.abs(s.transform[k]-first.transform[k])>.001)||
    (s.field??zeroField()).some((v,i)=>Math.abs(v-(first.field?.[i]??0))>.001));
  const timeline=changed&&recordTimeline(g.samples,project.durationMs);
  if(!timeline){restoreRecord(g);message('Enregistrez un mouvement pour créer la boucle.');return;}
  g.clip.transform={...first.transform};
  const phase=clock.phase(performance.now()),offset=wrap(timeline.end-phase*timeline.cycles);
  g.clip.tracks=timelineTracks(timeline,offset);
  if(timeline.keys.some(k=>fieldActive(k.field)))shapes.set(g.clip.id,{cycles:timeline.cycles,offset,keys:timeline.keys.map(k=>({phase:k.phase,field:k.field}))});
  else shapes.delete(g.clip.id);
  if(!clock.playing){clock.play(performance.now());$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  message('Boucle créée · '+timeline.cycles+' cycle(s) par scène.');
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
      const local=picked.unmap(point);if(!local)return;
      selected=picked.id;gesture={kind:'lasso',id:e.pointerId,frame:picked,points:[point],local:[local]};
    }else{
      // Record the touched matter, not the entire scene.
      const frame=selectedFrame()??picked;if(!frame)return;
      selected=frame.id;
      const clip=frame.clip,oldTracks=clip.tracks,oldTransform=clip.transform,oldShape=shapes.get(clip.id),field=currentField(clip.id);
      clip.transform={...frame.transform};clip.tracks=[];shapes.set(clip.id,{live:true,field});
      const fx=effect();
      gesture={kind:'record',clip,oldTracks,oldTransform,oldShape,pointers:new Map([[e.pointerId,point]]),
        strength:fx.mode===0?0:.45+fx.intensity*.55,elastic:[1,2].includes(fx.mode),start:performance.now(),
        samples:[{time:0,transform:{...clip.transform},field}]};
      rebase(gesture);$('rec').classList.add('recording');message('Enregistrement…');
    }
    canvas.setPointerCapture(e.pointerId);refresh();render();
  });
  canvas.addEventListener('pointermove',e=>{
    const g=gesture;if(!g)return;const point=renderer.scenePoint(e);
    if(g.kind==='lasso'&&g.id===e.pointerId){
      if(g.points.length<2000&&Math.hypot(point.x-g.points.at(-1).x,point.y-g.points.at(-1).y)>1){
        const local=renderer.frames.find(f=>f.id===g.frame.id)?.unmap(point);if(local){g.points.push(point);g.local.push(local);}
      }
      render();
    }else if(g.kind==='record'&&g.pointers.has(e.pointerId)){
      g.pointers.set(e.pointerId,point);updateRecord(g);
    }
  });
  canvas.addEventListener('pointerup',e=>{
    const g=gesture;if(!g)return;
    if(g.kind==='lasso'&&g.id===e.pointerId){
      const p=renderer.scenePoint(e),local=renderer.frames.find(f=>f.id===g.frame.id)?.unmap(p);
      if(local){g.points.push(p);g.local.push(local);}gesture=null;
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
      restoreRecord(g);gesture=null;$('rec').classList.remove('recording');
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
    clip.tracks=[];shapes.delete(clip.id);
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
