import {createClip,createProject,LoopClock,identity} from '../core/index.js';
import {ImageAssets} from '../renderer/assets.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE} from '../renderer/geometry.js';
import {beginTransform,updateTransform} from './transforms.js';
import {CutController} from '../cutter/controller.js';
import {cutPlacement} from '../cutter/placement.js';

const $=id=>document.getElementById(id);
const assets=new ImageAssets(), renderer=new MoovRenderer(assets);
const project=createProject(), clock=new LoopClock(project.durationMs);
let selected=null, tool='move', gesture=null, pending=false, cutter, cutBusy=false, cutMode='extract',cutMethod='classic';
const cutHistory=[];
const message=text=>{$('status').textContent=text;};
const hints={move:'Touchez une image et faites-la glisser.',pivot:'Touchez un endroit pour déplacer le pivot, même hors de l’image.',rotate:'Glissez autour du pivot pour tourner.',scale:'Éloignez ou rapprochez le doigt du pivot pour redimensionner.',cut:'Peignez la zone à prélever, puis relâchez.'};
const selection=()=>project.roots.find(c=>c.id===selected);
const render=()=>renderer.render(project,clock.phase(performance.now()),selected);

function refresh(){
  $('empty').hidden=project.roots.length>0;
  $('clips').replaceChildren();
  for(const clip of [...project.roots].reverse()){
    const b=document.createElement('button');
    b.textContent=clip.name;b.title=clip.name;b.setAttribute('aria-pressed',String(clip.id===selected));
    b.onclick=()=>{if(cutBusy||gesture)return;selected=clip.id;refresh();render();precomputeCut();};
    $('clips').append(b);
  }
  const i=project.roots.findIndex(c=>c.id===selected);
  $('up').disabled=i<0||i===project.roots.length-1;
  $('down').disabled=i<=0;
  $('duplicate').disabled=i<0||cutBusy;$('remove').disabled=i<0||cutBusy;
  $('up').disabled||=cutBusy;$('down').disabled||=cutBusy;
  $('undo-cut').disabled=cutBusy||!cutHistory.length;
  $('cancel-cut').hidden=!cutBusy;
}
function precomputeCut(){
  if(tool==='cut'&&cutter){
    const asset=assets.get(selection()?.assetId),method=cutMethod;
    if(asset)cutter.prepare(asset,method).then(()=>{
      if(method==='ai'&&cutMethod==='ai'&&tool==='cut'&&!cutter.active)message('IA prête. Touchez ou entourez le fragment.');
    }).catch(e=>{if(cutMethod===method&&tool==='cut')message('IA/découpe : '+e.message);});
  }
}
function setTool(next){
  if(cutBusy||gesture)return;
  tool=next;
  $('cut-options').hidden=tool!=='cut';precomputeCut();
  for(const button of document.querySelectorAll('[data-tool]'))button.setAttribute('aria-pressed',String(button.dataset.tool===tool));
  $('hint').textContent=tool==='cut'&&cutMethod==='ai'?'Touchez l’objet ou entourez-le grossièrement, puis relâchez.':hints[tool];
}
async function importFiles(files){
  if(pending||cutBusy||gesture)return;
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
  pending=false;refresh();render();precomputeCut();
  message(errors.length?errors.join(' · '):'');
}
function reorder(delta){
  if(cutBusy||gesture)return;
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
function heldByHistory(id){return cutHistory.some(h=>[h.oldAssetId,h.backgroundId,h.fragmentAssetId].includes(id));}
function releaseAsset(id){if(id&&!referenced(id)&&!heldByHistory(id))assets.remove(id);}
function removeSelected(){
  if(cutBusy||gesture)return;
  const clip=selection();if(!clip)return;
  const ids=new Set();
  const collect=c=>{if(c.assetId)ids.add(c.assetId);c.children.forEach(collect);};collect(clip);
  project.roots=project.roots.filter(c=>c!==clip);selected=null;
  refresh();render();
  for(const id of ids)releaseAsset(id);
}

function commitCut({crop,first,asset,clipId}){
  const index=project.roots.findIndex(c=>c.id===clipId),source=project.roots[index];
  if(!source||source.assetId!==asset.id)throw new Error('Image source modifiée.');
  const placement=cutPlacement(source,asset,crop,first);
  const fragment=assets.addGenerated({rgba:crop.fragment,pixelWidth:crop.width,pixelHeight:crop.height,
    width:placement.width,height:placement.height,name:source.name+' · fragment',original:asset.original});
  const clip=createClip({id:crypto.randomUUID(),assetId:fragment.id,name:fragment.name,
    pivot:placement.pivot,transform:placement.transform});
  let backgroundId=null;
  if(crop.background){
    const background=assets.addGenerated({rgba:crop.background.rgba,pixelWidth:asset.source.width,pixelHeight:asset.source.height,
      width:asset.width,height:asset.height,name:source.name+' · fond',original:asset.original});
    backgroundId=background.id;source.assetId=backgroundId;
  }
  project.roots.splice(index+1,0,clip);
  cutHistory.push({sourceId:source.id,oldAssetId:asset.id,backgroundId,fragmentId:clip.id,fragmentAssetId:fragment.id});
  if(cutHistory.length>6){const old=cutHistory.shift();for(const id of [old.oldAssetId,old.backgroundId,old.fragmentAssetId])releaseAsset(id);}
  selected=clip.id;refresh();render();
  return crop.background&&!crop.background.complete?'Zone entière découpée : fond transparent, faute de pixels voisins.':'Fragment créé. Déplacez-le pour révéler le résultat.';
}
function undoCut(){
  if(cutBusy||gesture||!cutHistory.length)return;
  const h=cutHistory.at(-1),source=project.roots.find(c=>c.id===h.sourceId);
  if(h.backgroundId&&(!source||source.assetId!==h.backgroundId||!assets.get(h.oldAssetId))){
    message('La source a été supprimée ou remplacée : annulation impossible.');return;
  }
  cutHistory.pop();
  if(h.backgroundId)source.assetId=h.oldAssetId;
  project.roots=project.roots.filter(c=>c.id!==h.fragmentId);
  selected=source?.id??null;refresh();render();
  releaseAsset(h.backgroundId);releaseAsset(h.fragmentAssetId);message('Découpe annulée.');
  precomputeCut();
}

async function start(){
  const host=$('stage');
  await renderer.mount(host);
  cutter=new CutController(host,renderer,message);
  const observer=new ResizeObserver(()=>{renderer.resize(host.clientWidth,host.clientHeight);render();});
  observer.observe(host);
  const canvas=renderer.canvas;
  canvas.addEventListener('pointerdown',event=>{
    if(gesture||cutBusy||event.button!==0)return;
    const point=renderer.scenePoint(event);
    if(tool==='move'||tool==='cut'){
      selected=renderer.pick(point)?.id??null;refresh();
    }else if(!selected){
      selected=renderer.pick(point)?.id??null;refresh();
    }
    const frame=renderer.frames.find(f=>f.id===selected);
    if(!frame)return;
    if(tool==='cut'){
      const asset=assets.get(frame.clip.assetId);
      if(!asset||frame.parentId||frame.clip.tracks.length){message('Sélectionnez une image fixe.');return;}
      const options={method:cutMethod,diameter:Number($('cut-size').value),magnetism:Number($('cut-magnet').value),reconstruct:cutMode==='inplace'};
      if(cutter.begin(frame,asset,point,options)){gesture={kind:'cut',pointerId:event.pointerId};canvas.setPointerCapture(event.pointerId);}
      return;
    }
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
    if(gesture?.pointerId!==event.pointerId)return;
    if(gesture.kind==='cut')cutter.move(renderer.scenePoint(event));
    else applyPoint(renderer.scenePoint(event));
  });
  canvas.addEventListener('pointerup',async event=>{
    if(gesture?.pointerId!==event.pointerId)return;
    const wasCut=gesture.kind==='cut';gesture=null;
    if(!wasCut)return;
    cutter.move(renderer.scenePoint(event));cutBusy=true;refresh();
    let result=null,notice='';
    try{result=await cutter.end();if(result)notice=commitCut(result);}
    catch(error){notice='Découpe : '+error.message;}
    finally{cutBusy=false;refresh();if(result)setTool('move');if(notice)message(notice);}
  });
  const cancel=event=>{if(gesture?.pointerId===event.pointerId){if(gesture.kind==='cut')cutter.cancel();gesture=null;message('');}};
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,cancel);
  $('import').onchange=event=>{const files=[...event.target.files];event.target.value='';importFiles(files);};
  host.addEventListener('dragover',e=>e.preventDefault());
  host.addEventListener('drop',e=>{e.preventDefault();importFiles([...e.dataTransfer.files]);});
  for(const button of document.querySelectorAll('[data-tool]'))button.onclick=()=>setTool(button.dataset.tool);
  $('up').onclick=()=>reorder(1);$('down').onclick=()=>reorder(-1);
  for(const button of document.querySelectorAll('[data-cut-mode]'))button.onclick=()=>{
    if(cutBusy||gesture)return;cutMode=button.dataset.cutMode;
    for(const b of document.querySelectorAll('[data-cut-mode]'))b.setAttribute('aria-pressed',String(b.dataset.cutMode===cutMode));
  };
  for(const button of document.querySelectorAll('[data-cut-method]'))button.onclick=()=>{
    if(cutBusy||gesture)return;
    if(cutMethod==='ai'&&button.dataset.cutMethod==='classic'){cutter.stopAI();message('');}
    cutMethod=button.dataset.cutMethod;
    for(const b of document.querySelectorAll('[data-cut-method]'))b.setAttribute('aria-pressed',String(b.dataset.cutMethod===cutMethod));
    for(const label of document.querySelectorAll('.classic-setting'))label.hidden=cutMethod==='ai';
    setTool('cut');
  };
  $('cancel-cut').onclick=()=>{cutter.cancel();if(cutMethod==='ai')cutter.stopAI();message('Calcul annulé.');};
  $('undo-cut').onclick=undoCut;
  $('duplicate').onclick=()=>{if(cutBusy||gesture)return;const clip=selection();if(clip){const copy=cloneClip(clip);project.roots.push(copy);selected=copy.id;refresh();render();}};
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
