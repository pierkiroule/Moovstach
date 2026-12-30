import {createClip,createProject,LoopClock,localMatrix,wrap} from '../core/index.js';
import {ImageAssets} from '../renderer/assets.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE,toLocal,sceneFit,withinScene} from '../renderer/geometry.js';
import {makeMaterial,selectionPolygon} from '../mosh/material.js';
import {recordTimeline,timelineTracks,touchTransform,sampleShape} from '../mosh/loop-record.js';
import {pullField,fieldActive,zeroField} from '../mosh/deform.js';
import {CutterClient} from '../cutter/client.js';
import {pairedPlacement} from '../cutter/pair.js';
import {lassoProposal,magneticProposal,normalizedPoints,correctProposal} from '../cutter/proposal.js';
import {instantiate,assignPair,snapCenter} from '../composition/reserve.js';
import {stopMotionPhase,CADENCES} from '../mosh/cadence.js';
import {DEFAULT_BINDER,BINDER_MODES} from '../mosh/binder.js';
import {HEAL_MODES} from '../mosh/healing.js';
import {EditHistory} from './history.js';

const $=id=>document.getElementById(id);
const assets=new ImageAssets(),renderer=new MoovRenderer(assets);
const project=createProject([],4000),clock=new LoopClock(project.durationMs),effects=new Map(),shapes=new Map();
const cutProject=createProject([],4000),reserve=[],thumbs=new Map();
let selected=null,tool='record',workshop='cut',gesture=null,pending=false,cutSource=null,proposal=null,correction='add',model=false,magnet=true,requestId=0;
let cutter,sam,maskCanvas,maskPreview,importing=false,cadence=8,lastRenderedPhase=NaN,intensityBefore=null;
const history=new EditHistory();
let binder={...DEFAULT_BINDER},binderBefore=null;
const client=()=>cutter??=new CutterClient();
const source=()=>assets.get(cutSource);
const activeProject=()=>workshop==='cut'?cutProject:project;
const message=text=>{$('status').textContent=text;};
const walk=(clips=project.roots,depth=0)=>clips.flatMap(clip=>[{clip,clips,depth},...walk(clip.children,depth+1)]);
const selection=()=>walk().find(x=>x.clip.id===selected);
const selectedFrame=()=>renderer.frames.find(f=>f.id===selected);
const effect=()=>effects.get(selected)??{mode:3,intensity:.65,heal:'off'};
const viewPhase=(now=performance.now())=>stopMotionPhase(clock.phase(now),project.durationMs,cadence);
function snapshot(){
  return structuredClone({roots:project.roots,reserve,shapes,effects,selected,cutSource,proposal,correction,workshop,tool,model,magnet,cadence,binder,duration:project.durationMs,phase:clock.phase(performance.now()),playing:clock.playing});
}
function pruneAssets(){
  const retained=new Set(),retain=id=>{
    if(!id||retained.has(id))return;retained.add(id);const a=assets.get(id);
    retain(a?.matter?.sourceId);retain(a?.matter?.complementId);
  };
  const visit=(roots,ids,cut)=>{for(const id of ids)retain(id);retain(cut);for(const {clip} of walk(roots))retain(clip.assetId);};
  visit(project.roots,reserve,cutSource);
  for(const s of history.states())visit(s.roots,s.reserve,s.cutSource);
  for(const id of [...assets.ids()])if(!retained.has(id)){assets.remove(id);thumbs.delete(id);}
}
function edited(before){if(before){history.commit(before);pruneAssets();}}
function restore(s){
  if(!s)return;
  project.roots.splice(0,project.roots.length,...s.roots);reserve.splice(0,reserve.length,...s.reserve);
  shapes.clear();for(const [id,v] of s.shapes)shapes.set(id,v);
  effects.clear();for(const [id,v] of s.effects)effects.set(id,v);
  ({selected,cutSource,proposal,correction,workshop,tool,model,magnet,cadence}=s);
  const a=source();cutProject.roots.splice(0,cutProject.roots.length);
  if(a){const scale=sceneFit(a.width,a.height);cutProject.roots.push(instantiate(a,'cut-'+a.id,{x:SCENE.width/2,y:SCENE.height/2,scaleX:scale,scaleY:scale}));}
  const now=performance.now();clock.pause(now);project.durationMs=s.duration;clock.setDuration(s.duration,now);clock.seek(s.phase,now);if(s.playing&&workshop==='animate')clock.play(now);
  $('play').textContent=clock.playing?'Ⅱ':'▶';$('play').ariaLabel=clock.playing?'Mettre en pause':'Lire';
  binder=s.binder??{...DEFAULT_BINDER};binderBefore=null;intensityBefore=null;refresh();render();if(workshop!=='cut')drawMask();pruneAssets();
}
function drawMask(){
  if(!maskCanvas)return;
  const host=$('stage'),dpr=Math.min(devicePixelRatio||1,2),w=host.clientWidth,h=host.clientHeight;
  if(maskCanvas.width!==Math.round(w*dpr)||maskCanvas.height!==Math.round(h*dpr)){
    maskCanvas.width=Math.round(w*dpr);maskCanvas.height=Math.round(h*dpr);maskCanvas.style.width=w+'px';maskCanvas.style.height=h+'px';
  }
  const ctx=maskCanvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,maskCanvas.width,maskCanvas.height);
  const a=source(),f=renderer.frames[0];if(workshop!=='cut'||!proposal||!a||!f)return;
  maskPreview.width=proposal.width;maskPreview.height=proposal.height;
  const pc=maskPreview.getContext('2d'),im=pc.createImageData(proposal.width,proposal.height);
  for(let i=0;i<proposal.mask.length;i++){im.data[i*4]=223;im.data[i*4+1]=101;im.data[i*4+2]=58;im.data[i*4+3]=Math.round(proposal.mask[i]*.48);}
  pc.putImageData(im,0,0);
  const [m,b,c,d,e,y]=f.world,v=renderer.view,k=v.scale*dpr;
  ctx.setTransform(m*k,b*k,c*k,d*k,(e*v.scale+v.x)*dpr,(y*v.scale+v.y)*dpr);
  ctx.drawImage(maskPreview,-a.width/2,-a.height/2,a.width,a.height);
}
const render=(now=performance.now())=>{
  const lasso=gesture?.kind==='lasso'&&!gesture.correcting?gesture.points:[];
  const phase=workshop==='cut'?0:viewPhase(now);lastRenderedPhase=phase;
  renderer.render(activeProject(),phase,workshop==='cut'?null:(gesture||workshop==='compose'||!selectedFrame()?.clip.tracks.length?selected:null),effects,lasso,shapes,{binder:workshop!=='cut'?binder:null,origin:gesture?.kind==='record'||gesture?.kind==='compose'?gesture.before:null});
  if(workshop==='cut')drawMask();
};
function thumbnail(asset){
  if(thumbs.has(asset.id))return thumbs.get(asset.id);
  const c=document.createElement('canvas'),k=Math.min(1,112/Math.max(asset.source.width,asset.source.height));c.width=Math.max(1,Math.round(asset.source.width*k));c.height=Math.max(1,Math.round(asset.source.height*k));
  c.getContext('2d').drawImage(asset.source,0,0,c.width,c.height);const url=c.toDataURL();thumbs.set(asset.id,url);return url;
}
function showSource(asset){
  cutSource=asset.id;proposal=null;
  const scale=sceneFit(asset.width,asset.height);
  cutProject.roots.splice(0,cutProject.roots.length,instantiate(asset,'cut-'+asset.id,{x:SCENE.width/2,y:SCENE.height/2,scaleX:scale,scaleY:scale}));
  refresh();render();
}
function addToScene(asset){
  if(pending||gesture)return;
  const before=snapshot(),clip=instantiate(asset,crypto.randomUUID());
  // Keep complementary pieces in their common source coordinates. Repeated
  // copies receive a short offset so they remain independently selectable.
  const copies=project.roots.filter(c=>c.assetId===asset.id).length;
  clip.transform.x+=Math.min(copies,5)*16;clip.transform.y+=Math.min(copies,5)*16;
  project.roots.push(clip);selected=clip.id;edited(before);refresh();render();message('Matière ajoutée à la composition.');
}
function setWorkshop(next){
  if(pending||gesture)return;
  workshop=next;tool='record';proposal=null;
  const now=performance.now();
  if(next==='animate'){clock.play(now);$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  else if(clock.playing)clock.pause(now);
  if(next==='cut'&&!source()&&reserve.length)showSource(assets.get(reserve[0]));
  refresh();render();if(next!=='cut')drawMask();message('');
}
const hints={cut:'Touchez ou entourez la zone. Corrigez la proposition puis validez.',compose:'Ajoutez une matière depuis la réserve. Glissez, pincez ou tournez.',animate:'Choisissez un clip, tirez avec un doigt et relâchez pour boucler.'};

function refresh(){
  $('empty').hidden=activeProject().roots.length>0;
  $('undo').disabled=pending||!!gesture||!history.canUndo;$('redo').disabled=pending||!!gesture||!history.canRedo;
  $('cadence').value=String(cadence);$('duration').value=project.durationMs/1000;
  $('model').setAttribute('aria-pressed',String(model));$('magnet').setAttribute('aria-pressed',String(magnet));
  $('empty').querySelector('span').textContent=workshop==='cut'?'Importez une photo pour découper vos matières.':'Ajoutez une matière depuis la réserve.';
  for(const b of document.querySelectorAll('[data-workshop]'))b.setAttribute('aria-pressed',String(b.dataset.workshop===workshop));
  $('cut-actions').hidden=workshop!=='cut';$('compose-actions').hidden=workshop!=='compose';$('animate-actions').hidden=workshop!=='animate';
  $('correction').hidden=!proposal;$('cancel-cut').hidden=importing||(!proposal&&!pending);$('validate-cut').disabled=pending;
  for(const b of document.querySelectorAll('[data-correction]'))b.setAttribute('aria-pressed',String(b.dataset.correction===correction));
  $('cut-method').disabled=pending||!!proposal;$('transport').hidden=workshop!=='animate';$('scene-controls').hidden=workshop==='cut';
  $('reserve').replaceChildren();
  for(const id of reserve){
    const asset=assets.get(id),b=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    img.src=thumbnail(asset);img.alt='';label.textContent=asset.name;b.title=asset.name;
    b.append(img,label);b.setAttribute('aria-pressed',String(workshop==='cut'&&id===cutSource));
    b.onclick=()=>{if(pending||gesture)return;if(workshop==='cut')showSource(asset);else addToScene(asset);};$('reserve').append(b);
  }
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
  $('down').disabled=i<=0;$('remove').disabled=!item;$('duplicate').disabled=!item;
  $('reset-loop').disabled=!item?.clip.tracks.length;
  $('fx').hidden=!item;$('intensity').value=Math.round(effect().intensity*100);$('style').value=effect().mode;
  $('heal-controls').hidden=workshop==='cut'||assets.get(item?.clip.assetId)?.matter?.kind!=='negative';
  $('heal').value=effect().heal??'off';
  $('binder-controls').hidden=workshop==='cut';$('binder').value=binder.mode;
  $('binder-intensity').value=Math.round(binder.intensity*100);$('binder-intensity').disabled=binder.mode==='off';
  $('hint').textContent=workshop==='animate'&&tool==='subclip'?'Entourez une matière pour créer un sous-clip animé.':hints[workshop];
  for(const b of document.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
}
function setTool(next){if(!gesture&&workshop==='animate'){tool=next;message('');refresh();}}
function reorder(delta){
  if(gesture)return;
  const item=selection();if(!item)return;
  const {clips,clip}=item,i=clips.indexOf(clip),j=i+delta;
  if(j<0||j>=clips.length)return;
  const before=snapshot();[clips[i],clips[j]]=[clips[j],clips[i]];edited(before);refresh();render();
}
function removeSelected(){
  if(gesture)return;
  const item=selection();if(!item)return;
  const before=snapshot(),removed=walk([item.clip]);
  item.clips.splice(item.clips.indexOf(item.clip),1);
  for(const {clip} of removed){effects.delete(clip.id);shapes.delete(clip.id);}
  const kept=walk();selected=kept.at(-1)?.clip.id??null;
  edited(before);refresh();render();
}
async function importFiles(files){
  if(pending||gesture)return;
  const before=snapshot();pending=true;importing=true;refresh();message('Import…');const errors=[];let last=null;
  for(const file of files)try{const asset=await assets.import(file);asset.matter={kind:'photo'};reserve.push(asset.id);last=asset;}
  catch(e){errors.push(file.name+' : '+e.message);}
  pending=false;importing=false;if(last){setWorkshop('cut');showSource(last);edited(before);}refresh();render();message(errors.join(' · '));
}
async function propose(g){
  const asset=source();if(!asset||!g.local.length)return;
  if(proposal){correctProposal(proposal,asset,g.local,correction==='add');refresh();render();return;}
  const before=snapshot(),method=$('cut-method').value,token=++requestId;
  pending=true;refresh();message(method==='ai'?'Analyse IA locale…':'Préparation du contour…');
  try{
    let next;
    if(method==='ai'){
      if(!sam){const {SamClient}=await import('../cutter/ai/client.js');if(token!==requestId)return;sam=new SamClient(message);}
      next=await sam.mask(asset,normalizedPoints(asset,g.local));
    }else if(method==='magnetic')next=magneticProposal(asset,await client().prepare(asset),g.local);
    else next=lassoProposal(asset,g.local);
    if(token!==requestId)return;
    proposal=next;correction='add';edited(before);message('Corrigez le contour puis validez.');
  }catch(e){if(token===requestId){proposal=lassoProposal(asset,g.local);edited(before);message('Détection indisponible : lasso manuel proposé. '+e.message);}}
  finally{if(token===requestId){pending=false;refresh();render();}}
}
async function validateCut(){
  if(pending||!proposal||!source())return;
  const before=snapshot(),asset=source(),token=++requestId;pending=true;refresh();message('Création des deux matières…');
  try{
    const crop=await client().pair(asset,proposal);if(token!==requestId)return;
    const place=pairedPlacement(asset,crop);
    const positive=assets.addGenerated({rgba:crop.positive,pixelWidth:crop.width,pixelHeight:crop.height,width:place.width,height:place.height,name:'＋ '+asset.name,original:asset.original});
    const negative=assets.addGenerated({rgba:crop.negative,pixelWidth:asset.source.width,pixelHeight:asset.source.height,width:asset.width,height:asset.height,name:'− '+asset.name,original:asset.original});
    assignPair(asset,positive,negative,place);reserve.push(positive.id,negative.id);proposal=null;edited(before);
    message('Deux clips complémentaires ajoutés à la réserve.');
  }catch(e){if(token===requestId)message(e.message);}
  finally{if(token===requestId){pending=false;refresh();render();}}
}
function createSelection(g){
  const {frame}=g,asset=assets.get(frame.clip.assetId);
  const local=g.local;
  if(!local.length)return;
  const poly=selectionPolygon(local,Math.min(asset.width,asset.height)*.14);
  const data=makeMaterial(asset,poly),fragment=assets.addMaterial(data,'Matière '+(walk().length),asset.original);
  const clip=createClip({id:crypto.randomUUID(),assetId:fragment.id,name:fragment.name,transform:data.rest});
  frame.clip.children.push(clip);selected=clip.id;effects.set(clip.id,{mode:3,intensity:.65});edited(g.before);
  tool='record';refresh();render();message('Matière prête. Animez-la avec les doigts.');
}
function currentField(id){return sampleShape(shapes.get(id),viewPhase());}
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
  if(g.kind==='record'&&time>g.samples.at(-1).time&&(force||time-g.samples.at(-1).time>=16)){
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
  const phase=viewPhase(),offset=wrap(timeline.end-phase*timeline.cycles);
  g.clip.tracks=timelineTracks(timeline,offset);
  if(timeline.keys.some(k=>fieldActive(k.field)))shapes.set(g.clip.id,{cycles:timeline.cycles,offset,keys:timeline.keys.map(k=>({phase:k.phase,field:k.field}))});
  else shapes.delete(g.clip.id);
  if(!clock.playing){clock.play(performance.now());$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  edited(g.before);message('Boucle créée · '+timeline.cycles+' cycle(s) par scène.');
}
function finishCompose(g){
  const clip=g.clip,frame=renderer.frames.find(f=>f.id===clip.id),before=g.samples[0].transform;
  let after=clip.transform;
  if(magnet&&!frame?.parentId)after=snapCenter(after,project.roots.filter(c=>c!==clip).map(c=>c.transform),7/renderer.view.scale);
  if(g.oldTracks.length){
    const delta=Object.fromEntries(Object.keys(after).map(k=>[k,k.startsWith('scale')?after[k]/before[k]:after[k]-before[k]]));
    const adjust=(k,v)=>k.startsWith('scale')?v*delta[k]:v+delta[k];
    clip.transform=Object.fromEntries(Object.entries(g.oldTransform).map(([k,v])=>[k,adjust(k,v)]));
    clip.tracks=g.oldTracks.map(t=>({...t,keys:t.keys.map(k=>({...k,value:adjust(t.channel,k.value)}))}));
    if(g.oldShape)shapes.set(clip.id,g.oldShape);else shapes.delete(clip.id);
  }else clip.transform=after;
  edited(g.before);message('');
}
function duplicateSelected(){
  const item=selection();if(!item||gesture)return;
  const before=snapshot(),clone=structuredClone(item.clip);
  const copy=(a,b)=>{b.id=crypto.randomUUID();if(effects.has(a.id))effects.set(b.id,{...effects.get(a.id)});if(shapes.has(a.id))shapes.set(b.id,structuredClone(shapes.get(a.id)));a.children.forEach((c,i)=>copy(c,b.children[i]));};
  copy(item.clip,clone);clone.name+=' · copie';clone.transform.x+=18;clone.transform.y+=18;
  for(const t of clone.tracks)if(t.channel==='x'||t.channel==='y')for(const k of t.keys)k.value+=18;
  item.clips.push(clone);selected=clone.id;edited(before);refresh();render();
}
async function start(){
  const host=$('stage');await renderer.mount(host);
  maskCanvas=document.createElement('canvas');maskCanvas.className='cut-mask-overlay';maskCanvas.setAttribute('aria-hidden','true');host.append(maskCanvas);maskPreview=document.createElement('canvas');
  new ResizeObserver(()=>{renderer.resize(host.clientWidth,host.clientHeight);render();}).observe(host);
  const canvas=renderer.canvas;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||pending)return;
    const point=renderer.scenePoint(e);
    if(gesture){
      if(gesture.kind!=='lasso'&&gesture.pointers.size<2&&!gesture.pointers.has(e.pointerId)){
        gesture.pointers.set(e.pointerId,point);rebase(gesture);canvas.setPointerCapture(e.pointerId);
      }return;
    }
    if(!withinScene(point))return;
    const picked=renderer.pick(point);
    if(workshop==='cut'||tool==='subclip'){
      if(!picked)return;
      const local=picked.unmap(point);if(!local)return;
      const before=snapshot();
      if(workshop!=='cut')selected=picked.id;
      const correcting=workshop==='cut'&&!!proposal;
      gesture={kind:'lasso',id:e.pointerId,frame:picked,points:[point],local:[local],correcting,before,add:correction==='add'};
      if(correcting)correctProposal(proposal,source(),[local],gesture.add);
    }else{
      // Record the touched matter, not the entire scene.
      const frame=workshop==='compose'?picked:(picked??selectedFrame());if(!frame)return;
      const before=snapshot();selected=frame.id;
      const clip=frame.clip,oldTracks=clip.tracks,oldTransform=clip.transform,oldShape=shapes.get(clip.id),field=currentField(clip.id);
      clip.transform={...frame.transform};clip.tracks=[];shapes.set(clip.id,{live:true,field});
      const fx=effect();
      gesture={kind:workshop==='compose'?'compose':'record',before,clip,oldTracks,oldTransform,oldShape,pointers:new Map([[e.pointerId,point]]),
        strength:fx.mode===0||(workshop==='compose'&&(!model||oldTracks.length))?0:.45+fx.intensity*.55,elastic:[1,2].includes(fx.mode)||(workshop==='compose'&&model),start:performance.now(),
        samples:[{time:0,transform:{...clip.transform},field}]};
      rebase(gesture);if(workshop==='animate'){$('rec').classList.add('recording');message('Enregistrement…');}
    }
    canvas.setPointerCapture(e.pointerId);refresh();render();
  });
  canvas.addEventListener('pointermove',e=>{
    const g=gesture;if(!g)return;const point=renderer.scenePoint(e);
    if(g.kind==='lasso'&&g.id===e.pointerId){
      if(g.points.length<2000&&Math.hypot(point.x-g.points.at(-1).x,point.y-g.points.at(-1).y)>1){
        const local=renderer.frames.find(f=>f.id===g.frame.id)?.unmap(point);if(local){if(g.correcting)correctProposal(proposal,source(),[g.local.at(-1),local],g.add);g.points.push(point);g.local.push(local);}
      }
      render();
    }else if(g.kind!=='lasso'&&g.pointers.has(e.pointerId)){
      g.pointers.set(e.pointerId,point);updateRecord(g);
    }
  });
  canvas.addEventListener('pointerup',e=>{
    const g=gesture;if(!g)return;
    if(g.kind==='lasso'&&g.id===e.pointerId){
      const p=renderer.scenePoint(e),local=renderer.frames.find(f=>f.id===g.frame.id)?.unmap(p);
      if(local){if(g.correcting)correctProposal(proposal,source(),[g.local.at(-1),local],g.add);g.points.push(p);g.local.push(local);}gesture=null;
      try{if(g.correcting){edited(g.before);refresh();render();}else if(workshop==='cut')propose(g);else createSelection(g);}catch(err){message(err.message);refresh();render();}
    }else if(g.kind!=='lasso'&&g.pointers.has(e.pointerId)){
      g.pointers.set(e.pointerId,renderer.scenePoint(e));updateRecord(g,true);
      g.pointers.delete(e.pointerId);
      if(g.pointers.size){rebase(g);return;}
      gesture=null;$('rec').classList.remove('recording');if(g.kind==='compose')finishCompose(g);else finishRecord(g);refresh();render();
    }
  });
  const cancel=e=>{
    const g=gesture;if(!g)return;
    if(g.kind==='lasso'&&g.id===e.pointerId){if(g.correcting)proposal=g.before.proposal;gesture=null;}
    else if(g.kind!=='lasso'&&g.pointers.has(e.pointerId)){
      restoreRecord(g);gesture=null;$('rec').classList.remove('recording');
    }else return;
    message('Geste annulé.');refresh();render();
  };
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
  $('import').onchange=e=>{const files=[...e.target.files];e.target.value='';importFiles(files);};
  host.addEventListener('dragover',e=>e.preventDefault());host.addEventListener('drop',e=>{e.preventDefault();importFiles([...e.dataTransfer.files]);});
  for(const b of document.querySelectorAll('[data-workshop]'))b.onclick=()=>setWorkshop(b.dataset.workshop);
  for(const b of document.querySelectorAll('[data-tool]'))b.onclick=()=>setTool(b.dataset.tool);
  for(const b of document.querySelectorAll('[data-correction]'))b.onclick=()=>{correction=b.dataset.correction;for(const c of document.querySelectorAll('[data-correction]'))c.setAttribute('aria-pressed',String(c===b));};
  $('validate-cut').onclick=validateCut;
  $('cancel-cut').onclick=()=>{if(gesture)return;const before=!pending&&proposal?snapshot():null;requestId++;sam?.dispose();sam=null;pending=false;proposal=null;edited(before);refresh();render();message('');};
  $('model').onclick=()=>{model=!model;$('model').setAttribute('aria-pressed',String(model));};
  $('magnet').onclick=()=>{magnet=!magnet;$('magnet').setAttribute('aria-pressed',String(magnet));};
  $('duplicate').onclick=duplicateSelected;
  $('undo').onclick=()=>{if(!pending&&!gesture){restore(history.undo(snapshot()));message('Action annulée.');}};
  $('redo').onclick=()=>{if(!pending&&!gesture){restore(history.redo(snapshot()));message('Action rétablie.');}};
  $('cadence').onchange=e=>{
    const value=Number(e.target.value);if(gesture||!CADENCES.includes(value)){e.target.value=String(cadence);return;}
    const before=snapshot();cadence=value;edited(before);refresh();render();
  };
  $('binder').onchange=e=>{
    if(pending||gesture||!Object.hasOwn(BINDER_MODES,e.target.value)){refresh();return;}
    const before=snapshot();binder={...binder,mode:e.target.value};edited(before);refresh();render();
  };
  $('binder-intensity').oninput=e=>{
    if(pending||gesture)return;binderBefore??=snapshot();binder={...binder,intensity:Number(e.target.value)/100};render();
  };
  $('binder-intensity').onchange=()=>{edited(binderBefore);binderBefore=null;refresh();};
  $('heal').onchange=e=>{
    const mode=e.target.value,item=selection(),asset=assets.get(item?.clip.assetId);
    if(gesture||!HEAL_MODES.includes(mode)||asset?.matter?.kind!=='negative'){refresh();return;}
    const before=snapshot();
    try{
      if(mode!=='off'&&!assets.prepareHealing(asset.id))throw new Error('Pas assez de texture voisine pour cicatriser.');
      effects.set(selected,{...effect(),heal:mode});edited(before);refresh();render();message(mode==='off'?'Cicatrisation désactivée.':'Cicatrisation active sur les vides.');
    }catch(error){refresh();message(error.message);}
  };
  $('up').onclick=()=>reorder(1);$('down').onclick=()=>reorder(-1);$('remove').onclick=removeSelected;
  $('reset-loop').onclick=()=>{
    if(gesture)return;const clip=selection()?.clip;if(!clip)return;
    const before=snapshot();clip.tracks=[];shapes.delete(clip.id);
    const rest=assets.get(clip.assetId)?.material?.rest;
    if(rest){clip.transform={...rest};clip.pivot={x:0,y:0};}
    edited(before);refresh();render();message('Boucle effacée.');
  };
  $('style').onchange=e=>{if(selected&&!gesture){const before=snapshot();effects.set(selected,{...effect(),mode:Number(e.target.value)});edited(before);refresh();render();}};
  $('intensity').oninput=e=>{if(selected&&!gesture){intensityBefore??=snapshot();effects.set(selected,{...effect(),intensity:Number(e.target.value)/100});render();}};
  $('intensity').onchange=()=>{edited(intensityBefore);intensityBefore=null;refresh();};
  $('play').onclick=()=>{
    if(clock.playing){clock.pause(performance.now());$('play').textContent='▶';$('play').ariaLabel='Lire';}
    else{clock.play(performance.now());$('play').textContent='Ⅱ';$('play').ariaLabel='Mettre en pause';}
  };
  $('duration').onchange=e=>{
    const secs=Number(e.target.value);if(gesture||!Number.isFinite(secs)||secs<1||secs>60){e.target.value=project.durationMs/1000;return;}
    const before=snapshot();project.durationMs=secs*1000;clock.setDuration(project.durationMs,performance.now());edited(before);refresh();render();
  };
  refresh();render();
  const tick=now=>{
    if(workshop==='animate'&&viewPhase(now)!==lastRenderedPhase)render(now);const phase=clock.phase(now);$('bar').style.width=phase*100+'%';$('progress').setAttribute('aria-valuenow',String(Math.floor(phase*100)));
    requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
}
start().catch(e=>{message('Rendu indisponible : '+e.message);$('empty').querySelector('span').textContent='WebGL est nécessaire pour modeler la photo.';});
