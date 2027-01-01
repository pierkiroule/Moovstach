import {createClip,createProject,captureBranch,evaluateScene,createDocument,cloneClip,groupClips,offsetRoots,deserializeDocument,LoopClock,localMatrix,wrap,defaultTransform,assetMaskSize,resampleMask,createMask,maskPolygon,composeMasks,effectiveMask,cutActor,cutGroup,paintMask,flushMask,ungroupActor,createFlow,paintFlow,flushFlow,eraseActor,maskEmpty,planDream,cameraAt,createDreamFrame,moveDreamFrame,styleMixAt,STYLES} from '../core/index.js';
import {ImageAssets,assetRecord} from '../renderer/assets.js';
import {encodeMedia,decodeMedia,restoreDocument,exportDocumentFile,dataURLToBlob,blobToCanvas} from '../storage/codec.js';
import {projectStore,mediaStore} from '../storage/database.js';
import {AudioEngine} from '../audio/engine.js';
import {reactivityGain} from '../audio/reactivity.js';
import {recordingSupport,download,downloadText,recordLoop,timestamp} from '../export/output.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE,toLocal,sceneFit,withinScene} from '../renderer/geometry.js';
import {recordTimeline,timelineTracks,touchTransform,sampleShape} from '../mosh/loop-record.js';
import {pullField,fieldActive,zeroField} from '../mosh/deform.js';
import {CutterClient} from '../cutter/client.js';
import {lassoProposal,magneticProposal,normalizedPoints,correctProposal,emptyProposal,combineProposals,hasSelection} from '../cutter/proposal.js';
import {instantiate,snapCenter,snapRotation} from '../composition/reserve.js';
import {stopMotionPhase,CADENCES} from '../mosh/cadence.js';
import {timelineRows} from './timeline.js';
import {freezeDisplayedLoop,startLoopMotion} from './loop-gesture.js';
import {PRESETS,DEFAULT_PRESET,preset,gradeOf} from '../mosh/presets.js';
import {adjacentPhase,bindSwipe,doubleTap,radialCenter,copyMediaDocument} from './navigation.js';
import {EditHistory} from './history.js';
import {AutosaveQueue} from './autosave.js';
import {scopeFrame,scopeIds} from './scope.js';
import {workbenchState,libraryDestination} from './workbench.js';
import {matterPreview,matterThumbnail} from './matter-preview.js';
import {gestureHidesChrome,canQuietChrome,contextVisible} from './chrome.js';
import {DEFAULT_SYMBOLS,normalizeSymbols,normalizeMaterialStyle,symbolOf} from '../core/materials.js';
import {MaterialPicker,photoURL,symbolURL} from './material-picker.js';
import {webFragmentId,keepWebCutout} from './web-cutout-library.js';
import {symbolCanvas,shapeProposal,actorMask} from '../cutter/symbols.js';
import {saveKit,loadKit} from './reserve-kit.js';
import {styledCanvas} from '../renderer/material-style.js';
import {FilmStudio} from './film-studio.js';
import {handleLayout,hitHandle,handleTransform,drawHandles} from './handles.js';
import {ANIMATION_PRESETS,presetTracks} from '../core/animation-presets.js';
import {initWelcome} from './welcome.js';
import {Learning} from './learning.js';
import catalog from '../materials/catalog.json';
import {setControlIcon} from './ui-icons.js';
import {CREATIVE_EFFECTS,MAX_INK_POINTS,SOUND_BINS,normalizeCreative,effectChoices,createEnvelope,audioEnergy} from '../core/creative.js';
import {textMatter,drawingMatter,paintStrokes} from '../renderer/creative-matter.js';
import {TEXT_FONTS,fontCss,textMask,fitFontSize} from '../mask/text.js';

const $=id=>document.getElementById(id);
initWelcome();
const assets=new ImageAssets(),renderer=new MoovRenderer(assets);
const project=createProject([],4000),clock=new LoopClock(project.durationMs),effects=new Map(),shapes=new Map();
const cutProject=createProject([],4000),reserve=[],thumbs=new Map();
let selected=null,tool='record',workshop='compose',gesture=null,pending=false,cutSource=null,proposal=null,correction='add',model=false,magnet=true,requestId=0;
let shapeDraft=false,shapePreview=null,cutAnalysisPending=false;
const cutHistory=new EditHistory(24);
const visibleProposal=()=>shapeDraft?shapePreview:proposal;
const cutSnapshot=()=>({proposal:proposal?{...proposal,mask:proposal.mask.slice()}:null});
function resetCutSelection({keepHistory=false}={}){proposal=null;shapeDraft=false;shapePreview=null;correction='add';if(!keepHistory)cutHistory.clear();}
let cutter,sam,maskCanvas,maskPreview,importing=false,cadence=8,lastRenderedPhase=NaN,intensityBefore=null,typo=null;
let dream={frames:[],selectedId:null,voyage:false,tool:'draw'},dreamPlan=null;
// Frames are a guide of the animate workshop, not a workshop of their own:
// the lens is on when the frames tool is active or the projection is running.
const lensOn=()=>workshop==='animate'&&(tool==='frames'||dream.voyage);
const invalidateDream=()=>{dreamPlan=null;};
const history=new EditHistory();
const binder={mode:'off',intensity:0};
const audio=new AudioEngine();
const PALETTE_ID='dalicut:active-library', ACTIVE_SCENE_KEY='dalicut:active-scene';
let audioState=null,currentId=null,musicPulse=1,exporting=false,look='neutre';
let film=null,picker=null,paletteTab='sources',availableSymbols=[...DEFAULT_SYMBOLS],materialStyle=normalizeMaterialStyle();
let shapeState={id:'circle',x:.5,y:.5,size:.6,angle:0},styleBefore=null,styleTimer=null,stylePreviewTimer=null,contextMaterial=null,libraryRequest=0;
const thumbStyles=new Map(),webFragmentIds=new Set();
async function refreshWebFragmentIndex(){const records=await projectStore.list();webFragmentIds.clear();for(const item of records)if(item.kind==='matter'&&item.id.startsWith('dalicut:web-fragment:'))webFragmentIds.add(item.id);}
let expert=false,ink=null,soundCapture=null,learning=null,practiceSession=false,preparingPractice=false;
try{expert=localStorage.getItem('dalicut:expert')==='true';}catch{}
function showMode(){
  document.body.dataset.mode=expert?'expert':'simple';$('mode-toggle').textContent=expert?'Expert':'Simple';
  $('mode-toggle').setAttribute('aria-pressed',String(expert));$('mode-toggle').title=expert?'Switch to Simple mode':'Switch to Expert mode';$('mode-toggle').setAttribute('aria-label',$('mode-toggle').title);
}
showMode();
function inkPoint(point){return {x:Math.max(0,Math.min(SCENE.width,point.x)),y:Math.max(0,Math.min(SCENE.height,point.y)),t:performance.now()};}
function updateInkUI(){
  document.body.classList.toggle('drawing',!!ink);
  $('ink-tools').hidden=!ink;$('ink-done').disabled=!ink?.strokes.length||!!gesture||pending;
  $('ink-undo').disabled=!ink?.strokes.length||!!gesture||pending;$('ink-cancel').disabled=!!gesture||pending;
  $('ink-hint').textContent=editorPhase==='animate'?'Draw while it moves. Done creates a living line.':'Draw freely. Done keeps your drawing.';
  for(const id of ['add-text','add-drawing','loop-sound']){$(id).hidden=editorPhase==='mount';$(id).disabled=!!ink||pending||!!gesture;}
  $('loop-sound').hidden=editorPhase!=='animate';
}
function finishSoundCapture(){
  const capture=soundCapture;if(!capture)return;
  soundCapture=null;if(!capture.samples.some(Number.isFinite))return;
  const envelope=createEnvelope(capture.samples);let changed=false;
  for(const id of capture.ids){
    const fx=effects.get(id);if(!fx?.creative?.reactive)continue;
    if(fx.creative.envelope&&performance.now()-capture.start<capture.duration*.75)continue;
    if(fx.creative.envelope?.every((v,i)=>Math.abs(v-envelope[i])<.009))continue;
    effects.set(id,{...fx,creative:{...fx.creative,envelope}});changed=true;
  }
  if(changed)markScene();
}
function liveSoundIds(){
  if(editorPhase!=='animate'||!clock.playing||!audioState||!audio.ready||exporting)return [];
  return [...effects].filter(([,fx])=>fx.creative?.reactive&&fx.creative.kind!=='none').map(([id])=>id);
}
function captureSound(now,sample,phase,ids){
  if(!ids.length){finishSoundCapture();return;}
  if(soundCapture&&(soundCapture.duration!==project.durationMs||soundCapture.ids.join()!==ids.join()))finishSoundCapture();
  if(!soundCapture)soundCapture={ids,start:now,duration:project.durationMs,samples:Array(SOUND_BINS).fill(null)};
  const c=soundCapture;c.samples[Math.min(SOUND_BINS-1,Math.floor(phase*SOUND_BINS))]=audioEnergy(sample);
  if(now-c.start>=c.duration){finishSoundCapture();}
}
async function saveGenerated(generated){
  if(!generated||pending||gesture)return;
  const phase=editorPhase,asset=assets.addCanvas(generated.canvas,generated.name,generated.matter);
  const clip=instantiate(asset,crypto.randomUUID());
  const before=snapshot();
  const creative=normalizeCreative({kind:phase==='animate'?(generated.matter.kind==='drawing'?'draw':'typewriter'):'none'});
  const fx={mode:0,intensity:.65,creative};
  if(generated.bounds&&phase!=='cut'){
    const b=generated.bounds,k=b.width/asset.width;
    clip.transform={...clip.transform,x:b.x,y:b.y,scaleX:k,scaleY:b.height/asset.height};
  }
  pending=true;refresh();message('Keeping fragment…');
  try{
    // One independent reusable fragment; a scene instance can subsequently change without changing the saved copy.
    const libraryClip=structuredClone(clip);libraryClip.transform=instantiate(asset,'preview').transform;
    const doc=createDocument({project:createProject([libraryClip],project.durationMs),assets:[assetRecord(asset)],effects:[[clip.id,fx]],selected:clip.id,binder,look:'neutre',cadence,materialStyle,symbols:availableSymbols});
    const encoded=await encodeMedia(doc,assets,blob=>mediaStore.put(blob));
    await projectStore.save({id:crypto.randomUUID(),name:clip.name,kind:'matter',document:encoded,thumbnail:matterThumbnail([libraryClip],id=>assets.get(id))});
    ink=null;
    if(generated.matter.kind==='drawing')learning?.event('drawing-kept');
    if(phase!=='cut'){
      // A drawing follows the scene coordinates even while an animated group is moving.
      focusId=null;project.roots.push(clip);selected=clip.id;effects.set(clip.id,fx);edited(before);
      if(phase==='animate'){workshop='compose';tool='record';resumeLoop();}
    }else{assets.remove(asset.id);paletteTab='fragments';}
    message(phase==='cut'?'Saved in Library → Fragments.':'Fragment saved automatically.');void refreshLibrary();
  }catch(e){if(!walk().some(({clip})=>clip.assetId===asset.id))assets.remove(asset.id);message('Could not save fragment: '+e.message);}
  finally{pending=false;refresh();render();}
}

const autosave=new AutosaveQueue({
  canRun:()=>!pending&&!gesture&&!exporting&&!film?.busy,
  write:saveAutomatically,
  onState:(state,error)=>{
    const el=$('autosave-state');el.dataset.state=state;
    el.textContent=({dirty:'Saving…',saving:'Saving…',saved:'Saved',error:'Not saved'})[state];
    if(error){el.title='Local autosave failed: '+error.message;message('Autosave failed: '+error.message+' — retry by opening Export.');}
    else el.title='Automatically saved on this device';
  }
});
function rememberScene(id){try{if(id)localStorage.setItem(ACTIVE_SCENE_KEY,id);else localStorage.removeItem(ACTIVE_SCENE_KEY);}catch{}}
function markScene(){if(currentId||project.roots.length)autosave.mark('scene');}
function markPalette(){autosave.mark('palette');}
function markEdited(before){
  markScene();
  if(!before||JSON.stringify(before.reserve)!==JSON.stringify(reserve)||JSON.stringify(before.availableSymbols)!==JSON.stringify(availableSymbols)||JSON.stringify(before.materialStyle)!==JSON.stringify(materialStyle))markPalette();
}

let editorPhase='cut',focusId=null,navigating=false,preview=false,holdTimer=null,lastTap=null,cutView=null;
let quietTimer=null,frozenPulse=null;
const layerThumbs=new WeakMap();
let toolsOpen=false,timelineOpen=false,phaseOpen=false,freeView=false,lastDrawerProposal=null;
const stopHold=()=>{clearTimeout(holdTimer);holdTimer=null;};
const client=()=>cutter??=new CutterClient();
const source=()=>assets.get(cutSource);
const activeProject=()=>workshop==='cut'?cutProject:project;
let statusTimer=null;
const message=text=>{
  const status=$('status');status.textContent=text;clearTimeout(statusTimer);
  // Success notices should not cover a picture indefinitely. Keep problems
  // visible until another action replaces them.
  if(text&&!/error|unavailable|missing|failed|cancel|reject|invalid|could not|cannot/i.test(text))
    statusTimer=setTimeout(()=>{if(status.textContent===text&&!pending&&!gesture&&!exporting&&!film?.busy)status.textContent='';},4200);
};
const walk=(clips=project.roots,depth=0)=>clips.flatMap(clip=>[{clip,clips,depth},...walk(clip.children,depth+1)]);
const selection=()=>walk().find(x=>x.clip.id===selected);
const selectedFrame=()=>renderer.frames.find(f=>f.id===selected);
const level=()=>focusId?walk().find(x=>x.clip.id===focusId)?.clip:null;
const levelRoots=()=>level()?.children??project.roots;
const scopePick=frame=>scopeFrame(renderer.frames,frame,focusId);
const pickMatter=point=>scopePick(renderer.pick(point,scopeIds(renderer.frames,focusId)));
function syncFocus(){
  if(focusId&&!level())focusId=null;
  if(selected&&!levelRoots().some(clip=>clip.id===selected))selected=null;
}
// Chrome is independent of the canvas and never changes pointer mapping.
function syncGestureChrome(){
  document.body.classList.toggle('chrome-gesture',gestureHidesChrome(gesture));
}
function wakeChrome(){
  document.body.classList.remove('chrome-quiet');clearTimeout(quietTimer);
  quietTimer=setTimeout(()=>{
    // Do not dim pending work, validation, active tools, or open drawers.
    const drawer=toolsOpen||timelineOpen||phaseOpen||['reserve-tray','matter-menu','project-menu','pieces-panel','radial-menu'].some(id=>!$(id).hidden);
    if(canQuietChrome({gesture,pending,proposal:visibleProposal(),busy:exporting||film?.busy,drawer,dialog:$('sheet').open,activeTool:$('action-strip').classList.contains('tool-active')}))
      document.body.classList.add('chrome-quiet');
  },3500);
}
function closePanels(){
  if(contextMaterial)hideReserveContext();
  if(film&&!$('reserve-tray').hidden)film.pickerIds=[];
  phaseOpen=false;$('radial-menu').hidden=true;
  for(const [panel,button] of [['reserve-tray','reserve-toggle'],['matter-menu','matter-toggle'],['project-menu','project-toggle'],['pieces-panel','pieces-toggle']]){
    $(panel).hidden=true;$(button).setAttribute('aria-expanded','false');
  }
  syncDrawers();
}
function syncDrawers(){
  syncGestureChrome();wakeChrome();
  $('phase-toggle').textContent=({cut:'Cut',compose:'Stick',animate:'Loop',mount:'Export'})[editorPhase]+' '+(phaseOpen?'▴':'▾');
  setControlIcon($('phase-toggle'),editorPhase==='mount'?'export':editorPhase,({cut:'Cut',compose:'Stick',animate:'Loop',mount:'Export'})[editorPhase]+' — steps');
  $('phase-toggle').setAttribute('aria-expanded',String(phaseOpen&&!freeView));
  $('phase-tabs').hidden=freeView||preview;
  updateInkUI();
  $('top-library').setAttribute('aria-expanded',String(!$('reserve-tray').hidden));
  $('top-library').disabled=!!gesture||pending||exporting||!!film?.busy;
  $('top-keep').disabled=!!gesture||pending||exporting||!!film?.busy;
  $('top-keep').hidden=true;
  $('film-save-state').hidden=editorPhase!=='mount';
  $('mode-toggle').disabled=!!film?.busy;
  $('film-current-formats').hidden=editorPhase!=='mount'||!project.roots.length;
  $('film-export-image').disabled=$('film-export-project').disabled=!!film?.busy||!project.roots.length;
  const cutReady=editorPhase==='cut'&&workshop==='cut'&&!!source();
  const activeSettings=workshop==='animate'&&['erase','typo','frames','flow'].includes(tool);
  $('tool-drawer').hidden=!(cutReady||activeSettings&&toolsOpen)||editorPhase==='mount';
  $('action-strip').hidden=!contextVisible({montage:editorPhase==='mount',activeTool:$('action-strip').classList.contains('tool-active'),selection:!$('selection-actions').hidden,source:workshop==='cut'&&!!source(),toolsOpen:cutReady||toolsOpen});
  $('tools-toggle').hidden=true;
  $('tools-toggle').setAttribute('aria-expanded',String(toolsOpen));
  $('tools-toggle').textContent=toolsOpen?'Tools ▾':'Tools ▴';
  const montage=editorPhase==='mount';
  $('library-handle').hidden=true;$('library-handle').disabled=pending||!!gesture;
  if(montage){$('undo-top').disabled=!!film?.busy||!film?.history.canUndo;$('redo-top').disabled=!!film?.busy||!film?.history.canRedo;for(const id of ['phase-cut','phase-compose','phase-mount'])$(id).disabled=!!film?.busy;$('phase-animate').disabled=!!film?.busy||!project.roots.length;}
  const timelineAvailable=expert&&editorPhase==='animate'&&workshop!=='cut';
  $('timeline-toggle').hidden=!timelineAvailable;
  $('timeline-toggle').setAttribute('aria-controls',montage?'film-panel':'timeline-drawer');
  $('timeline-drawer').hidden=montage||!timelineAvailable||!timelineOpen;
  $('film-panel').hidden=!montage;
  $('film-play').hidden=!montage;
  $('phase-toggle').disabled=montage&&!!film?.busy;
  if(montage){$('fullscreen-toggle').disabled=!!film?.busy;$('timeline-toggle').disabled=!!film?.busy;}else $('timeline-toggle').disabled=false;
  $('timeline-toggle').setAttribute('aria-expanded',String(timelineAvailable&&timelineOpen));
  $('timeline-toggle').textContent=(montage?'Film':'Layers')+(timelineOpen?' ▾':' ▴');
  setControlIcon($('timeline-toggle'),montage?'mount':'layers',montage?'Film':'Layers');
  document.body.classList.toggle('free-view',freeView);
  $('fullscreen-toggle').setAttribute('aria-pressed',String(freeView));
  $('fullscreen-toggle').setAttribute('aria-label',freeView?'Show controls':'Hide controls');
  $('fullscreen-toggle').title=freeView?'Show controls':'Hide controls';
  $('fullscreen-toggle').textContent=freeView?'▣':'⛶';
  setControlIcon($('fullscreen-toggle'),freeView?'collapse':'expand',freeView?'Show controls':'Hide controls');
  learning?.render();
}
function togglePanel(panel,button){
  const show=$(panel).hidden;closePanels();$(panel).hidden=!show;$(button).setAttribute('aria-expanded',String(show));if(panel==='reserve-tray')$('top-library').setAttribute('aria-expanded',String(show));
}
// A small moving sample makes a named preset legible without touching the scene.
function renderEffectTiles(selectId,gridId){
  const select=$(selectId),grid=$(gridId);grid.replaceChildren();
  for(const option of select.options){
    const button=document.createElement('button');button.type='button';button.className='effect-tile';
    const sample=document.createElement('span');sample.className='effect-demo';sample.dataset.effect=option.value;sample.setAttribute('aria-hidden','true');
    const shape=document.createElement('span');shape.textContent=['typewriter','wave','scatter'].includes(option.value)?'Ab':option.value==='none'||option.value==='keep'?'—':['draw','erase','liveInk'].includes(option.value)?'∿':'◆';
    sample.append(shape);const name=document.createElement('span');name.textContent=option.value==='keep'?'Current':option.textContent;
    button.append(sample,name);button.setAttribute('aria-pressed',String(option.value===select.value));
    button.onclick=()=>{select.value=option.value;for(const entry of grid.children)entry.setAttribute('aria-pressed',String(entry===button));};
    grid.append(button);
  }
}
function openMatter(){
  if(!selection()||workshop==='cut')return;
  closePanels();$('matter-menu').hidden=false;$('matter-toggle').setAttribute('aria-expanded','true');refresh();
}
function openRadial(point){
  const item=selection();if(!item||workshop!=='compose'||pending||preview||freeView)return;
  closePanels();const menu=$('radial-menu'),center=radialCenter(point,innerWidth,innerHeight);
  menu.style.left=center.x+'px';menu.style.top=center.y+'px';
  const group=$('radial-group'),enter=item.clip.children.length>0;
  group.textContent=enter?'Enter':'Group all';group.setAttribute('aria-label',group.textContent);group.disabled=!enter&&(editorPhase!=='compose'||levelRoots().length<2);
  menu.hidden=false;wakeChrome();
}
function enterMatter(){
  if(gesture||pending)return;lastTap=null;
  const item=selection();if(!item?.clip.children.length)return;
  focusId=item.clip.id;let carrier=item.clip;while(carrier.children.length===1&&carrier.children[0].mask&&maskEmpty(carrier.children[0].mask)&&carrier.children[0].children.length){carrier=carrier.children[0];focusId=carrier.id;}selected=null;closePanels();setWorkshop('compose',{play:editorPhase==='animate'?clock.playing:undefined});refresh();render();
}
function leaveMatter(){
  if(gesture||pending)return;lastTap=null;
  const frame=renderer.frames.find(f=>f.id===focusId);
  selected=focusId;focusId=frame?.parentId??null;closePanels();refresh();render();
}
function centerForLevel(){
  const v=renderer.view,c=renderer.canvas;
  const point={x:(c.clientWidth/2-v.x)/v.scale,y:(c.clientHeight/2-v.y)/v.scale};
  return focusId?(renderer.frames.find(f=>f.id===focusId)?.unmap(point)??point):point;
}
const effect=()=>{const e=effects.get(selected)??{mode:0,intensity:.65};return {...e,mode:e.mode===3?0:e.mode,heal:'off'};};
const viewPhase=(now=performance.now())=>stopMotionPhase(clock.phase(now),project.durationMs,cadence);
const directLoop=()=>editorPhase==='animate'&&!preview&&!freeView&&!navigating&&!dream.voyage&&(workshop==='compose'||workshop==='animate'&&tool==='record');
function freezeLoopSelection(){
  const wasPlaying=freezeDisplayedLoop(clock,lastRenderedPhase,performance.now());
  if(wasPlaying||frozenPulse===null)frozenPulse=musicPulse;
  if(wasPlaying&&audioState?.blob)audio.pause();
  syncPlay();return wasPlaying;
}
function resumeLoop(){
  const now=performance.now();
  if(!clock.playing&&audioState?.blob)audio.playAt(clock.phase(now)*project.durationMs,{loop:true});
  frozenPulse=null;clock.play(now);syncPlay();
}
function selectLoopLayer(id){
  if(pending||gesture)return;
  freezeLoopSelection();selected=id;closePanels();refresh();render();learning?.event('loop-frozen');
}
function snapshot(){
  return structuredClone({roots:project.roots,reserve,materialStyle,availableSymbols,shapeState,cutMethod:$('cut-method').value,shapes,effects,selected,focusId,editorPhase,cutSource,proposal,shapeDraft,correction,workshop,tool,model,magnet,cadence,binder,look,dream,duration:project.durationMs,phase:clock.phase(performance.now()),playing:clock.playing});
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
function edited(before){if(before){history.commit(before);pruneAssets();markEdited(before);}}
function restore(s){
  if(!s)return;frozenPulse=null;focusId=s.focusId??null;editorPhase=s.editorPhase??'compose';closePanels();
  project.roots.splice(0,project.roots.length,...s.roots);reserve.splice(0,reserve.length,...s.reserve);
  materialStyle=normalizeMaterialStyle(s.materialStyle);availableSymbols=normalizeSymbols(s.availableSymbols);assets.setStyle(materialStyle);thumbs.clear();thumbStyles.clear();
  shapeState=s.shapeState??{id:'circle',x:.5,y:.5,size:.6,angle:0};$('cut-method').value=s.cutMethod??'lasso';$('shape-size').value=Math.round(shapeState.size*100);$('shape-angle').value=Math.round(shapeState.angle*180/Math.PI);
  shapes.clear();for(const [id,v] of s.shapes)shapes.set(id,v);
  effects.clear();for(const [id,v] of s.effects)effects.set(id,v);
  ({selected,cutSource,proposal,correction,workshop,tool,model,magnet,cadence}=s);shapeDraft=!!s.shapeDraft;shapePreview=null;cutHistory.clear();if(shapeDraft&&source())updateShape();if(workshop!=='cut'){workshop='compose';tool='record';}navigating=false;look=s.look??DEFAULT_PRESET;
  typo=null;dream=s.dream?structuredClone(s.dream):{frames:[],selectedId:null,voyage:false,tool:'draw'};invalidateDream();
  const a=source();cutProject.roots.splice(0,cutProject.roots.length);
  if(a){const scale=sceneFit(a.width,a.height);cutProject.roots.push(instantiate(a,'cut-'+a.id,{x:SCENE.width/2,y:SCENE.height/2,scaleX:scale,scaleY:scale}));}
  const now=performance.now();clock.pause(now);project.durationMs=s.duration;clock.setDuration(s.duration,now);clock.seek(s.phase,now);if(s.playing&&editorPhase==='animate'&&workshop!=='cut')clock.play(now);
  if(audioState?.blob&&editorPhase==='animate'){if(clock.playing)audio.playAt(clock.phase(now)*project.durationMs,{loop:true});else audio.pause();}
  setControlIcon($('play'),clock.playing?'pause':'play',clock.playing?'Pause':'Play');
  $('play').textContent=clock.playing?'Pause':'Play';$('play').ariaLabel=clock.playing?'Pause':'Play';
  intensityBefore=null;refresh();render();if(workshop!=='cut')drawMask();pruneAssets();
}
function handlesAvailable(){return !ink&&['compose','animate'].includes(editorPhase)&&!clock.playing&&selected&&!preview&&!exporting&&!freeView&&!navigating&&!dream.voyage&&(workshop==='compose'||(workshop==='animate'&&tool==='record'));}
function currentHandles(){return handlesAvailable()?handleLayout(renderer.frames,selected,id=>assets.get(id),renderer.view,renderer.canvas.clientWidth,renderer.canvas.clientHeight):null;}
function drawMask(){
  if(!maskCanvas)return;
  const host=$('stage'),dpr=Math.min(devicePixelRatio||1,2),w=host.clientWidth,h=host.clientHeight;
  if(maskCanvas.width!==Math.round(w*dpr)||maskCanvas.height!==Math.round(h*dpr)){
    maskCanvas.width=Math.round(w*dpr);maskCanvas.height=Math.round(h*dpr);maskCanvas.style.width=w+'px';maskCanvas.style.height=h+'px';
  }
  const ctx=maskCanvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,maskCanvas.width,maskCanvas.height);
  if(ink){const v=renderer.view,k=v.scale*dpr;ctx.setTransform(k,0,0,k,v.x*dpr,v.y*dpr);paintStrokes(ctx,ink.strokes);return;}
  if(handlesAvailable())drawHandles(ctx,currentHandles(),dpr);
  if(typo&&workshop!=='cut'){
    const frame=typoFrame(),asset=frame&&assets.get(frame.clip.assetId);
    if(frame&&asset){
      const v=renderer.view,k=v.scale*dpr;
      ctx.setTransform(k,0,0,k,v.x*dpr,v.y*dpr);
      ctx.translate(typo.x,typo.y);ctx.rotate(typo.angle);
      const lines=typo.text.split('\n');
      const size=fitFontSize({text:typo.text,font:typo.font,size:typo.size*asset.height,width:asset.width,height:asset.height})*Math.hypot(frame.world[0],frame.world[1]);
      ctx.font=fontCss(typo.font,size);ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='rgba(201,120,80,.32)';ctx.strokeStyle='rgba(120,60,40,.85)';ctx.lineWidth=Math.max(1,.8/k);
      for(const [i,line] of lines.entries()){
        const dy=(i-(lines.length-1)/2)*size*1.2;
        ctx.fillText(line,0,dy);ctx.strokeText(line,0,dy);
      }
    }
  }
  if(gesture?.kind==='dream-frame'){
    const v=renderer.view,k=v.scale*dpr;
    ctx.setTransform(k,0,0,k,v.x*dpr,v.y*dpr);
    ctx.setLineDash([6/v.scale,4/v.scale]);ctx.lineWidth=1.6/v.scale;ctx.strokeStyle='#b45f45';
    ctx.strokeRect(gesture.start.x,gesture.start.y,gesture.current.x-gesture.start.x,gesture.current.y-gesture.start.y);
    ctx.setLineDash([]);
  }
  if(lensOn()&&!dream.voyage&&dream.frames.length){
    const v=renderer.view,k=v.scale*dpr;
    ctx.setTransform(k,0,0,k,v.x*dpr,v.y*dpr);
    const cw=renderer.canvas.clientWidth/v.scale,ch=renderer.canvas.clientHeight/v.scale;
    dream.frames.forEach((frame,index)=>{
      const w=cw/frame.transform.scale,h=ch/frame.transform.scale,active=frame.id===dream.selectedId;
      ctx.lineWidth=1.6/v.scale;ctx.strokeStyle=active?'#b45f45':'rgba(60,50,45,.5)';
      ctx.strokeRect(frame.transform.x-w/2,frame.transform.y-h/2,w,h);
      ctx.fillStyle=active?'#b45f45':'rgba(60,50,45,.7)';ctx.font=`600 ${Math.max(10,12/v.scale)}px ui-sans-serif, system-ui`;
      ctx.fillText('C'+(index+1),frame.transform.x-w/2+5/v.scale,frame.transform.y-h/2+16/v.scale);
    });
  }
  const a=source(),f=renderer.frames[0],shown=visibleProposal();if(workshop!=='cut'||!shown||!a||!f)return;
  maskPreview.width=shown.width;maskPreview.height=shown.height;
  const pc=maskPreview.getContext('2d'),im=pc.createImageData(shown.width,shown.height);
  for(let i=0;i<shown.mask.length;i++){im.data[i*4]=223;im.data[i*4+1]=101;im.data[i*4+2]=58;im.data[i*4+3]=Math.round(shown.mask[i]*.48);}
  pc.putImageData(im,0,0);
  const [m,b,c,d,e,y]=f.world,v=renderer.view,k=v.scale*dpr;
  ctx.setTransform(m*k,b*k,c*k,d*k,(e*v.scale+v.x)*dpr,(y*v.scale+v.y)*dpr);
  ctx.drawImage(maskPreview,-a.width/2,-a.height/2,a.width,a.height);
  // In subtract mode the draft can lie outside the current mask: draw its
  // contour as well so the handle remains visible everywhere on the photo.
  if(shapeDraft&&symbolOf(shapeState.id)){
    const side=Math.min(a.width,a.height)*shapeState.size;ctx.save();ctx.translate((shapeState.x-.5)*a.width,(shapeState.y-.5)*a.height);ctx.rotate(shapeState.angle);ctx.scale(side/100,side/100);ctx.translate(-50,-50);
    const outline=new Path2D(symbolOf(shapeState.id).path);ctx.lineWidth=200/Math.max(1,side*k);ctx.strokeStyle=correction==='subtract'?'#d33542':'#168057';ctx.setLineDash([3,2]);ctx.stroke(outline);ctx.restore();
  }
}
const render=(now=performance.now())=>{
  if(editorPhase==='mount'){film?.draw();return;}
  const lasso=gesture?.kind==='lasso'&&!gesture.correcting?gesture.points:[];
  const phase=workshop==='cut'?0:viewPhase(now);lastRenderedPhase=phase;
  const liveIds=liveSoundIds(),sample=audioState&&(audioState.reactivity>0||liveIds.length)?audio.sample():null;
  const reaction=sample&&audioState?.reactivity>0?reactivityGain(sample,audioState.reactivity):null;
  captureSound(now,sample,clock.phase(now),liveIds);
  musicPulse=gesture?.frames?gesture.pulse:directLoop()&&!clock.playing&&frozenPulse!==null?frozenPulse:(reaction?.pulse??1);
  const dreamPhase=lensOn()||exporting?clock.phase(performance.now()):phase;
  const camera=dreamCamera(dreamPhase);
  const focusIds=focusId&&!preview&&!exporting&&!freeView&&workshop!=='cut'&&level()?new Set(walk([level()]).map(({clip})=>clip.id)):null;
  const mix=camera&&dreamPlan?styleMixAt(dreamPlan,dream.frames,dreamPhase):null;
  const grade=gradeFor(mix,mix?mix.t:0);
  renderer.render(activeProject(),phase,workshop==='cut'||preview||exporting||freeView?null:(gesture||workshop==='compose'||!selectedFrame()?.clip.tracks.length?selected:null),effects,lasso,shapes,{pulse:musicPulse,grade:workshop==='cut'?gradeOf('neutre'):grade,camera,focusIds,staticCreative:editorPhase!=='animate'&&!preview&&!exporting,audioSample:liveIds.length?sample:null,audioSampleIds:liveIds});
  if(!dream.voyage)drawMask();
  else if(maskCanvas)maskCanvas.getContext('2d').clearRect(0,0,maskCanvas.width,maskCanvas.height);
};
const lerp=(a,b,t)=>a+(b-a)*t;
// The varnish is a filter chain: rebuilding it every frame costs ~150 ms on a
// software GPU. Sixteen steps per passage is invisible on top of the 8 fps
// matter and keeps the projection smooth.
const STEPS=16;
// A grade object is rebuilt only when the mix actually moves: a static dwell
// keeps the same object, so no uniform churn while the camera breathes.
let gradeMemo=null;
function gradeFor(mix,t){
  const key=!mix?'look:'+look:mix.from.grade===mix.to.grade?mix.from.grade
    :mix.from.grade+'>'+mix.to.grade+':'+Math.round(t*STEPS);
  if(gradeMemo?.key===key)return gradeMemo.grade;
  const grade=!mix?gradeOf(look):mix.from.grade===mix.to.grade?gradeOf(mix.from.grade)
    :mixGrade(gradeOf(mix.from.grade),gradeOf(mix.to.grade),t);
  gradeMemo={key,grade};
  return grade;
}
function mixGrade(a,b,t){
  const out={...a};
  for(const key of Object.keys(a))out[key]=Array.isArray(a[key])?a[key].map((v,i)=>lerp(v,b[key][i],t)):lerp(a[key],b[key],t);
  return out;
}
function thumbnail(asset){
  const key=asset.id+'|'+materialStyle.mode+'|'+materialStyle.intensity;
  if(thumbs.has(key))return thumbs.get(key);
  const c=document.createElement('canvas'),k=Math.min(1,112/Math.max(asset.source.width,asset.source.height));c.width=Math.max(1,Math.round(asset.source.width*k));c.height=Math.max(1,Math.round(asset.source.height*k));
  c.getContext('2d').drawImage(assets.styleCanvas(asset.id,true),0,0,c.width,c.height);
  const url=c.toDataURL();thumbs.set(key,url);return url;
}
function showSource(asset){
  if(!asset)return;
  cutSource=asset.id;resetCutSelection();shapeState={...shapeState,x:.5,y:.5};
  const scale=sceneFit(asset.width,asset.height);
  cutProject.roots.splice(0,cutProject.roots.length,instantiate(asset,'cut-'+asset.id,{x:SCENE.width/2,y:SCENE.height/2,scaleX:scale,scaleY:scale}));
  refresh();render();
}
function placeAsset(asset,offset=0){
  const clip=instantiate(asset,crypto.randomUUID());
  const center=centerForLevel();clip.transform.x+=center.x-SCENE.width/2;clip.transform.y+=center.y-SCENE.height/2;
  // Keep complementary pieces in their common source coordinates. Repeated
  // copies receive a short offset so they remain independently selectable.
  const copies=levelRoots().filter(c=>c.assetId===asset.id).length;
  clip.transform.x+=Math.min(copies,5)*16;clip.transform.y+=Math.min(copies,5)*16;
  clip.transform.x+=offset;clip.transform.y+=offset;
  levelRoots().push(clip);selected=clip.id;return clip;
}
function addToScene(asset,event=null){
  if(pending||gesture)return;
  if(editorPhase==='mount')switchPhase('compose');
  const before=snapshot();if(!['compose','animate'].includes(editorPhase)||workshop!=='compose')switchPhase('compose');
  if(editorPhase==='animate')freezeLoopSelection();
  const clip=placeAsset(asset);if(event){const raw=renderer.scenePoint(event),p=focusId?(renderer.frames.find(f=>f.id===focusId)?.unmap(raw)??raw):raw;clip.transform.x=p.x;clip.transform.y=p.y;}edited(before);closePanels();refresh();render();message('Object added.');
}
// A frame is a rectangle of the universe; the camera is its inverse. Styles
// only weigh dwells and shape the drift, so nothing new is compiled.
function dreamCamera(phase){
  if(!dream.frames.length)return null;
  const active=exporting||(lensOn()&&dream.voyage);
  if(!active)return null;
  if(!dreamPlan)dreamPlan=planDream(dream.frames);
  const camera=cameraAt(dreamPlan,dream.frames,phase);
  if(!camera)return null;
  const w=renderer.canvas.clientWidth,h=renderer.canvas.clientHeight;
  return {scale:camera.scale,x:camera.x+w/2,y:camera.y+h/2};
}
// Drawing a rectangle on the universe defines the frame: its width, its centre
// and therefore the zoom the camera will take to fill the export window.
function frameFromRect(a,b){
  const w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);
  if(w<8||h<8)return null;
  const view=renderer.view;
  return createDreamFrame({id:crypto.randomUUID(),x:(a.x+b.x)/2,y:(a.y+b.y)/2,
    scale:renderer.canvas.clientWidth/w,styleId:$('dream-style').value||'contempler'});
}
function captureDreamFrame(){
  const view=renderer.view,w=renderer.canvas.clientWidth,h=renderer.canvas.clientHeight;
  const frame=createDreamFrame({id:crypto.randomUUID(),x:(w/2-view.x)/view.scale,y:(h/2-view.y)/view.scale,
    scale:view.scale,styleId:$('dream-style').value||'contempler'});
  const before=snapshot();
  dream.frames.push(frame);dream.selectedId=frame.id;invalidateDream();
  edited(before);refresh();render();
  message('Frame C'+dream.frames.length+' placed on your current view.');
}
function setWorkshop(next,{play=editorPhase==='animate'||preview}={}){
  if(pending||gesture)return;
  if(next==='cut'&&workshop!=='cut'){cutView=renderer.view;renderer.resetView();}
  if(next!=='cut'&&workshop==='cut'&&cutView){renderer.setView(cutView);cutView=null;}
  if(next!==workshop||next!=='cut')resetCutSelection();workshop=next;tool='record';typo=null;navigating=false;closePanels();
  if(next!=='animate'&&dream.voyage){dream.voyage=false;$('dream-play').setAttribute('aria-pressed','false');}
  const now=performance.now();
  if(next!=='cut'&&play){clock.play(now);frozenPulse=null;}else clock.pause(now);
  syncPlay();
  
  refresh();render();if(next!=='cut')drawMask();message('');
}
function syncPlay(){
  setControlIcon($('play'),clock.playing?'pause':'play',clock.playing?'Pause':'Play');
  $('play').textContent=clock.playing?'Pause':'Play';
  $('play').ariaLabel=clock.playing?'Pause':'Play';
  $('loop-hint').textContent=clock.playing?'Tap to freeze · Drag to loop':'Frozen · Drag to loop';
}
function switchPhase(next){
  if(ink)return;finishSoundCapture();
  flushMaterialStyle();
  if(pending||gesture||preview||exporting||film?.busy||next===editorPhase&&next==='mount')return;
  const leavingFilm=editorPhase==='mount';if(leavingFilm){film.leave();freeView=false;}
  if(next==='mount'){const host=$('stage'),reference={width:host.clientWidth,height:host.clientHeight};clock.pause(performance.now());audio.pause();editorPhase=next;timelineOpen=true;toolsOpen=false;freeView=false;closePanels();refresh();if(maskCanvas)maskCanvas.getContext('2d').clearRect(0,0,maskCanvas.width,maskCanvas.height);film.enter(currentId,reference,{seed:!practiceSession});learning?.event('phase-mount');return;}
  if(next==='animate'&&audioState?.blob)audio.playAt(0,{loop:true});
  editorPhase=next;lastTap=null;phaseOpen=false;toolsOpen=false;timelineOpen=false;
  if(leavingFilm){document.body.dataset.phase=next;const host=$('stage');renderer.resize(host.clientWidth,host.clientHeight);renderer.setView(film.previousView);}
  if(next==='animate'){syncFocus();if(!levelRoots().some(c=>c.id===selected))selected=levelRoots().at(-1)?.id??null;}
  setWorkshop(next==='cut'?'cut':'compose');
  learning?.event('phase-'+next);
}
function refresh(){
  document.body.dataset.phase=editorPhase;
  $('phase-mount').setAttribute('aria-pressed',String(editorPhase==='mount'));
  $('phase-mount').disabled=pending||!!gesture||!!film?.busy;
  if(editorPhase==='mount'){
    for(const id of ['phase-cut','phase-compose','phase-animate']){$(id).setAttribute('aria-pressed','false');$(id).disabled=!!film?.busy;}
    $('phase-animate').disabled=!project.roots.length||!!film?.busy;
    $('empty').hidden=true;syncDrawers();return;
  }
  $('project-duplicate').disabled=pending||!!gesture||!project.roots.length;
  $('save-scene').hidden=true;$('save-scene').disabled=pending||!!gesture||!project.roots.length;
  $('project-settings').hidden=editorPhase!=='animate';$('frames-toggle').hidden=editorPhase!=='animate';$('sound-open').hidden=editorPhase!=='animate';
  $('navigate-toggle').hidden=editorPhase!=='compose';$('look-toggle').hidden=editorPhase==='cut';
  $('save-shortcut').hidden=true;$('project-name').hidden=editorPhase==='cut';$('scene-library').hidden=true;
  $('empty').hidden=!!ink||activeProject().roots.length>0;
  $('undo-top').disabled=pending||!!gesture||(!history.canUndo&&!(workshop==='cut'&&(shapeDraft||cutHistory.canUndo)));$('redo-top').disabled=pending||!!gesture||(!history.canRedo&&!(workshop==='cut'&&cutHistory.canRedo));
  $('cadence').value=String(cadence);$('duration').value=project.durationMs/1000;
  $('model').setAttribute('aria-pressed',String(model));$('magnet').setAttribute('aria-pressed',String(magnet));
  $('empty').querySelector('strong').textContent=editorPhase==='cut'?'Cut an image':'Build a collage';
  $('empty').querySelector('span').textContent=editorPhase==='cut'?'Choose an image from the library to cut.':'Open Library and tap a fragment to add it.';
  $('start-import').textContent='Open Library';
  $('cut-actions').hidden=workshop!=='cut'||!source();$('compose-actions').hidden=editorPhase!=='compose'||workshop!=='compose';
  const method=$('cut-method').value,shapeMode=method==='shape',hasBase=hasSelection(proposal);
  // An empty selection makes subtraction meaningless; keep Add as the safe default.
  if(!hasBase&&correction==='subtract'&&!gesture){correction='add';if(shapeDraft)updateShape();}
  $('correction').hidden=false;
  $('cancel-cut').hidden=importing||(!cutAnalysisPending&&!hasBase&&!shapeDraft);
  $('cancel-cut').textContent=cutAnalysisPending?'Stop analysis':'Clear selection';
  $('cancel-cut').disabled=!!gesture||pending&&!cutAnalysisPending;
  $('validate-cut').disabled=pending||!!gesture||!hasSelection(visibleProposal());
  $('cut-undo').disabled=pending||!!gesture||(!shapeDraft&&!cutHistory.canUndo);
  for(const b of document.querySelectorAll('[data-correction]')){b.setAttribute('aria-pressed',String(b.dataset.correction===correction));b.disabled=pending||!!gesture||(b.dataset.correction==='subtract'&&!hasBase);}
  $('cut-hint').textContent=cutAnalysisPending?'Finding the outline…':shapeMode?(shapeDraft?'Move or resize, then Apply shape or switch tools.':'Tap the photo to place a shape.'):method==='brush'?'Paint the area to add or subtract.':method==='magnetic'||method==='ai'?'Tap or brush the object to '+(correction==='add'?'select.':'remove.'):'Trace around the area to '+(correction==='add'?'add.':'subtract.');
  for(const id of ['cut-zoom-out','cut-fit','cut-zoom-in'])$(id).disabled=pending||!!gesture;
  $('shape-controls').hidden=!shapeMode||!source()||workshop!=='cut';
  $('cut-brush-controls').hidden=method!=='brush';
  $('cut-brush-size').disabled=pending||!!gesture;
  $('shape-apply').disabled=pending||!!gesture||!shapeDraft;
  $('cut-method').disabled=pending||!!gesture;
  for(const id of ['shape-choice','shape-size','shape-angle'])$(id).disabled=pending||!!gesture;
  const shapeChoice=$('shape-choice');
  if(shapeChoice.options.length!==availableSymbols.length||[...shapeChoice.options].some((o,i)=>o.value!==availableSymbols[i])){
    shapeChoice.replaceChildren(...availableSymbols.map(id=>new Option(symbolOf(id).name,id)));
  }
  if(availableSymbols.includes(shapeState.id))shapeChoice.value=shapeState.id;
  $('transport').hidden=editorPhase!=='animate'||workshop==='cut';$('scene-controls').hidden=workshop==='cut';
  if(!$('reserve-tray').hidden)renderPalette();
  $('clips').replaceChildren();
  syncFocus();
  for(const clip of [...levelRoots()].reverse()){
    const b=document.createElement('button');
    b.textContent=(walk([clip]).some(({clip:c})=>c.tracks.length||c.flow||shapes.get(c.id)?.keys?.length)?'↻ ':'')+clip.name+(clip.children.length?' · '+clip.children.length:'');b.title=clip.name;
    b.setAttribute('aria-pressed',String(clip.id===selected));
    b.onclick=()=>{if(gesture)return;selected=clip.id;closePanels();refresh();render();};
    $('clips').append(b);
  }
  const item=selection(),i=item?.clips.indexOf(item.clip)??-1;
  $('matter-toggle').disabled=!item||workshop==='cut'||pending;
  $('matter-name').textContent=item?.clip.name??'Object';
  $('matter-enter').disabled=!item?.clip.children.length;
  $('matter-copy-library').disabled=!item||pending;
  $('play').disabled=!!gesture||pending;
  for(const id of ['matter-cut','matter-stash','matter-copy','matter-erase','matter-flow','matter-text'])$(id).disabled=!item||pending;
  for(const id of ['matter-erase','matter-flow','matter-text','assisted-cut'])$(id).disabled=!item?.clip.assetId||pending;
  const ui=workbenchState({phase:editorPhase,workshop,tool,navigating,selected:!!item,children:!!item?.clip.children.length,empty:editorPhase==='cut'?!source():!project.roots.length});
  document.body.dataset.phase=editorPhase;
  $('phase-cut').setAttribute('aria-pressed',String(editorPhase==='cut'));$('phase-cut').disabled=!!gesture||pending;
  $('phase-compose').setAttribute('aria-pressed',String(editorPhase==='compose'));
  $('phase-animate').setAttribute('aria-pressed',String(editorPhase==='animate'));
  $('phase-compose').disabled=!!gesture||pending;$('phase-animate').disabled=!!gesture||pending||!project.roots.length;
  $('selection-name').textContent=item&&ui.idle?item.clip.name:'';
  $('selection-name').title=editorPhase==='animate'?'✥ Move · ↻ Rotate · ⤡ Resize':'';
  $('selection-actions').hidden=!ui.idle||!item;
  $('matter-cut').hidden=!ui.canCut;
  $('matter-effects').hidden=!ui.canRecord;$('matter-effects').disabled=!item||pending||!!gesture;
  $('matter-stash').hidden=true;$('matter-enter').hidden=!ui.canEnter;$('matter-toggle').hidden=!ui.canMore;
  $('matter-erase').hidden=editorPhase!=='compose';$('matter-text').hidden=editorPhase!=='compose';
  $('assisted-cut').hidden=true;$('matter-flow').hidden=true;
  $('brush-controls').hidden=ui.active!=='erase';
  $('pieces-toggle').hidden=workshop==='cut';$('pieces-toggle').textContent='Objects '+levelRoots().length;
  $('level-back').hidden=!focusId||!ui.idle;$('level-name').textContent=workshop==='cut'?'':level()?.name??'';
  $('add-photo').hidden=true;$('reserve-toggle').hidden=true;
  $('preview-toggle').hidden=editorPhase!=='animate';
  $('add-photo').disabled=!!gesture||pending;$('reserve-toggle').disabled=!!gesture||pending||!ui.idle;
  $('pieces-toggle').disabled=!ui.idle||pending||!!gesture;
  $('project-toggle').disabled=!!gesture||pending||(!ui.idle&&editorPhase!=='cut');
  $('export-open').hidden=editorPhase==='cut';$('export-open').disabled=!!gesture||pending||!ui.idle||!project.roots.length;
  $('preview-toggle').disabled=!preview&&(!!gesture||pending||!ui.idle);
  $('level-back').disabled=!!gesture||pending;
  $('done-tool').disabled=!!gesture||pending;
  $('done-tool').hidden=ui.idle||ui.active==='source';
  $('done-tool').textContent=ui.active==='record'?'Cancel':'Done';
  $('active-tool').textContent=gesture?.kind==='record'&&gesture.moved?'Recording… release to loop.':ui.hint;
  // Do not change the area used for touch mapping during an active gesture.
  $('action-strip').classList.toggle('tool-active',!ui.idle&&ui.active!=='source');

  $('cut-whole').disabled=!source()||pending;
  $('navigate-toggle').setAttribute('aria-pressed',String(navigating));
  $('frames-toggle').setAttribute('aria-pressed',String(lensOn()));
  $('frames-toggle').disabled=!project.roots.length;
  if(!item||workshop==='cut'){$('matter-menu').hidden=true;$('matter-toggle').setAttribute('aria-expanded','false');}
  $('up').disabled=i<0||i===item.clips.length-1;
  $('down').disabled=i<=0;$('remove').disabled=!item;
  $('group').disabled=levelRoots().length<2||editorPhase!=='compose';
  $('group-collage').hidden=editorPhase!=='compose';$('group-collage').disabled=levelRoots().length<2||!!gesture||pending||!ui.idle;$('ungroup').disabled=!item||!!item.clip.assetId||!item.clip.children.length;
  $('clear-flow').disabled=!item?.clip.flow;
  $('reset-loop').disabled=!item?.clip.tracks.length;
  $('fx').hidden=!item||editorPhase!=='animate';
  for(const id of ['up','down','ungroup'])$(id).hidden=editorPhase!=='compose';
  for(const id of ['matter-copy','remove'])$(id).hidden=!['compose','animate'].includes(editorPhase);
  $('clear-flow').hidden=true;$('reset-loop').hidden=editorPhase!=='animate';$('intensity').value=Math.round(effect().intensity*100);$('style').value=effect().mode;
  
  $('typo-controls').hidden=workshop==='cut'||tool!=='typo';
  $('dream-controls').hidden=workshop!=='animate'||tool!=='frames';
  const chosen=dream.frames.find(frame=>frame.id===dream.selectedId)??null;
  $('dream-remove').disabled=!chosen;$('dream-up').disabled=!chosen;$('dream-down').disabled=!chosen;
  $('dream-count').textContent=dream.frames.length?(dream.frames.length+' frame'+(dream.frames.length>1?'s':'')):'';
  if(chosen&&$('dream-style').value!==chosen.styleId&&document.activeElement!==$('dream-style'))$('dream-style').value=chosen.styleId;
  $('dream-play').disabled=dream.frames.length<1;
  $('dream-draw').setAttribute('aria-pressed',String(dream.tool==='draw'));
  $('dream-move').setAttribute('aria-pressed',String(dream.tool==='move'));
  
  $('binder-controls').hidden=workshop==='cut';
  $('preset').value=look;
  
  // A new contour must expose confirmation even after a fullscreen lasso.
  if(visibleProposal()&&visibleProposal()!==lastDrawerProposal){toolsOpen=true;freeView=false;}
  lastDrawerProposal=visibleProposal();
  if(['erase','typo','frames','flow'].includes(ui.active)&&!freeView)toolsOpen=true;
  $('fullscreen-toggle').disabled=!!gesture||exporting;
  refreshTimeline();refreshLoopLayers();syncDrawers();

}
function refreshTimeline(){
  const show=editorPhase==='animate'&&workshop!=='cut';
  $('timeline').hidden=!show;
  if(!show)return;
  $('timeline-duration').textContent=project.durationMs/1000+' s';
  const rows=$('timeline-rows');rows.replaceChildren();
  for(const row of timelineRows(levelRoots(),shapes)){
    const b=document.createElement('button');b.className='timeline-row';b.type='button';
    b.setAttribute('aria-pressed',String(row.id===selected));
    b.disabled=!!gesture||pending||workshop!=='compose';
    const name=document.createElement('span');name.textContent=row.name;name.title=row.name;
    const track=document.createElement('span');track.className='timeline-track'+(row.animated?' active':'');
    track.setAttribute('aria-label',row.animated?'Loop recorded':'Static layer');
    b.append(name,track);b.onclick=()=>selectLoopLayer(row.id);rows.append(b);
  }
  $('playhead').disabled=!!gesture||pending;
}
function refreshLoopLayers(){
  const show=editorPhase==='animate'&&workshop!=='cut'&&!preview;
  $('loop-controls').hidden=!show;
  if(!show)return;
  syncPlay();
  const strip=$('loop-layers'),scroll=strip.scrollLeft;
  strip.replaceChildren();
  for(const row of timelineRows(levelRoots(),shapes)){
    const clip=levelRoots().find(c=>c.id===row.id),button=document.createElement('button');
    button.type='button';button.className='loop-layer';button.title=row.name;
    button.setAttribute('aria-label','Select '+row.name);button.setAttribute('aria-pressed',String(row.id===selected));
    button.disabled=!!gesture||pending||!directLoop();
    // A cached masked preview identifies different cutouts of the same photo.
    const signature=JSON.stringify([materialStyle,...walk([clip]).map(({clip:c})=>[c.id,c.assetId,c.mask?.version,c.holes?.version,c.erase?.version,c.children.length])]);
    let cached=layerThumbs.get(clip);
    if(cached?.signature!==signature){
      cached={signature,url:matterThumbnail([clip],id=>assets.displayAsset(id),0)};layerThumbs.set(clip,cached);
    }
    if(cached.url){const img=document.createElement('img');img.src=cached.url;img.alt='';button.append(img);}
    const name=document.createElement('span');name.textContent=row.name;button.append(name);
    if(row.animated){const dot=document.createElement('i');dot.textContent='↻';dot.setAttribute('aria-hidden','true');button.append(dot);}
    button.onclick=()=>selectLoopLayer(row.id);strip.append(button);
  }
  strip.scrollLeft=scroll;
}
function setTool(next){
  if(gesture||workshop!=='animate')return;
  if(dream.voyage&&next!=='frames'){dream.voyage=false;$('dream-play').setAttribute('aria-pressed','false');}
  tool=next;message('');
  typo=next==='typo'?null:null;
  if(next==='typo')openTypo();
  refresh();render();
}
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
  selected=item.clips.at(-1)?.id??null;
  edited(before);refresh();render();
}
function existingPhoto(id){return reserve.some(key=>assets.get(key)?.matter?.catalogId===id);}
function existingSymbol(id){return reserve.some(key=>assets.get(key)?.matter?.symbolId===id);}
function makeSymbol(id){
  const existing=[...assets.ids()].map(key=>assets.get(key)).find(a=>a.matter?.symbolId===id);
  if(existing){if(!reserve.includes(existing.id)){reserve.push(existing.id);markPalette();}return existing;}
  const symbol=symbolOf(id);return assets.addCanvas(symbolCanvas(id),symbol.name,{kind:'symbol',symbolId:id});
}
async function importSelection({photos=[],symbols=[],files=[],cutouts=[]}){
  if(pending||gesture)return ['Terminez le geste en cours.'];
  const before=snapshot();pending=true;importing=true;refresh();message('Preparing library…');const errors=[];let added=0,fragmentAdded=0;
  try{
    for(const entry of photos){
      if(existingPhoto(entry.id))continue;
      try{const response=await fetch(photoURL(entry));if(!response.ok)throw new Error('Image unavailable offline.');
        const blob=await response.blob(),asset=await assets.import(new File([blob],entry.label+'.webp',{type:'image/webp'}));asset.name=entry.label;asset.matter={kind:'photo',catalogId:entry.id};reserve.push(asset.id);added++;
      }catch(error){errors.push(entry.label+' : '+error.message);}
    }
    for(const {file,entry} of cutouts)try{
      const result=await keepWebCutout({entry,file,assets,projectStore,
        makeDocument(asset){
          const clip=instantiate(asset,crypto.randomUUID());
          const document=createDocument({project:createProject([clip],project.durationMs),assets:[assetRecord(asset)],selected:clip.id,binder,look:'neutre',cadence,materialStyle,symbols:availableSymbols});
          return {document,clip};
        },
        makeThumbnail:clip=>matterThumbnail([clip],id=>assets.get(id)),
        saveRecord:storeAutoRecord
      });
      webFragmentIds.add(result.id);if(result.added)fragmentAdded++;
    }catch(error){errors.push(entry.title+' : '+error.message);}
    for(const file of files)try{const asset=await assets.import(file);asset.matter={kind:'photo'};reserve.push(asset.id);added++;}
    catch(error){errors.push(file.name+' : '+error.message);}
    for(const id of symbols)if(!existingSymbol(id)){const asset=makeSymbol(id);if(!reserve.includes(asset.id))reserve.push(asset.id);if(!availableSymbols.includes(id))availableSymbols.push(id);added++;}
    if(added)edited(before);
  }finally{pending=false;importing=false;paletteTab=cutouts.length?'fragments':photos.length||files.length?'sources':symbols.length?'forms':paletteTab;closePanels();$('reserve-tray').hidden=false;$('reserve-toggle').setAttribute('aria-expanded','true');refresh();render();void refreshLibrary();void refreshKits();message(fragmentAdded?fragmentAdded+' fragment(s) saved in Library → Fragments.'+(added?' '+added+' other materials added.':''):added?added+' item(s) added to library.':'No new items.');}
  return errors;
}
async function importFiles(files){return importSelection({files});}

function updateShape(){
  if(!shapeDraft||!source()||!availableSymbols.length)return;
  if(!availableSymbols.includes(shapeState.id))shapeState.id=availableSymbols[0];
  shapePreview=combineProposals(source(),proposal,shapeProposal(source(),shapeState),correction);
}
function shapeAt(point){
  const a=source(),frame=renderer.frames[0],local=frame?.unmap(point);
  if(!a||!local)return;
  shapeState.x=Math.max(0,Math.min(1,local.x/a.width+.5));shapeState.y=Math.max(0,Math.min(1,local.y/a.height+.5));
  shapeDraft=true;updateShape();
}
function selectionLearn(before,operation,method){
  const old=before?.proposal,now=proposal;
  if(!hasSelection(now)||!now.mask.some((v,i)=>v!==(old?.mask[i]??0)))return;
  learning?.event(operation==='subtract'?'cut-subtract':'cut-add');
  if(method==='brush')learning?.event('brush-edited');
}
function applyShape({record=true}={}){
  if(!shapeDraft||!shapePreview)return;
  const before=record?cutSnapshot():null;
  proposal=shapePreview;shapeDraft=false;shapePreview=null;
  if(before){cutHistory.commit(before);selectionLearn(before,correction,'shape');}
}
function undoCut(){
  if(pending||gesture)return;
  if(shapeDraft){shapeDraft=false;shapePreview=null;refresh();render();message('Shape cancelled.');return;}
  if(cutHistory.canUndo){proposal=cutHistory.undo(cutSnapshot()).proposal;refresh();render();message('Selection edit undone.');learning?.event('cut-undo');}
}
function redoCut(){if(pending||gesture||shapeDraft||!cutHistory.canRedo)return;proposal=cutHistory.redo(cutSnapshot()).proposal;refresh();render();message('Selection edit restored.');}
async function propose(g){
  const asset=source();if(!asset||!g.local.length)return;
  const before=g.cutBefore,method=g.method,operation=g.add?'add':'subtract',token=++requestId;
  // Manual lasso is immediate. Async detection commits atomically only if
  // its source and request are still current.
  const commit=next=>{
    if(token!==requestId||source()?.id!==asset.id)return;
    proposal=combineProposals(asset,proposal,next,operation);
    cutHistory.commit(before);selectionLearn(before,operation,method);message('Selection updated. Change tools or tap Done.');
  };
  if(method==='lasso'){try{commit(lassoProposal(asset,g.local));}catch(error){message(error.message);}refresh();render();return;}
  cutAnalysisPending=true;pending=true;refresh();message(method==='ai'?'Local AI analysis…':'Preparing outline…');
  try{
    let next;
    if(method==='ai'){
      if(!sam){const {SamClient}=await import('../cutter/ai/client.js');if(token!==requestId)return;sam=new SamClient(message);}
      next=await sam.mask(asset,normalizedPoints(asset,g.local));
    }else next=magneticProposal(asset,await client().prepare(asset),g.local);
    commit(next);
  }catch(e){if(token===requestId){try{commit(lassoProposal(asset,g.local));message('Detection unavailable. Manual outline used.');}catch(error){message(error.message);}}}
  finally{if(token===requestId){cutAnalysisPending=false;pending=false;refresh();render();}}
}
async function validateCut(){
  if(pending||gesture||!hasSelection(visibleProposal())||!source())return;
  const asset=source(),token=++requestId,selection=visibleProposal();
  pending=true;refresh();message('Keeping fragment…');
  try{
    const mask=actorMask(asset,selection);
    if(maskEmpty(mask))throw new Error('Contour vide.');
    const clip=instantiate(asset,crypto.randomUUID());clip.name='Fragment · '+asset.name;clip.mask=mask;
    const doc=createDocument({project:createProject([clip],project.durationMs),assets:[assetRecord(asset)],selected:clip.id,binder,look:'neutre',cadence,materialStyle,symbols:availableSymbols});
    const encoded=await encodeMedia(doc,assets,blob=>mediaStore.put(blob));
    if(token!==requestId)return;
    const fragmentId=crypto.randomUUID();
    await projectStore.save({id:fragmentId,name:clip.name,kind:'matter',document:encoded,thumbnail:matterThumbnail([clip],id=>assets.get(id))});
    learning?.event('cut-saved',{id:fragmentId});
    resetCutSelection();paletteTab='fragments';toolsOpen=true;await refreshLibrary();
    message('Cut saved automatically. Keep cutting this image or switch to Stick.');
  }catch(e){if(token===requestId)message(e.message);}
  finally{if(token===requestId){pending=false;refresh();render();}}
}

// LiveCut: the region becomes a child actor sharing the same photograph and
// mask space. No pixels are copied, the parent is punched with a hole, and the
// child inherits the animation of its source because it lives inside it.
function extractActor(actor,mask){
  const child=cutActor(actor,{id:crypto.randomUUID(),name:actor.name+' · extracted',mask});
  child.transform=defaultTransform();actor.children.push(child);
  effects.set(child.id,{mode:0,intensity:.65});return child;
}
function liveCutActor(g){
  const actor=g.frame.clip,asset=assets.get(actor.assetId);
  if(!asset)throw new Error('Choose a photo object.');
  if(g.local.length<3)throw new Error('Trace an area to extract it.');
  const {w,h}=assetMaskSize(asset);
  const mask=maskPolygon(w,h,g.local.map(p=>({x:p.x/asset.width,y:p.y/asset.height})));
  const visible=effectiveMask(actor);
  if(maskEmpty(visible?composeMasks(visible,mask):mask))throw new Error('Nothing inside this outline.');
  const child=extractActor(actor,mask);
  focusId=actor.id;selected=child.id;workshop='compose';tool='record';
  edited(g.before);refresh();render();
  void stashMatter();
}
// A container is cut without rendering it: the contour is projected into each
// leaf, so an animated group yields living pieces that share their textures.
// A selected container wins over the leaf under the finger: the user chose
// what to move, cut or animate.
function containerFrame(picked){
  const chosen=selection()?.clip;
  if(!chosen?.children.length)return null;
  const contains=(node,id)=>node.id===id||node.children.some(c=>contains(c,id));
  if(picked&&!contains(chosen,picked.id))return null;
  return renderer.frames.find(f=>f.id===chosen.id)??null;
}
function cutGroupActor(g){
  const group=g.frame.clip;
  const rootFrame=g.frame;
  const sub=cutGroup(group,{points:g.local,newId:()=>crypto.randomUUID(),dims:id=>assets.get(id),unmap:(actor,p)=>g.frames.get(actor.id)?.unmap(rootFrame.map(p))});
  for(const {clip} of walk([sub])){if(effects.has(clip.originId))effects.set(clip.id,structuredClone(effects.get(clip.originId)));if(shapes.has(clip.originId))shapes.set(clip.id,structuredClone(shapes.get(clip.originId)));}
  focusId=group.id;selected=sub.id;workshop='compose';tool='record';edited(g.before);refresh();render();
  void stashMatter();
}
function beginLiveLasso(frame,point,id){
  const local=frame.unmap(point);if(!local)return null;
  const before=snapshot(),now=performance.now();
  // Lock the animation to the rendered pose during the whole contour.
  clock.seek(lastRenderedPhase,now);clock.pause(now);
  selected=frame.id;
  return {kind:'lasso',id,frame,frames:new Map(renderer.frames.map(f=>[f.id,f])),
    points:[point],local:[local],correcting:false,before,pulse:musicPulse,add:true,group:!!frame.clip.children.length};
}
function endLiveLasso(g){
  if(g.frames&&g.before.playing)clock.play(performance.now());
}
// The flow brush writes into a 64x64 vector field, never into the photograph.
// The shader turns it into a periodic offset, so the loop closes on itself.
function paintFlowAt(g,point){
  const local=g.frame.unmap(point);if(!local)return;
  const u=local.x/g.asset.width+.5,v=local.y/g.asset.height+.5;
  if(u<0||u>1||v<0||v>1)return;
  const size=Number($('erase-size').value)||12;
  const radius=Math.max(.015,size/200);
  const last=g.last??{u,v};
  const dx=Math.max(-1,Math.min(1,(u-last.u)/.05)),dy=Math.max(-1,Math.min(1,(v-last.v)/.05));
  g.last={u,v};
  if(!dx&&!dy)return;
  paintFlow(g.flow,[{x:u,y:v,r:radius,dx,dy,amount:.55}]);
}
function beginFlow(frame,point,id,before){
  const actor=frame.clip,asset=assets.get(actor.assetId);
  const flow=actor.flow??createFlow();
  actor.flow=flow;
  const g={kind:'flow',id,frame,actor,asset,flow,before,last:null};
  paintFlowAt(g,point);return g;
}
// TypoCut: the word becomes an alpha mask in the actor's own space, exactly
// like a lasso. Position, size and angle are plain matrix parameters.
function typoFrame(){
  if(!typo)return null;
  return renderer.frames.find(f=>f.id===typo.actorId)??null;
}
function openTypo(){
  const frame=containerFrame()??selectedFrame();
  if(!frame||!frame.clip.assetId){message('Select a photo object.');typo=null;return;}
  const centre=frame.map({x:0,y:0});
  typo={actorId:frame.clip.id,x:centre.x,y:centre.y,
    size:(Number($('typo-size').value)||30)/100,angle:(Number($('typo-angle').value)||0)*Math.PI/180,
    text:$('typo-text').value||'',font:$('typo-font').value||'serif'};
  selected=frame.clip.id;
}
function typoMaskFor(actor,frame,{perGrapheme=false}={}){
  const asset=assets.get(actor.assetId);
  const {w,h}=assetMaskSize(asset);
  const local=frame.unmap({x:typo.x,y:typo.y});
  if(!local)throw new Error('The cutter is outside the object.');
  const worldAngle=Math.atan2(frame.world[1],frame.world[0]);
  const sx=w/asset.width;
  return textMask({text:typo.text,font:typo.font,fontSize:Math.max(2,typo.size*asset.height*sx),
    transform:{x:(local.x/asset.width+.5)*w,y:(local.y/asset.height+.5)*h,rotation:typo.angle-worldAngle,scale:1},
    width:w,height:h,perGrapheme});
}
async function applyTypo(kind){
  if(pending||gesture||!typo)return;
  const frame=typoFrame(),actor=frame?.clip;
  if(!frame||!actor?.assetId){message('Select a photo object.');return;}
  const before=snapshot();const fragments=[];
  try{
    if(kind==='hole'){
      eraseActor(actor,typoMaskFor(actor,frame).mask);
      message('Letters removed · original photo unchanged.');
    }else if(kind==='split'){
      const {pieces}=typoMaskFor(actor,frame,{perGrapheme:true});
      const visible=effectiveMask(actor);
      const solid=pieces.filter(piece=>!maskEmpty(visible?composeMasks(visible,piece.mask):piece.mask));
      if(!solid.length)throw new Error('No visible letters in this cut.');
      const made=solid.map(piece=>{
        const child=cutActor(actor,{id:crypto.randomUUID(),name:actor.name+' · '+piece.text,mask:piece.mask,mode:'duplicate'});
        child.transform=defaultTransform();
        actor.children.push(child);
        return child;
      });
      fragments.push(...made.map(c=>c.id));effects.set(made.at(-1).id,{mode:0,intensity:.65});
      focusId=actor.id;selected=made.at(-1).id;
      message('Letters split · '+made.length+' independent objects.');
    }else{
      const visible=effectiveMask(actor),mask=typoMaskFor(actor,frame).mask;
      if(maskEmpty(visible?composeMasks(visible,mask):mask))throw new Error('Nothing inside this outline.');
      const child=cutActor(actor,{id:crypto.randomUUID(),name:actor.name+' · texte',mask});
      child.transform=defaultTransform();
      actor.children.push(child);effects.set(child.id,{mode:0,intensity:.65});
      focusId=actor.id;selected=child.id;fragments.push(child.id);
      message('Word extracted · text mask, same photo.');
    }
    if(kind!=='hole'){typo=null;tool='record';workshop='compose';}
    edited(before);refresh();render();
    for(const id of fragments)await stashMatter(id);
  }catch(error){message(error.message);refresh();render();}
}
function brushRadius(asset,mask){
  const size=Number($('erase-size').value)||12;
  return Math.max(1,size/100*Math.min(asset.width,asset.height)/2)*mask.w/asset.width;
}
function maskDab(g,point){
  const local=g.frame.unmap(point);if(!local)return;
  const mask=g.mask;
  paintMask(mask,[{x:(local.x/g.asset.width+.5)*mask.w,y:(local.y/g.asset.height+.5)*mask.h,r:brushRadius(g.asset,mask)}]);
}
function beginErase(frame,point,id,before){
  const asset=assets.get(frame.clip.assetId);
  const {w,h}=assetMaskSize(asset);
  const mask=resampleMask(frame.clip.erase,w,h)??createMask(w,h,0);
  frame.clip.erase=mask;
  const g={kind:'erase',id,frame,asset,mask,before};
  maskDab(g,point);return g;
}
function groupSiblings(){
  if(gesture)return;
  const clips=levelRoots();
  if(clips.length<2){message('At least two objects at the same level are required.');return;}
  const before=snapshot();
  const {clip:group,map}=groupClips(clips,{name:'Collage'});
  clips.splice(0,clips.length,group);closePanels();
  for(const [old,next] of map){
    if(effects.has(old))effects.set(next,{...effects.get(old)});
    if(shapes.has(old))shapes.set(next,structuredClone(shapes.get(old)));
  }
  selected=group.id;edited(before);refresh();render();message('Group created · internal loops continue.');
}
function ungroupSelected(){
  if(gesture)return;
  const item=selection();
  if(!item||item.clip.assetId||!item.clip.children.length){message('Select a group without its own photo.');return;}
  const before=snapshot(),group=item.clip,i=item.clips.indexOf(group);
  const children=ungroupActor(group,{newId:()=>crypto.randomUUID()});
  item.clips.splice(i,1,...children);
  effects.delete(group.id);shapes.delete(group.id);
  selected=children[0]?.id??null;edited(before);refresh();render();
  message('Group released · transforms and loops preserved.');
}
function currentField(id){return sampleShape(shapes.get(id),viewPhase());}
function updateRecord(g,force=false){
  const frame=renderer.frames.find(f=>f.id===g.clip.id);
  if(!frame)return;
  const points=[...g.pointers.values()].map(frame.fromParent).filter(Boolean);
  if(points.length!==g.initial.length||!points.length)return;
  let transform=g.handle?handleTransform(g.base,g.initial[0],points[0],g.handle):touchTransform(g.base,g.initial,points,g.elastic),field=g.baseField;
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
  if(!timeline){restoreRecord(g);message('Drag the object to create a loop.');return;}
  g.clip.transform={...first.transform};
  const phase=viewPhase(),offset=wrap(timeline.end-phase*timeline.cycles);
  g.clip.tracks=timelineTracks(timeline,offset);
  if(timeline.keys.some(k=>fieldActive(k.field)))shapes.set(g.clip.id,{cycles:timeline.cycles,offset,keys:timeline.keys.map(k=>({phase:k.phase,field:k.field}))});
  else shapes.delete(g.clip.id);
  resumeLoop();
  workshop='compose';tool='record';edited(g.before);message('Loop created. Tap to freeze, drag to replace.');learning?.event('loop-recorded');
}
function finishCompose(g){
  const clip=g.clip,frame=renderer.frames.find(f=>f.id===clip.id),before=g.samples[0].transform;
  let after=clip.transform;
  if(magnet&&!frame?.parentId&&(!g.handle||g.handle==='move'))after=snapCenter(after,project.roots.filter(c=>c!==clip).map(c=>c.transform),7/renderer.view.scale);
  if(magnet&&Math.abs(after.rotation-before.rotation)>.001)after={...after,rotation:snapRotation(after.rotation)};
  if(g.oldTracks.length){
    const delta=Object.fromEntries(Object.keys(after).map(k=>[k,k.startsWith('scale')?after[k]/before[k]:after[k]-before[k]]));
    const adjust=(k,v)=>k.startsWith('scale')?v*delta[k]:v+delta[k];
    clip.transform=Object.fromEntries(Object.entries(g.oldTransform).map(([k,v])=>[k,adjust(k,v)]));
    clip.tracks=g.oldTracks.map(t=>({...t,keys:t.keys.map(k=>({...k,value:adjust(t.channel,k.value)}))}));
    if(g.oldShape)shapes.set(clip.id,g.oldShape);else shapes.delete(clip.id);
  }else {clip.transform=after;if(g.handle){if(g.oldShape)shapes.set(clip.id,g.oldShape);else shapes.delete(clip.id);}}
  edited(g.before);message('');
  if(editorPhase==='compose'&&Object.keys(after).some(k=>Math.abs(after[k]-before[k])>.001))learning?.event('object-moved');
}
function duplicateSelected(){
  const item=selection();if(!item||gesture||pending)return;
  const before=snapshot(),map=new Map(),clone=cloneClip(item.clip,undefined,map);
  for(const [old,next] of map){
    if(effects.has(old))effects.set(next,{...effects.get(old)});
    if(shapes.has(old))shapes.set(next,structuredClone(shapes.get(old)));
  }
  clone.name+=' · copy';offsetRoots([clone],18);
  item.clips.push(clone);selected=clone.id;edited(before);refresh();render();learning?.event('object-copied');
}
function flipSelected(axis){
  if(gesture)return;
  const item=selection();if(!item)return;
  const clip=item.clip,channel=axis==='h'?'scaleX':'scaleY';
  const before=snapshot();
  clip.transform[channel]*=-1;
  for(const track of clip.tracks)if(track.channel===channel)for(const key of track.keys)key.value*=-1;
  edited(before);refresh();render();message('Clip flipped.');
}
function reachableAssetIds(){
  const ids=new Set();
  const add=id=>{
    if(!id||ids.has(id))return;
    const asset=assets.get(id);if(!asset)return;
    ids.add(id);add(asset.matter?.sourceId);add(asset.matter?.complementId);
  };
  for(const id of reserve)add(id);
  add(cutSource);
  for(const {clip} of walk())add(clip.assetId);
  return [...ids];
}
function currentDocument(){
  const ids=new Set(walk().map(({clip})=>clip.id));
  return createDocument({
    project:createProject(structuredClone(project.roots),project.durationMs),
    assets:reachableAssetIds().map(id=>assetRecord(assets.get(id))),
    reserve:reserve.filter(id=>assets.get(id)),
    effects:[...effects].filter(([id])=>ids.has(id))
      .map(([id,effect])=>[id,{mode:effect.mode,intensity:effect.intensity,heal:effect.heal??'off',...(effect.creative?{creative:normalizeCreative(effect.creative)}:{})}]),
    shapes:[...shapes].filter(([id,shape])=>ids.has(id)&&shape.keys)
      .map(([id,shape])=>[id,{cycles:shape.cycles,offset:shape.offset,
        keys:shape.keys.map(key=>({phase:key.phase,field:Array.from(key.field)}))}]),
    binder:{mode:binder.mode,intensity:binder.intensity},
    cadence,
    selected:ids.has(selected)?selected:null,
    audio:audioState?.blob?{mediaId:audioState.mediaId??'',name:audioState.name,
      volume:audioState.volume,reactivity:audioState.reactivity}:null,
    look,
    dream:{frames:structuredClone(dream.frames)},materialStyle,symbols:availableSymbols,
  });
}
function resetSession(){
  clearTimeout(styleTimer);clearTimeout(stylePreviewTimer);styleBefore=null;
  gesture=null;ink=null;soundCapture=null;resetCutSelection();pending=true;focusId=null;
  project.roots.length=0;cutProject.roots.length=0;reserve.length=0;
  effects.clear();shapes.clear();selected=null;cutSource=null;thumbs.clear();
  history.clear();clock.pause(performance.now());
  render();
  for(const id of [...assets.ids()])assets.remove(id);
}
function applyDocument(document){
  project.roots.push(...document.project.roots);
  project.durationMs=document.project.durationMs;
  reserve.push(...document.reserve);
  for(const [id,effect] of document.effects)effects.set(id,{...effect});
  for(const [id,shape] of document.shapes){
    shapes.set(id,{cycles:shape.cycles,offset:shape.offset,
      keys:shape.keys.map(key=>({phase:key.phase,field:Float32Array.from(key.field)}))});
  }
  cadence=document.cadence;selected=document.selected??null;look=document.look??DEFAULT_PRESET;
  materialStyle=normalizeMaterialStyle(document.materialStyle);availableSymbols=normalizeSymbols(document.symbols);assets.setStyle(materialStyle);thumbs.clear();thumbStyles.clear();
  dream={frames:structuredClone(document.dream?.frames??[]),selectedId:null,voyage:false,tool:'draw'};invalidateDream();
  editorPhase='compose';workshop='compose';tool='record';focusId=null;
  if(selected){const frames=evaluateScene(project.roots,0);focusId=frames.find(f=>f.id===selected)?.parentId??null;}
  renderer.resetView();
  const now=performance.now();clock.setDuration(project.durationMs,now);clock.seek(0,now);clock.pause(now);
  setControlIcon($('play'),'play','Play');$('play').textContent='Play';$('play').ariaLabel='Play';
  frozenPulse=null;pending=false;refresh();render();
}
async function applyAudio(entry){
  audio.stop();audioState=null;
  if(!entry){refreshSound();return;}
  try{
    const blob=entry.media?dataURLToBlob(entry.media):entry.mediaId?await mediaStore.get(entry.mediaId):null;
    if(!blob)throw new Error('piste introuvable');
    const name=entry.name??'Piste';
    await audio.loadFile(new File([blob],name,{type:blob.type||'audio/mpeg'}));
    audio.setVolume(entry.volume);
    audioState={name,mediaId:entry.media?null:entry.mediaId??null,blob,volume:entry.volume,reactivity:entry.reactivity};
  }catch(error){message('Audio unavailable: '+error.message);}
  refreshSound();
}
function refreshSound(){
  $('audio-volume').value=Math.round((audioState?.volume??.8)*100);
  $('audio-reactivity').value=Math.round((audioState?.reactivity??0)*100);
  $('clear-audio').hidden=!audioState;
  $('audio-status').textContent=audioState
    ?'Audio: '+audioState.name+(audioState.mediaId?'':' · not saved locally')
    :'Reactive audio stays in the scene. Set the film soundtrack in Export.';
  $('sound-open').setAttribute('aria-pressed',String(!!audioState));
}
function assetSubset(document,roots,ids=[]){
  const media=new Set(),byId=new Map(document.assets.map(a=>[a.id,a]));
  function retain(id){if(!id||media.has(id)||!byId.has(id))return;media.add(id);const a=byId.get(id);retain(a.matter?.sourceId);retain(a.matter?.complementId);}
  for(const id of ids)retain(id);
  for(const {clip} of walk(roots))retain(clip.assetId);
  return document.assets.filter(a=>media.has(a.id));
}
async function storeAutoRecord({id,name,document,kind,thumbnail=null,previous=null}){
  const created=[];
  try{
    const stored=await encodeMedia(document,assets,async blob=>{const mediaId=await mediaStore.put(blob);created.push(mediaId);return mediaId;},previous?.document);
    return await projectStore.save({id,name,document:stored,kind,thumbnail});
  }catch(error){
    // If the document was not committed, clean up only this attempt's new blobs.
    try{
      const committed=await projectStore.get(id);
      const used=new Set(committed?.document?.assets.flatMap(a=>[a.mediaId,a.donorId])??[]);
      for(const mediaId of created)if(!used.has(mediaId))await mediaStore.remove(mediaId).catch(()=>{});
    }catch{/* A failed read must never cause deletion of potentially committed media. */}
    throw error;
  }
}
async function saveAutomatically(kinds){
  pending=true;refresh();
  try{
    const doc=currentDocument();
    if(kinds.includes('palette')){
      const palette=createDocument({project:createProject([],4000),assets:assetSubset(doc,[],doc.reserve),reserve:doc.reserve,materialStyle,symbols:availableSymbols});
      const previous=await projectStore.get(PALETTE_ID);
      await storeAutoRecord({id:PALETTE_ID,name:'Active library',kind:'reserve',document:palette,previous});
    }
    if(kinds.includes('scene')&&(currentId||doc.project.roots.length)){
      const id=currentId??crypto.randomUUID();
      const previous=await projectStore.get(id);
      const name=$('project-name').value.trim()||previous?.name||('Scene '+new Date().toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'}));
      const scene=createDocument({...doc,assets:assetSubset(doc,doc.project.roots),reserve:[]});
      if(scene.audio&&audioState?.blob&&!audioState.mediaId)audioState.mediaId=await mediaStore.put(audioState.blob);
      if(scene.audio&&audioState?.mediaId)scene.audio={...scene.audio,mediaId:audioState.mediaId};
      const thumbnail=doc.project.roots.length?matterThumbnail(doc.project.roots,id=>assets.displayAsset(id),viewPhase()):null;
      await storeAutoRecord({id,name,kind:'scene',document:scene,thumbnail,previous});
      currentId=id;$('project-name').value=name;rememberScene(id);if(practiceSession)learning?.checkpointScene(id);refreshSound();
    }
  }finally{pending=false;refresh();if(!$('reserve-tray').hidden)void refreshLibrary();}
}
async function saveProject(){
  flushMaterialStyle();markScene();return autosave.flush();
}
async function flushBeforeChange(){
  flushMaterialStyle();
  return autosave.flush();
}
async function enterExport(){
  if(ink||pending||gesture||preview||exporting||film?.busy)return;
  if(editorPhase==='animate')freezeLoopSelection();finishSoundCapture();
  if(await flushBeforeChange())switchPhase('mount');
}
async function restorePalette(document=null){
  const saved=await projectStore.get(PALETTE_ID);
  if(!saved)return document;
  const palette=saved.document;
  const missing={...palette,assets:palette.assets.filter(a=>!assets.get(a.id))};
  await decodeMedia(missing,mediaId=>mediaStore.get(mediaId),assets);
  if(document)return {...document,reserve:[...palette.reserve],symbols:[...palette.symbols]};
  reserve.splice(0,reserve.length,...palette.reserve);
  availableSymbols=normalizeSymbols(palette.symbols);materialStyle=normalizeMaterialStyle(palette.materialStyle);assets.setStyle(materialStyle);
  return null;
}
function clearCurrentScene(){
  if(editorPhase==='mount')switchPhase('compose');
  project.roots.length=0;effects.clear();shapes.clear();selected=null;focusId=null;currentId=null;
  dream.frames=[];invalidateDream();audio.stop();audioState=null;refreshSound();
  $('project-name').value='';rememberScene(null);history.clear();pruneAssets();
  switchPhase('compose');renderer.resetView();refresh();render();
}
async function newScene(){
  if(ink||pending||gesture||film?.busy||exporting)return;
  if(editorPhase==='animate')freezeLoopSelection();finishSoundCapture();
  if(!await flushBeforeChange())return false;
  leavePractice();clearCurrentScene();message('New scene. Changes are saved automatically.');return true;
}
async function duplicateScene(id=null){
  if(pending||gesture||film?.busy||exporting)return;
  if(!await flushBeforeChange())return;
  id??=currentId;if(!id)return;
  pending=true;refresh();let copied=null,committed=false;
  try{
    const original=await projectStore.get(id);
    if(!original||['matter','reserve'].includes(original.kind))throw new Error('Scene not found.');
    copied=await copyMediaDocument(original.document,mediaStore);
    const newId=crypto.randomUUID(),name=original.name.slice(0,53)+' · copy';
    await projectStore.save({id:newId,name,document:copied.document,kind:'scene',thumbnail:original.thumbnail});committed=true;
    pending=false;closePanels();await openDocument(newId,{startup:true});message('Scene duplicated and saved.');
  }catch(error){if(copied&&!committed)await Promise.allSettled(copied.mediaIds.map(id=>mediaStore.remove(id)));message('Duplicate failed: '+error.message);}
  finally{pending=false;refresh();await refreshLibrary();}
}
async function deleteLibraryItem(item){
  if(pending||gesture||film?.busy)return;
  if(!await flushBeforeChange())return;
  pending=true;refresh();
  try{await projectStore.trash(item.id);webFragmentIds.delete(item.id);if(item.id===currentId){pending=false;leavePractice();clearCurrentScene();}message('Moved to Recently deleted.');}
  catch(error){message(error.message);}
  finally{pending=false;refresh();await refreshLibrary();await refreshTrash();}
}
async function stashMatter(target=selected){
  const item=typeof target==='string'?walk().find(x=>x.clip.id===target):selection();if(!item||pending||gesture)return;
  closePanels();
  pending=true;refresh();message('Keeping object…');
  try{
  const id=item.clip.id,name=item.clip.name,doc=currentDocument();
  const branch=captureBranch(doc.project.roots,id);
  const ids=new Set(walk([branch]).map(({clip})=>clip.id));
  const visibleIds=new Set(walk([item.clip]).map(({clip})=>clip.id));
  const media=new Set();
  const retain=id=>{if(!id||media.has(id))return;media.add(id);const a=assets.get(id);retain(a?.matter?.sourceId);retain(a?.matter?.complementId);};
  for(const {clip} of walk([branch]))retain(clip.assetId);
  const stored=createDocument({...doc,project:createProject([branch],doc.project.durationMs),assets:doc.assets.filter(a=>media.has(a.id)),reserve:[],effects:doc.effects.filter(([key])=>visibleIds.has(key)),shapes:doc.shapes.filter(([key])=>ids.has(key)),selected:id,audio:null,dream:null});
  const image=matterThumbnail([branch],id=>assets.get(id),viewPhase());
    const encoded=await encodeMedia(stored,assets,blob=>mediaStore.put(blob));
    await projectStore.save({id:crypto.randomUUID(),name,document:encoded,kind:'matter',thumbnail:image});
    message('Fragment copied to the library.');
    await refreshLibrary();
  }catch(error){message('Could not keep: '+error.message);}
  finally{pending=false;refresh();}
}
// The work palette is deliberately separate from saved scenes. Touch opens
// a source for cutting, upward drag places it, horizontal motion scrolls.
function hideReserveContext(){contextMaterial=null;$('reserve-context').hidden=true;}
function showReserveContext(item){
  contextMaterial=item;$('reserve-context-name').textContent=item.name;$('reserve-context').hidden=false;
}
function chooseSource(asset){
  if(!asset||pending||gesture)return;
  if(editorPhase==='cut'&&cutSource===asset.id){closePanels();refresh();render();return;}
  switchPhase('cut');showSource(asset);toolsOpen=true;closePanels();refresh();render();
}
function placePaletteItem(item,event=null){
  if(pending||gesture)return;
  const asset=item.kind==='symbol'?makeSymbol(item.id):assets.get(item.id);
  if(!asset)return;if(!reserve.includes(asset.id)){reserve.push(asset.id);markPalette();}
  addToScene(asset,event);
}
function removePaletteItem(item){
  if(pending||gesture)return;
  const inFilm=editorPhase==='mount';if(inFilm)switchPhase('cut');
  const before=snapshot();
  if(item.kind==='symbol'){availableSymbols=availableSymbols.filter(id=>id!==item.id);const matches=new Set([...assets.ids()].filter(id=>assets.get(id)?.matter?.symbolId===item.id));reserve.splice(0,reserve.length,...reserve.filter(id=>!matches.has(id)));}
  else {const i=reserve.indexOf(item.id);if(i>=0)reserve.splice(i,1);if(cutSource===item.id){cutSource=null;cutProject.roots.length=0;resetCutSelection();}}
  if(!availableSymbols.length&&$('cut-method').value==='shape'){$('cut-method').value='lasso';shapeDraft=false;shapePreview=null;}
  else if($('cut-method').value==='shape'&&source())updateShape();
  edited(before);refresh();render();message('Removed from Library · Undo to restore.');
}
function attachPaletteGesture(button,item,img,{tap,drop:onDrop}={}){
  let start=null,timer=null,dragging=false,held=false,ghost=null,suppress=false;
  const clean=()=>{clearTimeout(timer);ghost?.remove();ghost=null;start=null;dragging=false;};
  button.addEventListener('contextmenu',e=>{e.preventDefault();if(!tap)showReserveContext(item);});
  button.addEventListener('pointerdown',e=>{
    if(e.button!==0||pending||gesture)return;
    start={x:e.clientX,y:e.clientY,id:e.pointerId};held=false;suppress=false;if(e.pointerType==='mouse')button.setPointerCapture(e.pointerId);
    if(!tap)timer=setTimeout(()=>{if(start){held=true;suppress=true;showReserveContext(item);}},500);
  });
  button.addEventListener('pointermove',e=>{
    if(!start||e.pointerId!==start.id||held)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.hypot(dx,dy)>9)clearTimeout(timer);
    if(!dragging&&dy < -14&&Math.abs(dy)>Math.abs(dx)){
      dragging=true;suppress=true;button.setPointerCapture(e.pointerId);ghost=document.createElement('img');ghost.src=img.src;ghost.className='drag-ghost';document.body.append(ghost);
    }
    if(dragging){ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';}
  });
  button.addEventListener('pointerup',e=>{
    const drop=dragging&&document.elementFromPoint(e.clientX,e.clientY)?.closest('#stage');
    clean();if(drop){suppress=true;if(onDrop)onDrop(e);else placePaletteItem(item,e);}
  });
  button.addEventListener('pointerleave',()=>{if(!dragging)clean();});
  button.addEventListener('pointercancel',clean);
  button.onclick=()=>{
    if(suppress){suppress=false;return;}
    if(tap){tap();return;}
    if(item.kind==='symbol'){
      if(editorPhase==='cut'&&source()){if(shapeDraft)applyShape();$('cut-method').value='shape';shapeState.id=item.id;shapeDraft=true;updateShape();toolsOpen=true;closePanels();refresh();render();}
      else placePaletteItem(item);
    }else if(item.kind==='photo'){if(editorPhase==='cut')chooseSource(assets.get(item.id));else placePaletteItem(item);}
    else placePaletteItem(item);
  };
}
function renderPalette(){
  const scene=paletteTab==='scenes',filmTab=paletteTab==='film',fragment=paletteTab==='fragments';
  const addingScene=scene&&editorPhase==='mount',material=!scene&&!filmTab,list=$('reserve');list.replaceChildren();
  $('library-mode-matter').hidden=true;$('library-mode-scene').hidden=true;
  $('palette-tabs').hidden=false;$('reserve-import').hidden=!['sources','forms'].includes(paletteTab);$('reserve-search').hidden=!['sources','fragments','forms'].includes(paletteTab)||editorPhase==='mount';
  $('reserve-style-toggle').hidden=!material||editorPhase==='mount';$('reserve-kits').hidden=paletteTab!=='sources'||editorPhase==='mount';
  if(!material||editorPhase==='mount')$('reserve-style').hidden=true;if(!material)hideReserveContext();
  $('library-title').textContent='Library';
  $('reserve-title').hidden=!material||fragment;$('reserve').hidden=!material||fragment;
  $('library-section').hidden=!(scene&&!addingScene||fragment);
  $('library-new-scene').hidden=!scene||addingScene;$('library-project-import').hidden=!scene||addingScene;
  $('film-picker').hidden=!addingScene;$('library-film').hidden=!filmTab;
  $('library-film-summary').textContent=film?.shots.length?film.shots.length+' scenes · saved on this device':'Your film will appear here when you add scenes.';
  $('library-open-film').textContent=editorPhase==='mount'?'Back to film':'Open film';
  for(const button of document.querySelectorAll('[data-palette]'))button.setAttribute('aria-pressed',String(button.dataset.palette===paletteTab));
  $('material-style').value=materialStyle.mode;
  if(document.activeElement!==$('material-intensity'))$('material-intensity').value=Math.round(materialStyle.intensity*100);
  $('material-percent').textContent=Math.round(materialStyle.intensity*100)+' %';
  if(!material||fragment)return;
  const items=paletteTab==='forms'?availableSymbols.map(id=>({id,kind:'symbol',name:symbolOf(id).name,src:symbolURL(id)})):
    reserve.map(id=>assets.get(id)).filter(a=>a&&a.matter?.kind!=='symbol'&&a.matter?.kind!=='negative').map(a=>({id:a.id,kind:a.matter?.kind==='photo'?'photo':'fragment',name:a.name,src:thumbnail(a),webSource:a.matter?.webSource}));
  for(const item of items){
    const row=document.createElement('div');row.className='material-library-card';
    const button=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    button.title=item.webSource?item.name+' · '+item.webSource.provider+' · '+item.webSource.license:item.name;button.setAttribute('aria-label',item.name+' — tap or drag');img.src=item.src;img.alt='';img.draggable=false;label.textContent=item.name;button.append(img,label);
    button.setAttribute('aria-pressed',String(item.id===cutSource));attachPaletteGesture(button,item,img);
    const more=document.createElement('button');more.type='button';more.className='material-more';more.textContent='•••';more.setAttribute('aria-label','Options for '+item.name);
    more.onclick=()=>showReserveContext(item);row.append(button,more);list.append(row);
  }
  $('reserve-title').textContent=items.length?(paletteTab==='forms'?(editorPhase==='cut'?'Tap a shape to cut or use in Stick.':'Tap a shape to add it.'):(editorPhase==='cut'?'Tap a photo to cut it.':'Tap a photo to add it.')):(paletteTab==='forms'?'Import shapes to get started.':'Import photos to get started.');
}
async function styleThumbnail(item){
  if(materialStyle.mode==='original'||!materialStyle.intensity)return item.thumbnail;
  const style={...materialStyle},key=item.id+'|'+style.mode+'|'+style.intensity;
  if(thumbStyles.has(key))return thumbStyles.get(key);
  const image=new Image();image.src=item.thumbnail;await image.decode();
  const result=styledCanvas(image,style,160).toDataURL();thumbStyles.set(key,result);return result;
}
function applyMaterialStyle(preview=false){
  assets.setStyle(materialStyle,preview);thumbs.clear();thumbStyles.clear();
  if(!$('reserve-tray').hidden){renderPalette();if(paletteTab==='fragments')void refreshLibrary();}
  render();
}
function flushMaterialStyle(){
  if(!styleBefore)return;
  clearTimeout(styleTimer);clearTimeout(stylePreviewTimer);const before=styleBefore;styleBefore=null;
  applyMaterialStyle(false);edited(before);
}
function queueMaterialStyle(final){
  if(pending||gesture)return;
  if(!styleBefore)styleBefore=snapshot();
  materialStyle=normalizeMaterialStyle({mode:$('material-style').value,intensity:Number($('material-intensity').value)/100});
  $('material-percent').textContent=Math.round(materialStyle.intensity*100)+' %';
  clearTimeout(styleTimer);clearTimeout(stylePreviewTimer);
  if(final){flushMaterialStyle();return;}
  stylePreviewTimer=setTimeout(()=>applyMaterialStyle(true),90);
  styleTimer=setTimeout(flushMaterialStyle,230);
}
async function refreshKits(){
  const list=$('kit-list');list.replaceChildren();
  try{
    const records=(await projectStore.list()).filter(x=>x.kind==='reserve'&&x.id!==PALETTE_ID);
    for(const record of records){
      const row=document.createElement('div'),load=document.createElement('button'),del=document.createElement('button');load.textContent=record.name;del.textContent='✕';del.setAttribute('aria-label','Delete '+record.name);
      load.onclick=async()=>{if(pending||gesture)return;if(reserve.length&&!confirm('Replace only the current library? Collages remain intact.'))return;flushMaterialStyle();const before=snapshot();pending=true;
        try{const doc=await loadKit(record.id,assets);reserve.splice(0,reserve.length,...doc.reserve);availableSymbols=normalizeSymbols(doc.symbols);materialStyle=normalizeMaterialStyle(doc.materialStyle);if(cutSource&&!reserve.includes(cutSource)){cutSource=null;cutProject.roots.length=0;resetCutSelection();}paletteTab='sources';applyMaterialStyle();edited(before);message('Library loaded.');}catch(error){message(error.message);}finally{pending=false;refresh();render();}};
      del.onclick=async()=>{if(confirm('Delete this saved library?')){await projectStore.remove(record.id);void refreshKits();}};row.append(load,del);list.append(row);
    }
    if(!records.length){const p=document.createElement('small');p.textContent='No saved libraries.';list.append(p);}
  }catch(error){message(error.message);}
}
async function refreshTrash(){
  try{
    const records=await projectStore.listTrash(),list=$('library-trash-list');list.replaceChildren();
    $('library-trash').hidden=!records.length;
    for(const item of records){
      const row=document.createElement('div'),name=document.createElement('span'),restore=document.createElement('button'),remove=document.createElement('button');
      row.className='trash-row';name.textContent=item.name;
      restore.textContent='Restore';restore.onclick=async()=>{if(pending||gesture||film?.busy)return;try{await projectStore.restoreTrash(item.id);if(item.id.startsWith('dalicut:web-fragment:'))webFragmentIds.add(item.id);if(editorPhase==='mount')film.scenes=(await projectStore.list()).filter(s=>!['matter','reserve'].includes(s.kind)&&s.clipCount>0);await refreshLibrary();}catch(error){message(error.message);}};
      remove.textContent='Delete permanently';remove.onclick=async()=>{if(pending||gesture||film?.busy||!confirm('Permanently delete '+item.name+'? This cannot be undone.'))return;try{await projectStore.remove(item.id);await refreshTrash();}catch(error){message(error.message);}};
      row.append(name,restore,remove);list.append(row);
    }
  }catch(error){message(error.message);}
}
async function refreshLibrary(){
  const list=$('library');
  if(!$('reserve-tray').hidden)void refreshTrash();
  if(paletteTab==='scenes'&&editorPhase==='mount'){++libraryRequest;film?.renderPicker();renderPalette();return;}
  if(!['scenes','fragments'].includes(paletteTab)){++libraryRequest;return;}
  try{
    const request=++libraryRequest,mode=paletteTab==='scenes'?'scene':'matter',tab=paletteTab,items=(await projectStore.list()).filter(item=>mode==='scene'?!['matter','reserve'].includes(item.kind)&&(editorPhase!=='mount'||item.clipCount>0):item.kind==='matter');
    if(tab!==paletteTab||request!==libraryRequest)return;
    list.replaceChildren();
    $('library-mode-matter').setAttribute('aria-pressed',String(mode==='matter'));$('library-mode-scene').setAttribute('aria-pressed',String(mode==='scene'));
    $('library-title').textContent='Library';
    $('library-heading').textContent=mode==='scene'?'Scenes':'Fragments';
    renderPalette();
    $('library-status').textContent=items.length?'':mode==='scene'?'Create a collage to see it here.':'Cut an object to find it here.';queueMicrotask(()=>learning?.render());
    for(const item of items){
      const row=document.createElement('div');row.className='library-item';
      const open=document.createElement('button');open.type='button';open.className='library-open';open.dataset.libraryId=item.id;
      if(item.thumbnail){const img=document.createElement('img');img.src=item.thumbnail;img.alt='';open.append(img);if(mode!=='scene'&&paletteTab==='fragments'&&!$('reserve-tray').hidden)styleThumbnail(item).then(src=>{if(request===libraryRequest)img.src=src;}).catch(()=>{});}
      const title=document.createElement('span');title.textContent=item.name;open.append(title);
      const meta=document.createElement('small');
      meta.textContent=(item.clipCount?item.clipCount+' clip'+(item.clipCount>1?'s':''):'empty')
        +(item.hasAudio?' · audio':'')+(item.id===currentId?' · open':'');
      open.append(meta);
      open.onclick=()=>{if(mode==='scene'){closePanels();openDocument(item.id).catch(error=>message(error.message));}else insertDocument(item.id).catch(error=>message(error.message));};
      if(mode==='matter'&&open.querySelector('img')){const insertAt=e=>insertDocument(item.id,e).catch(error=>message(error.message));attachPaletteGesture(open,item,open.querySelector('img'),{tap:()=>insertAt(null),drop:insertAt});}
      const insert=document.createElement('button');insert.type='button';insert.className='library-act expert-only';
      insert.textContent='Open';insert.title='Open in a separate composition';
      insert.setAttribute('aria-label','Open '+item.name);
      insert.onclick=()=>{closePanels();openDocument(item.id).catch(error=>message(error.message));};
      const rename=document.createElement('button');rename.type='button';rename.className='library-act';rename.textContent='Rename';rename.setAttribute('aria-label','Rename '+item.name);rename.onclick=async()=>{if(pending||gesture||film?.busy)return;const name=prompt('Name',item.name)?.trim().slice(0,60);if(!name||name===item.name)return;if(!await flushBeforeChange())return;try{await projectStore.rename(item.id,name);if(item.id===currentId)$('project-name').value=name;if(film?.active){const entry=film.scenes.find(s=>s.id===item.id);if(entry)entry.name=name;film.ui();}await refreshLibrary();}catch(e){message(e.message);}};
      const remove=document.createElement('button');remove.type='button';remove.className='library-act';
      remove.classList.add('library-delete');remove.textContent='Delete';remove.setAttribute('aria-label','Delete '+item.name);
      remove.onclick=async()=>{
        if(film?.references(item.id)){message('Remove this scene from the film before deleting it.');return;}
        if(pending||gesture)return;
        const fragment=item.kind==='matter';
        if(!confirm(fragment?'Move this fragment to Recently deleted? Copies already used in scenes stay intact.':'Move this scene to Recently deleted?'))return;
        await deleteLibraryItem(item);
      };
      row.append(open);if(mode!=='scene')row.append(insert);else{const copy=document.createElement('button');copy.className='library-act';copy.textContent='Duplicate';copy.setAttribute('aria-label','Duplicate '+item.name);copy.onclick=()=>duplicateScene(item.id);row.append(copy);}row.append(rename,remove);list.append(row);
    }
  }catch(error){$('library-status').textContent=error.message;}
}
async function openDocument(id,{startup=false}={}){
  if(pending||gesture)return;
  if(!startup&&editorPhase==='animate'){freezeLoopSelection();finishSoundCapture();}
  if(!startup&&!await flushBeforeChange())return;
  pending=true;refresh();
  const record=await projectStore.get(id).catch(error=>{pending=false;refresh();throw error;});
  if(!record||record.deletedAt){pending=false;refresh();throw new Error('Scene not found.');}
  if(editorPhase==='mount'){pending=false;switchPhase('compose');pending=true;}
  leavePractice();message('Opening…');
  resetSession();
  try{
    await decodeMedia(record.document,mediaId=>mediaStore.get(mediaId),assets);
    const doc=await restorePalette(record.document);
    await applyAudio(doc.audio);
    currentId=record.kind==='matter'?null:id;$('project-name').value=record.name;
    applyDocument(doc);rememberScene(currentId);
    if(record.kind==='matter')markScene();
    if(!await projectStore.get(PALETTE_ID)&&doc.reserve.length)markPalette();
    message('Scene “'+record.name+'” opened.');
  }catch(error){pending=false;refresh();throw error;}
}
async function insertDocument(id,event=null){
  if(pending||gesture)return;
  if(editorPhase==='mount'){switchPhase('compose');event=null;}
  const animate=editorPhase==='animate'&&workshop==='compose';if(animate)freezeLoopSelection();
  const point=event&&renderer.scenePoint(event),parent=workshop!=='cut'&&focusId&&renderer.frames.find(f=>f.id===focusId);
  const rect=renderer.canvas.getBoundingClientRect();
  if(point&&workshop==='cut'&&cutView){point.x=(event.clientX-rect.left-cutView.x)/cutView.scale;point.y=(event.clientY-rect.top-cutView.y)/cutView.scale;}
  const position=point?(parent?.unmap(point)??point):null;
  const before=snapshot();pending=true;refresh();message('Inserting…');
  try{
    const record=await projectStore.get(id);
    if(!record||record.deletedAt)throw new Error('Scene not found.');
    if(!record.document.project.roots.length){message('This composition is empty.');return;}
    for(const asset of record.document.assets){
      if(assets.get(asset.id))continue;
      const blob=await mediaStore.get(asset.mediaId);
      if(!blob)continue;
      const donor=asset.donorId?await mediaStore.get(asset.donorId):null;
      const restored=assets.restore(asset,await blobToCanvas(blob),donor?await blobToCanvas(donor):null);restored.masterBlob=blob;
    }
    const roots=record.document.project.roots,first=roots[0],generated=roots.length===1&&(['drawing','text'].includes(assets.get(first.assetId)?.matter?.kind)||!!assets.get(first.assetId)?.matter?.webSource&&!first.mask)&&!first.children.length;
    const map=new Map();const grouped=generated?{clip:cloneClip(first,undefined,map),map}:groupClips(roots,{name:record.name,keepExternal:false});const clip=grouped.clip,remap=grouped.map;
    for(const [old,effect] of record.document.effects){const next=remap.get(old);if(next)effects.set(next,{...effect});}
    for(const [old,shape] of record.document.shapes){
      const next=remap.get(old);
      if(next)shapes.set(next,{cycles:shape.cycles,offset:shape.offset,
        keys:shape.keys.map(key=>({phase:key.phase,field:Float32Array.from(key.field)}))});
    }
    for(const assetId of record.document.reserve)if(!reserve.includes(assetId))reserve.push(assetId);
    const {bounds}=matterPreview(record.document.project.roots,id=>assets.get(id));
    if(workshop==='cut'){focusId=null;if(cutView){renderer.setView(cutView);cutView=null;}}
    const center=position??centerForLevel();if(!generated)clip.pivot={x:bounds?(bounds.left+bounds.right)/2:SCENE.width/2,y:bounds?(bounds.top+bounds.bottom)/2:SCENE.height/2};clip.transform.x=center.x;clip.transform.y=center.y;
    levelRoots().push(clip);selected=clip.id;closePanels();
    if(workshop==='cut'){if(cutView){renderer.setView(cutView);cutView=null;}workshop='compose';tool='record';}editorPhase=animate?'animate':'compose';clock.pause(performance.now());syncPlay();
    edited(before);message('« '+record.name+'” inserted as a reusable clip.');learning?.event('fragment-inserted',{id});
  }finally{pending=false;refresh();render();}
}
function openSheet(kind){
  closePanels();
  $('sheet-title').textContent=kind==='export'?'Export':'Audio';
  $('sheet-export').hidden=kind!=='export';
  $('sheet-sound').hidden=kind!=='sound';
  if(kind==='export'){
    $('export-note').textContent='Your scene is saved automatically. Open Export to make a film.';
  }else refreshSound();
  if(!$('sheet').open)$('sheet').showModal();
}
async function exportImage(){
  flushMaterialStyle();
  try{message('Preparing image…');const blob=await renderer.capture({width:1080});download(blob,`DaliCut-${timestamp()}.png`);message('Image exported · 1080 × 1920.');}
  catch(error){message('Image export failed: '+error.message);}
}
async function exportVideo(){
  flushMaterialStyle();
  if(exporting)return;
  if(!recordingSupport()){message('Video recording is unavailable in this browser.');return;}
  exporting=true;$('export-video').disabled=true;$('export-progress').hidden=false;$('export-progress').value=0;
  const wasPlaying=clock.playing;
  if(workshop!=='animate')setWorkshop('animate');
  clock.pause(performance.now());clock.seek(0,performance.now());clock.play(performance.now());
  if(audioState)audio.restart();
  try{
    render();const captureCanvas=renderer.beginRecording();
    const {blob,extension}=await recordLoop({canvas:captureCanvas,
      audioStream:audioState?audio.recordingStream:null,durationMs:project.durationMs,fps:30,
      onProgress:value=>{$('export-progress').value=value;}});
    download(blob,`DaliCut-${timestamp()}.${extension}`);
    message('Video exported · '+(blob.size/1048576).toFixed(1)+' MB');
  }catch(error){
    message(error.name==='AbortError'?'Export cancelled.':'Video export failed: '+error.message);
  }finally{
    renderer.endRecording();exporting=false;$('export-video').disabled=false;$('export-progress').hidden=true;
    setWorkshop('compose');
    if(!wasPlaying)clock.pause(performance.now());
    syncPlay();refresh();
  }
}
async function exportProjectFile(){
  flushMaterialStyle();
  try{
    const document=currentDocument();
    const json=await exportDocumentFile(document,assets,audioState?{blob:audioState.blob}:null);
    downloadText(json,`DaliCut-${timestamp()}.dalicut`);
    message('Project exported · '+Math.round(json.length/1024)+' KB');
  }catch(error){message('Export failed: '+error.message);}
}
async function importProjectFile(file){
  if(pending||gesture||!await flushBeforeChange())return;
  try{
    const document=deserializeDocument(await file.text());leavePractice();
    pending=true;message('Importing project…');
    resetSession();
    await restoreDocument(document,assets);
    const palette=await restorePalette(document);
    const merged={...document,reserve:[...new Set([...palette.reserve,...document.reserve])],symbols:[...new Set([...palette.symbols,...document.symbols])]};
    await applyAudio(document.audio);
    currentId=null;rememberScene(null);$('project-name').value=file.name.replace(/\.(dalicut|daliloop|json)$/i,'');
    applyDocument(merged);markScene();markPalette();
    message('Project imported · '+document.project.roots.length+' object(s).');
  }catch(error){pending=false;refresh();message('Project rejected: '+error.message);}
}
function navRebase(g){g.origin=renderer.view;g.initial=[...g.points.values()];}
function navUpdate(g){
  const points=[...g.points.values()],a=g.initial[0],b=points[0];if(!a||!b)return;
  const c=g.initial[1],d=points[1],rect=renderer.canvas.getBoundingClientRect();
  const p=c?{x:(a.x+c.x)/2-rect.left,y:(a.y+c.y)/2-rect.top}:{x:a.x-rect.left,y:a.y-rect.top};
  const q=d?{x:(b.x+d.x)/2-rect.left,y:(b.y+d.y)/2-rect.top}:{x:b.x-rect.left,y:b.y-rect.top};
  const ratio=c&&d?Math.hypot(d.x-b.x,d.y-b.y)/Math.max(1,Math.hypot(c.x-a.x,c.y-a.y)):1;
  const scale=Math.max(.08,Math.min(8,g.origin.scale*ratio)),k=scale/g.origin.scale;
  renderer.setView({scale,x:q.x+(g.origin.x-p.x)*k,y:q.y+(g.origin.y-p.y)*k});
}
function leavePractice(){
  if(!preparingPractice&&practiceSession){practiceSession=false;learning?.pause();}
}
async function preparePractice(previous,resumeStep){
  if(pending||gesture||ink||exporting||film?.busy||preview)throw new Error('Finish the current action first.');
  if(!practiceSession&&hasSelection(visibleProposal()))throw new Error('Finish or clear the current selection first.');
  if(previous&&practiceSession){
    if(['subtract','keep'].includes(previous.step)&&!hasSelection(visibleProposal())){if(source())chooseSource(source());return {...previous,step:'select'};}
    return previous;
  }
  preparingPractice=true;
  try{
    if(previous?.scene){
      await openDocument(previous.scene);
      if(currentId!==previous.scene)throw new Error('Practice scene could not be opened.');
      practiceSession=true;
      let step=resumeStep;
      if(!project.roots.length)step='insert';
      else if(['move','loop','record','export','film'].includes(step)&&project.roots.length<2)step='copy';
      else if(['export','film'].includes(step)&&!walk().some(({clip})=>clip.tracks.length))step='record';
      if(['loop','record','export','film'].includes(step))switchPhase('animate');
      if(step==='film')await enterExport();
      return {...previous,step};
    }
    const entry=catalog.find(e=>e.id==='photo-03');
    if(!entry)throw new Error('Practice photo is unavailable.');
    // Flush existing work first. Import only into the shared material library;
    // starting the exercise then opens a distinct, initially empty scene.
    if(!await newScene())throw new Error('Current scene could not be saved.');
    practiceSession=true;project.durationMs=4000;clock.setDuration(4000,performance.now());$('project-name').value='DaliCut · Practice';
    const savedFragment=previous?.fragment?await projectStore.get(previous.fragment):null;
    if(savedFragment&&!savedFragment.deletedAt){
      switchPhase('compose');return {...previous,step:'insert',scene:null};
    }
    if(!existingPhoto(entry.id)){
      const errors=await importSelection({photos:[entry]});if(errors.length)throw new Error(errors.join(' · '));
    }
    const asset=reserve.map(id=>assets.get(id)).find(a=>a?.matter?.catalogId===entry.id);
    if(!asset)throw new Error('Practice photo is unavailable.');
    $('cut-method').value='lasso';chooseSource(asset);resetCutSelection();refresh();render();
    return {step:'select',fragment:null,scene:null};
  }catch(error){practiceSession=false;throw error;}finally{preparingPractice=false;}
}
learning=new Learning({
  context:()=>({phase:editorPhase,method:$('cut-method').value,correction,expert,library:!$('reserve-tray').hidden,
    hasSource:!!source(),hasObject:!!project.roots.length,filmHasScenes:!!film?.shots.length,free:freeView||preview||!!ink||exporting||!!film?.abort,busy:pending||!!film?.busy,gesture:!!gesture}),
  prepare:preparePractice,
  action:async(action,practice)=>{
    if(!practiceSession||pending||gesture||exporting||film?.busy)return;
    if(action==='insert'&&practice.fragment)await insertDocument(practice.fragment);
    if(action==='copy'){if(!selection())throw new Error('Select a piece first.');duplicateSelected();}
  }
});
async function start(){
  const host=$('stage');await renderer.mount(host);
  await refreshWebFragmentIndex().catch(()=>{});
  picker=new MaterialPicker({importSelection,hasPhoto:existingPhoto,hasSymbol:existingSymbol,hasCutout:entry=>webFragmentIds.has(webFragmentId(entry.original)),message});
  film=new FilmStudio({renderer,editorAssets:assets,message,onState:syncDrawers,onPlaybackStart:syncDrawers,onLearning:event=>learning?.event(event),onOpenLibrary:()=>openLibrary('scenes'),onCloseLibrary:closePanels});
  maskCanvas=document.createElement('canvas');maskCanvas.className='cut-mask-overlay';maskCanvas.setAttribute('aria-hidden','true');host.append(maskCanvas);maskPreview=document.createElement('canvas');
  new ResizeObserver(()=>{renderer.resize(host.clientWidth,host.clientHeight);if(editorPhase==='mount')renderer.resetView();render();}).observe(host);
  const canvas=renderer.canvas;
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(editorPhase!=='mount'&&workshop==='compose'&&!gesture&&!pending&&!preview&&!freeView){const frame=pickMatter(renderer.scenePoint(e));if(frame){if(directLoop())freezeLoopSelection();selected=frame.id;openRadial({x:e.clientX,y:e.clientY});render();}}});
  canvas.addEventListener('wheel',e=>{if(editorPhase==='mount'||gesture||preview||ink)return;e.preventDefault();const p=renderer.scenePoint(e),v=renderer.view,scale=Math.max(.08,Math.min(8,v.scale*Math.exp(-e.deltaY*.001)));renderer.setView({scale,x:v.x+p.x*(v.scale-scale),y:v.y+p.y*(v.scale-scale)});render();},{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(editorPhase==='mount')return;
    if(e.button!==0||pending||preview||exporting||freeView&&editorPhase==='animate')return;
    const point=renderer.scenePoint(e);
    if(ink){
      if(gesture||!withinScene(point)||ink.count>=MAX_INK_POINTS)return;
      const stroke={color:$('ink-color').value,width:Number($('ink-width').value),points:[inkPoint(point)]};
      ink.strokes.push(stroke);ink.count++;gesture={kind:'ink',id:e.pointerId,stroke};canvas.setPointerCapture(e.pointerId);updateInkUI();render();return;
    }
    if(gesture){
      stopHold();
      if(gesture.kind==='nav'){
        if(gesture.points.size<2){gesture.moved=true;gesture.points.set(e.pointerId,{x:e.clientX,y:e.clientY});navRebase(gesture);canvas.setPointerCapture(e.pointerId);}return;
      }
      if(!gesture.handle&&gesture.pointers&&gesture.pointers.size<2&&!gesture.pointers.has(e.pointerId)){
        gesture.pointers.set(e.pointerId,point);if(gesture.kind==='record')gesture.screenStarts.set(e.pointerId,{x:e.clientX,y:e.clientY});else gesture.moved=true;rebase(gesture);canvas.setPointerCapture(e.pointerId);
      }return;
    }
    if(workshop==='cut'&&!withinScene(point))return;
    if(workshop==='cut'&&$('cut-method').value==='shape'&&source()&&availableSymbols.length){gesture={kind:'shape-placement',id:e.pointerId,before:{proposal,shapeDraft},origin:{...shapeState}};shapeAt(point);canvas.setPointerCapture(e.pointerId);refresh();render();return;}
    if(navigating){gesture={kind:'nav',screenStart:{x:e.clientX,y:e.clientY},moved:false,points:new Map([[e.pointerId,{x:e.clientX,y:e.clientY}]])};navRebase(gesture);canvas.setPointerCapture(e.pointerId);return;}
    const autoLoop=directLoop(),wasPlaying=autoLoop?freezeLoopSelection():false;
    const rect=canvas.getBoundingClientRect();
    const handle=wasPlaying?null:hitHandle(currentHandles(),{x:e.clientX-rect.left,y:e.clientY-rect.top});
    if(handle){
      const frame=selectedFrame();if(!frame)return;
      const before=snapshot(),clip=frame.clip,oldTracks=clip.tracks,oldTransform=clip.transform,oldShape=shapes.get(clip.id),field=currentField(clip.id);
      clip.transform={...frame.transform};clip.tracks=[];shapes.set(clip.id,{live:true,field});
      gesture={kind:autoLoop||workshop==='animate'?'record':'compose',handle,before,clip,oldTracks,oldTransform,oldShape,pointers:new Map([[e.pointerId,point]]),strength:0,elastic:false,start:performance.now(),
        samples:[{time:0,transform:{...clip.transform},field}],screenStart:{x:e.clientX,y:e.clientY},screenStarts:new Map([[e.pointerId,{x:e.clientX,y:e.clientY}]]),wasPlaying,moved:false};
      rebase(gesture);
      closePanels();canvas.setPointerCapture(e.pointerId);refresh();render();return;
    }
    const raw=renderer.pick(point,workshop==='cut'?null:scopeIds(renderer.frames,focusId)),picked=workshop==='cut'?raw:scopePick(raw);
    closePanels();
    if(workshop==='animate'&&tool==='frames'){
      if(dream.voyage)return;
      const under=dream.frames.findLastIndex(frame=>{
        const fw=renderer.canvas.clientWidth/frame.transform.scale,fh=renderer.canvas.clientHeight/frame.transform.scale;
        return Math.abs(point.x-frame.transform.x)<=fw/2&&Math.abs(point.y-frame.transform.y)<=fh/2;
      });
      if(dream.tool==='move'){
        if(under<0)return;
        const frame=dream.frames[under];
        dream.selectedId=frame.id;
        gesture={kind:'dream-move',id:e.pointerId,start:point,frame,before:snapshot(),origin:{...frame.transform}};
        canvas.setPointerCapture(e.pointerId);refresh();render();return;
      }
      if(under>=0)dream.selectedId=dream.frames[under].id;
      gesture={kind:'dream-frame',id:e.pointerId,start:point,current:point};
      canvas.setPointerCapture(e.pointerId);render();return;
    }
    if(workshop!=='cut'&&tool==='typo'&&typo){
      selected=typo.actorId;typo.x=point.x;typo.y=point.y;
      gesture={kind:'typo',id:e.pointerId};
      canvas.setPointerCapture(e.pointerId);render();return;
    }
    if(workshop!=='cut'&&tool==='flow'){
      const frame=selectedFrame()?.clip.assetId?selectedFrame():picked;
      if(!frame||!frame.clip.assetId){message('Flow requires a photo object.');return;}
      const before=snapshot();selected=frame.id;
      gesture=beginFlow(frame,point,e.pointerId,before);
      canvas.setPointerCapture(e.pointerId);refresh();render();return;
    }
    if(workshop!=='cut'&&tool==='erase'){
      const frame=selectedFrame()?.clip.assetId?selectedFrame():picked;
      if(!frame)return;
      if(!frame.clip.assetId){message('Eraser requires a photo object.');return;}
      const before=snapshot();selected=frame.id;gesture=beginErase(frame,point,e.pointerId,before);
      canvas.setPointerCapture(e.pointerId);refresh();render();return;
    }
    // The selection commands the target: a selected container is cut as a
    // container (contour projected into its leaves); a selected photograph or
    // fragment is cut as matter. Tapping a descendant selects it for the lasso.
    if(workshop!=='cut'&&tool==='subclip'){
      // The selected matter is the target, even when the lasso starts just
      // outside its visible pixels. Enter the matter to target a child.
      const target=selectedFrame()??picked;
      if(!target)return;
      gesture=beginLiveLasso(target,point,e.pointerId);
      if(!gesture)return;
    }else if(workshop==='cut'){
      const target=picked;if(!target)return;
      const local=target.unmap(point);if(!local)return;
      const method=$('cut-method').value,correcting=method==='brush',cutBefore=cutSnapshot();
      gesture={kind:'lasso',id:e.pointerId,frame:target,points:[point],local:[local],correcting,cutBefore,method,add:correction==='add',radius:Number($('cut-brush-size').value)/100};
      if(correcting){proposal??=emptyProposal(source());correctProposal(proposal,source(),[local],gesture.add,gesture.radius);}
    }else{
      const frame=autoLoop||workshop==='compose'?picked:selectedFrame();
      if(!frame){selected=null;gesture={kind:'background',id:e.pointerId,screenStart:{x:e.clientX,y:e.clientY},moved:false};canvas.setPointerCapture(e.pointerId);refresh();render();return;}
      if(!autoLoop&&workshop==='animate'&&picked?.id!==frame.id){message('Touch the selected object to record its movement.');return;}
      const before=snapshot();selected=frame.id;
      const clip=frame.clip,oldTracks=clip.tracks,oldTransform=clip.transform,oldShape=shapes.get(clip.id),field=currentField(clip.id);
      clip.transform={...frame.transform};clip.tracks=[];shapes.set(clip.id,{live:true,field});
      const fx=effect();
      gesture={kind:autoLoop||workshop==='animate'?'record':'compose',before,clip,oldTracks,oldTransform,oldShape,pointers:new Map([[e.pointerId,point]]),
        strength:((!autoLoop&&workshop==='compose')?model&&!oldTracks.length:fx.mode===1||fx.mode===2)? .45+fx.intensity*.55:0,elastic:[1,2].includes(fx.mode)||(!autoLoop&&workshop==='compose'&&model),start:performance.now(),
        samples:[{time:0,transform:{...clip.transform},field}],screenStart:{x:e.clientX,y:e.clientY},screenStarts:new Map([[e.pointerId,{x:e.clientX,y:e.clientY}]]),wasPlaying,moved:false};
      if(workshop==='compose'){const g=gesture;holdTimer=setTimeout(()=>{if(gesture!==g||g.moved||g.pointers.size!==1)return;restoreRecord(g);gesture=null;lastTap=null;openRadial(g.screenStart);refresh();render();},500);}
      rebase(gesture);
    }
    canvas.setPointerCapture(e.pointerId);refresh();render();
  });
  function activateLoopMotion(g,e){
    const wasMoved=g.moved;
    if(!startLoopMotion(g,e.pointerId,{x:e.clientX,y:e.clientY},performance.now()))return false;
    if(!wasMoved){stopHold();document.body.classList.add('recording');message('Recording…');}
    return true;
  }
  canvas.addEventListener('pointermove',e=>{
    const g=gesture;if(!g)return;const point=renderer.scenePoint(e);
    if(g.kind==='ink'){
      if(g.id===e.pointerId&&ink&&ink.count<MAX_INK_POINTS){const p=inkPoint(point),last=g.stroke.points.at(-1);if(Math.hypot(p.x-last.x,p.y-last.y)>.65){g.stroke.points.push(p);ink.count++;render();}}return;
    }
    if(g.kind==='shape-placement'&&g.id===e.pointerId){shapeAt(point);render();return;}
    if(g.kind==='nav'){if(g.points.has(e.pointerId)){if(Math.hypot(e.clientX-g.screenStart.x,e.clientY-g.screenStart.y)>7)g.moved=true;g.points.set(e.pointerId,{x:e.clientX,y:e.clientY});navUpdate(g);render();}return;}
    if(g.kind!=='record'&&g.screenStart&&Math.hypot(e.clientX-g.screenStart.x,e.clientY-g.screenStart.y)>7){g.moved=true;stopHold();}
    if(g.kind==='background')return;
    if(g.kind==='lasso'&&g.id===e.pointerId){
      if(g.points.length<2000&&Math.hypot(point.x-g.points.at(-1).x,point.y-g.points.at(-1).y)>1){
        const local=(g.frames?g.frame:renderer.frames.find(f=>f.id===g.frame.id))?.unmap(point);if(local){if(g.correcting)correctProposal(proposal,source(),[g.local.at(-1),local],g.add,g.radius);g.points.push(point);g.local.push(local);}
      }
      render();
    }else if(g.kind==='erase'){
      if(g.id===e.pointerId){maskDab(g,point);render();}
    }else if(g.kind==='flow'){
      if(g.id===e.pointerId){paintFlowAt(g,point);render();}
    }else if(g.kind==='typo'){
      if(g.id===e.pointerId&&typo){typo.x=point.x;typo.y=point.y;render();}
    }else if(g.kind==='dream-frame'){
      if(g.id===e.pointerId){g.current=point;render();}
    }else if(g.kind==='dream-move'){
      if(g.id===e.pointerId){
        g.frame.transform.x=g.origin.x+(point.x-g.start.x);
        g.frame.transform.y=g.origin.y+(point.y-g.start.y);
        invalidateDream();render();
      }
    }else if(g.pointers?.has(e.pointerId)){
      if(g.kind==='record'&&!activateLoopMotion(g,e))return;
      g.pointers.set(e.pointerId,point);updateRecord(g);
    }
  });
  canvas.addEventListener('pointerup',e=>{
    stopHold();const g=gesture;if(!g)return;
    if(g.kind==='ink'&&g.id===e.pointerId){if(ink&&ink.count<MAX_INK_POINTS){const p=inkPoint(renderer.scenePoint(e)),last=g.stroke.points.at(-1);if(Math.hypot(p.x-last.x,p.y-last.y)>.25){g.stroke.points.push(p);ink.count++;}}gesture=null;updateInkUI();render();return;}
    if(g.kind==='shape-placement'&&g.id===e.pointerId){shapeAt(renderer.scenePoint(e));gesture=null;refresh();render();return;}
    if(g.kind==='nav'){g.points.delete(e.pointerId);if(g.points.size)navRebase(g);else{gesture=null;const tap={id:'nav',time:performance.now(),x:e.clientX,y:e.clientY};if(!g.moved&&Math.hypot(tap.x-g.screenStart.x,tap.y-g.screenStart.y)<7){if(doubleTap(lastTap,tap)){renderer.resetView();lastTap=null;message('View centered.');}else lastTap=tap;}else lastTap=null;render();}return;}
    if(g.kind==='background'&&g.id===e.pointerId){gesture=null;const tap={id:null,time:performance.now(),x:e.clientX,y:e.clientY};if(!g.moved&&Math.hypot(tap.x-g.screenStart.x,tap.y-g.screenStart.y)<7){if(doubleTap(lastTap,tap)){renderer.resetView();lastTap=null;message('View centered.');}else lastTap=tap;}else lastTap=null;refresh();render();return;}
    if(g.kind==='compose'&&!g.moved&&g.pointers.size===1){
      restoreRecord(g);gesture=null;selected=g.clip.id;
      if(g.handle){refresh();render();return;}
      const now=performance.now();
      if(lastTap?.id===selected&&now-lastTap.time<330&&g.clip.children.length){lastTap=null;enterMatter();}
      else{lastTap={id:selected,time:now};refresh();render();}
      return;
    }
    if(g.kind==='erase'&&g.id===e.pointerId){
      maskDab(g,renderer.scenePoint(e));flushMask(g.mask);edited(g.before);gesture=null;
      refresh();render();message('Eraser applied · original photo unchanged.');return;
    }
    if(g.kind==='dream-frame'&&g.id===e.pointerId){
      const before=snapshot(),frame=frameFromRect(g.start,g.current);
      gesture=null;
      if(frame){dream.frames.push(frame);dream.selectedId=frame.id;invalidateDream();edited(before);
        message('Frame C'+dream.frames.length+' placed · style '+(STYLES[frame.styleId]?.label??frame.styleId)+'.');}
      refresh();render();return;
    }
    if(g.kind==='dream-move'&&g.id===e.pointerId){
      gesture=null;
      const moved=Math.hypot(g.frame.transform.x-g.origin.x,g.frame.transform.y-g.origin.y)>1;
      invalidateDream();
      if(moved)edited(g.before);
      refresh();render();return;
    }
    if(g.kind==='typo'&&g.id===e.pointerId){gesture=null;refresh();render();return;}
    if(g.kind==='flow'&&g.id===e.pointerId){
      paintFlowAt(g,renderer.scenePoint(e));flushFlow(g.flow);edited(g.before);gesture=null;
      refresh();render();message('Flow applied · object moves within the loop.');return;
    }
    if(g.kind==='lasso'&&g.id===e.pointerId){
      const p=renderer.scenePoint(e),local=(g.frames?g.frame:renderer.frames.find(f=>f.id===g.frame.id))?.unmap(p);
      if(local){if(g.correcting)correctProposal(proposal,source(),[g.local.at(-1),local],g.add,g.radius);g.points.push(p);g.local.push(local);}gesture=null;
      try{
        if(g.correcting){cutHistory.commit(g.cutBefore);selectionLearn(g.cutBefore,g.add?'add':'subtract','brush');refresh();render();}
        else if(workshop==='cut')propose(g);
        else if(g.group)cutGroupActor(g);
        else liveCutActor(g);
      }catch(err){message(err.message);refresh();render();}
      finally{endLiveLasso(g);refresh();render();}
    }else if(g.pointers?.has(e.pointerId)){
      if(g.kind==='record'&&!activateLoopMotion(g,e)){
        g.pointers.delete(e.pointerId);g.screenStarts.delete(e.pointerId);
        if(g.pointers.size){rebase(g);return;}
        restoreRecord(g);gesture=null;selected=g.clip.id;
        const now=performance.now();
        if(!g.handle&&lastTap?.id===selected&&now-lastTap.time<330&&g.clip.children.length){lastTap=null;enterMatter();}
        else{lastTap=g.handle?null:{id:selected,time:now};refresh();render();}
        return;
      }
      g.pointers.set(e.pointerId,renderer.scenePoint(e));updateRecord(g,true);
      g.pointers.delete(e.pointerId);g.screenStarts?.delete(e.pointerId);
      if(g.pointers.size){rebase(g);return;}
      gesture=null;document.body.classList.remove('recording');if(g.kind==='compose')finishCompose(g);else{lastTap=null;finishRecord(g);}refresh();render();
    }
  });
  const cancel=e=>{
    stopHold();const g=gesture;if(!g)return;
    if(g.kind==='ink'&&g.id===e.pointerId){gesture=null;updateInkUI();render();return;}
    if(g.kind==='shape-placement'&&g.id===e.pointerId){shapeState=g.origin;proposal=g.before.proposal;shapeDraft=!!g.before.shapeDraft;shapePreview=null;if(shapeDraft)updateShape();gesture=null;refresh();render();return;}
    if(g.kind==='nav'||g.kind==='background'){gesture=null;refresh();render();return;}
    if((g.kind==='erase'||g.kind==='flow')&&g.id===e.pointerId){restore(g.before);gesture=null;}
    else if(g.kind==='lasso'&&g.id===e.pointerId){if(g.correcting)proposal=g.cutBefore.proposal;gesture=null;endLiveLasso(g);}
    else if(['dream-frame','dream-move','typo'].includes(g.kind)&&g.id===e.pointerId){if(g.before)restore(g.before);gesture=null;invalidateDream();}
    else if(g.pointers?.has(e.pointerId)){
      restoreRecord(g);gesture=null;document.body.classList.remove('recording');if(g.kind==='record'&&g.wasPlaying)resumeLoop();
    }else return;
    message('Gesture cancelled.');refresh();render();
  };
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
  // Run after the existing gesture handlers, including their early returns.
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(name,()=>{syncGestureChrome();if(name!=='pointermove')wakeChrome();});
  document.addEventListener('pointerdown',wakeChrome,{capture:true,passive:true});
  document.addEventListener('focusin',wakeChrome);

  $('mode-toggle').onclick=()=>{if(gesture||ink||pending||film?.busy)return;expert=!expert;try{localStorage.setItem('dalicut:expert',String(expert));}catch{}if(!expert&&editorPhase==='animate')timelineOpen=false;showMode();refresh();render();};
  $('project-guide').onclick=()=>{closePanels();$('help-open').click();};
  $('add-text').onclick=()=>{if(ink||pending||gesture)return;if(workshop==='animate'&&tool!=='record')setWorkshop('compose');closePanels();$('creative-text').value='';$('text-sheet').showModal();$('creative-text').focus();};
  $('text-close').onclick=()=>$('text-sheet').close();
  $('text-add').onclick=()=>{const generated=textMatter($('creative-text').value,$('creative-font').value,$('text-color').value);if(!generated)return;$('text-sheet').close();void saveGenerated(generated);};
  $('creative-text').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('text-add').click();}};
  $('add-drawing').onclick=()=>{if(ink||pending||gesture)return;if(workshop==='animate'&&tool!=='record')setWorkshop('compose');closePanels();ink={strokes:[],count:0};if(editorPhase==='animate'&&!clock.playing)resumeLoop();refresh();render();};
  $('ink-cancel').onclick=()=>{if(gesture||pending)return;ink=null;refresh();render();};
  $('ink-undo').onclick=()=>{if(!ink||gesture)return;const s=ink.strokes.pop();ink.count-=s?.points.length??0;updateInkUI();render();};
  $('ink-done').onclick=()=>{if(ink&&!gesture&&!pending)void saveGenerated(drawingMatter(ink.strokes));};
  $('loop-sound').onclick=()=>openSheet('sound');
  $('project-menu').insertBefore($('project-name'),$('save-shortcut'));
  const chooseTool=next=>{toolsOpen=!['record','navigate'].includes(next);closePanels();setWorkshop('animate');setTool(next);};
  const cutSelected=()=>{if(pending||gesture)return;if(editorPhase==='animate'){freezeLoopSelection();toolsOpen=false;setWorkshop('animate',{play:false});setTool('subclip');}else chooseTool('subclip');};
  $('phase-toggle').onclick=()=>{if(gesture||pending)return;const open=!phaseOpen;closePanels();phaseOpen=open;syncDrawers();};
  $('tools-toggle').onclick=()=>{if(gesture)return;toolsOpen=!toolsOpen;closePanels();syncDrawers();};
  $('timeline-toggle').onclick=()=>{if(gesture)return;timelineOpen=!timelineOpen;closePanels();syncDrawers();};
  $('fullscreen-toggle').onclick=()=>{if(gesture||exporting||film?.busy)return;freeView=!freeView;closePanels();syncDrawers();render();};
  function openLibrary(tab){
    if(pending||gesture||film?.busy||preview||freeView)return;
    if(editorPhase==='mount')film.pause();
    closePanels();paletteTab=tab;
    $('reserve-tray').hidden=false;$('reserve-toggle').setAttribute('aria-expanded','true');
    syncDrawers();renderPalette();void refreshLibrary();if(tab==='sources')void refreshKits();
  }
  const quickLibrary=()=>{const {tab}=libraryDestination(editorPhase);openLibrary(tab);};
  $('library-handle').onclick=quickLibrary;
  $('library-drawer-handle').onclick=closePanels;bindSwipe($('library-drawer-handle'),'y',direction=>{if(direction>0)closePanels();});
  bindSwipe($('phase-tabs'),'x',direction=>{if(pending||gesture||preview||exporting||film?.busy)return;const next=adjacentPhase(editorPhase,direction);if(next===editorPhase||next==='animate'&&!project.roots.length)return;if(next==='mount')void enterExport();else switchPhase(next);});
  $('reserve-toggle').onclick=quickLibrary;
  $('scene-library').onclick=()=>openLibrary('scenes');
  $('top-library').onclick=()=>{if(pending||gesture||film?.busy)return;if(!$('reserve-tray').hidden)closePanels();else quickLibrary();};
  $('library-new-scene').onclick=()=>{closePanels();void newScene();};
  $('library-open-film').onclick=()=>{closePanels();if(editorPhase!=='mount')void enterExport();};
  $('film-create').onclick=()=>switchPhase('compose');
  const saveCurrentFromFilm=async(kind)=>{
    if(editorPhase!=='mount'||film.busy||!project.roots.length)return;
    film.pause();film.busy=true;film.ui();
    const previousView=renderer.view;
    try{
      if(kind==='project'){await exportProjectFile();}
      else{
        // Temporarily use the editor's scene assets, not the film's selected
        // shot. Restore the film and its selection without navigating away.
        renderer.clearMorph();renderer.setAssets(assets);renderer.resetView();
        renderer.render(project,viewPhase(),null,effects,[],shapes,{grade:gradeOf(look),staticCreative:true});
        const blob=await renderer.capture({width:1080});download(blob,'DaliCut-scene-'+timestamp()+'.png');message('Scene image ready · PNG download started.');
      }
    }catch(error){message('Scene export failed: '+error.message);}
    finally{renderer.setView(previousView);film.shown=null;film.busy=false;film.draw();film.ui();}
  };
  $('film-export-image').onclick=()=>saveCurrentFromFilm('image');
  $('film-export-project').onclick=()=>saveCurrentFromFilm('project');
  $('top-keep').onclick=()=>newScene();
  $('library-mode-matter').onclick=()=>openLibrary('sources');
  $('library-mode-scene').onclick=()=>openLibrary('scenes');
  $('save-scene').onclick=()=>saveProject();
  $('start-import').onclick=quickLibrary;
  $('add-photo').onclick=()=>openLibrary('sources');
  $('reserve-search').onclick=async()=>{if(pending||gesture||film?.busy)return;await refreshWebFragmentIndex().catch(()=>{});if(!pending&&!gesture&&!film?.busy)picker.open('search');};
  $('reserve-import').onclick=()=>{
    if(pending||gesture||film?.busy)return;
    const tab=paletteTab;
    if(editorPhase==='mount'){switchPhase('cut');openLibrary(tab);}
    picker.open(tab==='forms'?'symbols':'photos');
  };
  $('phase-cut').onclick=()=>switchPhase('cut');$('phase-compose').onclick=()=>switchPhase('compose');$('phase-animate').onclick=()=>switchPhase('animate');$('phase-mount').onclick=enterExport;
  $('pieces-toggle').onclick=()=>togglePanel('pieces-panel','pieces-toggle');$('pieces-close').onclick=closePanels;
  $('reserve-close').onclick=()=>{closePanels();$('top-library').focus();};
  $('matter-toggle').onclick=()=>togglePanel('matter-menu','matter-toggle');
  $('matter-close').onclick=closePanels;
  $('project-toggle').onclick=()=>togglePanel('project-menu','project-toggle');
  $('project-close').onclick=closePanels;
  $('matter-enter').onclick=enterMatter;$('level-back').onclick=leaveMatter;
  $('matter-stash').onclick=stashMatter;$('matter-copy-library').onclick=()=>stashMatter();
  $('matter-cut').onclick=cutSelected;
  $('motion-preset').replaceChildren(new Option('Keep existing motion','keep'),...Object.entries(ANIMATION_PRESETS).map(([id,label])=>new Option(label,id)));
  $('matter-effects').onclick=()=>{
    const item=selection();if(!item||gesture||pending)return;
    const type=item.clip.assetId?assets.get(item.clip.assetId)?.matter?.kind:'group';
    const c=normalizeCreative(effects.get(item.clip.id)?.creative);
    const choices=effectChoices(type,expert);if(!choices.includes(c.kind))choices.push(c.kind);
    $('creative-preset').replaceChildren(...choices.map(k=>new Option(CREATIVE_EFFECTS[k],k)));
    $('creative-preset').value=c.kind;$('creative-amount').value=Math.round(c.amount*100);$('creative-reactive').checked=c.reactive;$('creative-speed').value=String(c.speed);$('motion-preset').value='keep';
    $('creative-note').textContent=audioState?'Sound reacts live. The latest response is saved for playback and export.':'Choose a sound source with Sound before capturing its response.';
    renderEffectTiles('motion-preset','motion-tiles');renderEffectTiles('creative-preset','creative-tiles');
    $('motion-sheet').showModal();
  };
  $('motion-close').onclick=()=>$('motion-sheet').close();
  $('motion-apply').onclick=()=>{
    const item=selection(),frame=selectedFrame();if(!item||!frame||gesture||pending)return;
    const before=snapshot(),base={...frame.transform};
    if($('motion-preset').value!=='keep'){item.clip.transform=base;item.clip.tracks=presetTracks(base,$('motion-preset').value,viewPhase());}
    finishSoundCapture();const old=normalizeCreative(effects.get(item.clip.id)?.creative),kind=$('creative-reactive').checked&&$('creative-preset').value==='none'?'pulse':$('creative-preset').value,creative=normalizeCreative({kind,amount:Number($('creative-amount').value)/100,speed:Number($('creative-speed').value),reactive:$('creative-reactive').checked,envelope:old.envelope});
    effects.set(item.clip.id,{...effect(),creative});
    $('motion-sheet').close();resumeLoop();edited(before);refresh();render();
    if(creative.reactive&&audioState&&creative.kind!=='none'){
      learning?.event('sound-reactive');message('Live sound on · response saved automatically.');
    }else message(creative.reactive&&!audioState?'Connect Sound, then apply again to capture.':'Effect applied.');

  };
  $('matter-erase').onclick=()=>chooseTool('erase');$('matter-flow').onclick=()=>chooseTool('flow');$('matter-text').onclick=()=>chooseTool('typo');
  $('assisted-cut').onclick=()=>{const a=assets.get(selection()?.clip.assetId);if(a&&!pending&&!gesture){setWorkshop('cut');showSource(a);}};
  $('radial-close').onclick=closePanels;
  $('radial-cut').onclick=cutSelected;
  $('radial-copy').onclick=()=>{closePanels();duplicateSelected();};
  $('radial-loop').onclick=()=>{closePanels();if(editorPhase!=='animate')switchPhase('animate');freezeLoopSelection();refresh();render();};
  $('radial-group').onclick=()=>{closePanels();if(selection()?.clip.children.length)enterMatter();else groupSiblings();};
  $('radial-keep').onclick=()=>{closePanels();void stashMatter();};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('reserve-tray').hidden){closePanels();$('top-library').focus();}else if(e.key==='Escape'&&!$('radial-menu').hidden)closePanels();});
  $('matter-copy').onclick=()=>{closePanels();duplicateSelected();};
  $('fit-view').onclick=()=>{renderer.resetView();closePanels();render();};
  $('navigate-toggle').onclick=()=>{if(gesture||pending)return;const next=!navigating;setWorkshop('compose');navigating=next;refresh();render();};
  $('done-tool').onclick=()=>setWorkshop('compose');
  $('cut-whole').onclick=()=>switchPhase('compose');
  $('frames-toggle').onclick=()=>{if(lensOn())setWorkshop('compose');else{switchPhase('animate');chooseTool('frames');}};
  $('preview-toggle').onclick=()=>{if(pending||gesture||exporting)return;closePanels();preview=!preview;freeView=false;document.body.classList.toggle('preview',preview);$('preview-toggle').setAttribute('aria-pressed',String(preview));$('preview-toggle').lastChild.textContent=preview?'Back':'Preview';setControlIcon($('preview-toggle'),preview?'collapse':'play',preview?'Back to studio':'Preview');if(preview){setWorkshop('animate');if(dream.frames.length){setTool('frames');dream.voyage=true;}}else setWorkshop('compose');refresh();render();};
  $('save-shortcut').onclick=()=>{closePanels();saveProject();};
  $('project-new').onclick=newScene;$('project-duplicate').onclick=()=>duplicateScene();

  host.addEventListener('dragover',e=>e.preventDefault());host.addEventListener('drop',e=>{e.preventDefault();if(['cut','compose'].includes(editorPhase))importFiles([...e.dataTransfer.files]);});
  for(const b of document.querySelectorAll('[data-workshop]'))b.onclick=()=>setWorkshop(b.dataset.workshop);
  for(const b of document.querySelectorAll('[data-tool]'))b.onclick=()=>setTool(b.dataset.tool);
  for(const b of document.querySelectorAll('[data-correction]'))b.onclick=()=>{if(pending||gesture)return;correction=b.dataset.correction;if(shapeDraft)updateShape();refresh();render();};
  $('shape-apply').onclick=()=>{if(!pending&&!gesture){applyShape();refresh();render();}};
  $('cut-undo').onclick=undoCut;
  $('validate-cut').onclick=validateCut;
  const zoomCut=factor=>{if(pending||gesture||workshop!=='cut')return;const v=renderer.view,w=canvas.clientWidth/2,h=canvas.clientHeight/2,scale=Math.max(.08,Math.min(8,v.scale*factor)),k=scale/v.scale;renderer.setView({scale,x:w+(v.x-w)*k,y:h+(v.y-h)*k});render();};
  $('cut-zoom-in').onclick=()=>zoomCut(1.35);$('cut-zoom-out').onclick=()=>zoomCut(1/1.35);$('cut-fit').onclick=()=>{if(!gesture&&!pending){renderer.resetView();render();}};
  $('cut-method').onchange=()=>{if(shapeDraft)applyShape();if(hasSelection(proposal))learning?.event('cut-mixed');if($('cut-method').value==='shape'&&!availableSymbols.length){message('Add a shape to Library.');$('cut-method').value='lasso';}refresh();render();};
  $('shape-choice').onchange=e=>{shapeState.id=e.target.value;updateShape();refresh();render();};
  $('shape-size').oninput=e=>{shapeState.size=Number(e.target.value)/100;updateShape();render();};
  $('shape-angle').oninput=e=>{shapeState.angle=Number(e.target.value)*Math.PI/180;updateShape();render();};
  for(const button of document.querySelectorAll('[data-palette]'))button.onclick=()=>{paletteTab=button.dataset.palette;hideReserveContext();renderPalette();void refreshLibrary();if(paletteTab==='sources')void refreshKits();};
  $('reserve-style-toggle').onclick=()=>{$('reserve-style').hidden=!$('reserve-style').hidden;$('reserve-style-toggle').setAttribute('aria-expanded',String(!$('reserve-style').hidden));};
  $('material-style').onchange=()=>queueMaterialStyle(true);
  $('material-intensity').oninput=()=>queueMaterialStyle(false);
  $('material-intensity').onchange=()=>queueMaterialStyle(true);
  $('reserve-context-close').onclick=hideReserveContext;
  $('reserve-place').onclick=()=>{const item=contextMaterial;if(item){hideReserveContext();placePaletteItem(item);}};
  $('reserve-remove').onclick=()=>{const item=contextMaterial;if(item){hideReserveContext();removePaletteItem(item);}};
  $('kit-save').onclick=async()=>{if(pending||gesture)return;flushMaterialStyle();const name=$('kit-name').value.trim();if(!name){message('Name your library.');return;}pending=true;try{await saveKit({name,ids:reserve,assets,materialStyle,symbols:availableSymbols});$('kit-name').value='';message('Library kept.');await refreshKits();}catch(e){message(e.message);}finally{pending=false;refresh();}};

  $('cancel-cut').onclick=()=>{if(gesture)return;if(cutAnalysisPending){requestId++;sam?.dispose();sam=null;cutAnalysisPending=false;pending=false;refresh();render();message('Analysis stopped. Previous selection kept.');return;}if(pending)return;const before=cutSnapshot();resetCutSelection({keepHistory:true});cutHistory.commit(before);refresh();render();message('Selection cleared. Undo to restore.');};
  $('model').onclick=()=>{model=!model;$('model').setAttribute('aria-pressed',String(model));};
  $('magnet').onclick=()=>{magnet=!magnet;$('magnet').setAttribute('aria-pressed',String(magnet));};
  $('clear-flow').onclick=()=>{
    const item=selection();if(!item||gesture)return;
    if(!item.clip.flow){refresh();return;}
    const before=snapshot();delete item.clip.flow;edited(before);refresh();render();message('Flow removed.');
  };
  $('group').onclick=$('group-collage').onclick=groupSiblings;$('ungroup').onclick=ungroupSelected;
  $('undo-top').onclick=()=>{if(editorPhase==='mount'){void film.undo();return;}if(workshop==='cut'&&(shapeDraft||cutHistory.canUndo)){undoCut();return;}if(!pending&&!gesture&&history.canUndo){const before=snapshot();restore(history.undo(before));markEdited(before);message('Action undone.');}};
  $('redo-top').onclick=()=>{if(editorPhase==='mount'){void film.redo();return;}if(workshop==='cut'&&cutHistory.canRedo){redoCut();return;}if(!pending&&!gesture&&history.canRedo){const before=snapshot();restore(history.redo(before));markEdited(before);message('Action redone.');}};
  $('cadence').onchange=e=>{
    const value=Number(e.target.value);if(gesture||!CADENCES.includes(value)){e.target.value=String(cadence);return;}
    const before=snapshot();cadence=value;edited(before);refresh();render();
  };
  $('typo-font').replaceChildren(...TEXT_FONTS.map(font=>{const option=document.createElement('option');option.value=font.id;option.textContent=font.label;return option;}));
  const syncTypo=()=>{
    if(!typo)return;
    typo.text=$('typo-text').value;typo.font=$('typo-font').value;
    typo.size=(Number($('typo-size').value)||30)/100;typo.angle=(Number($('typo-angle').value)||0)*Math.PI/180;
    render();
  };
  for(const id of ['typo-text','typo-font','typo-size','typo-angle'])$(id).addEventListener('input',syncTypo);
  $('dream-style').replaceChildren(...Object.entries(STYLES).map(([id,style])=>{const option=document.createElement('option');option.value=id;option.textContent=style.label;return option;}));
  $('dream-add').onclick=()=>{if(gesture||pending)return;captureDreamFrame();};
  $('dream-draw').onclick=()=>{dream.tool='draw';refresh();};
  $('dream-move').onclick=()=>{dream.tool='move';refresh();};
  $('dream-remove').onclick=()=>{
    const index=dream.frames.findIndex(frame=>frame.id===dream.selectedId);if(index<0)return;
    const before=snapshot();dream.frames.splice(index,1);dream.selectedId=dream.frames[Math.min(index,dream.frames.length-1)]?.id??null;
    invalidateDream();edited(before);refresh();render();
  };
  const moveFrame=step=>{
    if(!dream.selectedId)return;
    const before=snapshot(),ordered=moveDreamFrame(dream.frames,dream.selectedId,step);
    if(ordered===dream.frames)return;
    dream.frames=ordered;invalidateDream();edited(before);refresh();render();
  };
  $('dream-up').onclick=()=>moveFrame(-1);
  $('dream-down').onclick=()=>moveFrame(1);
  $('dream-style').onchange=()=>{
    const frame=dream.frames.find(entry=>entry.id===dream.selectedId);if(!frame)return;
    const before=snapshot();frame.styleId=$('dream-style').value;invalidateDream();edited(before);refresh();render();
  };
  $('dream-play').onclick=()=>{
    if(!dream.frames.length)return;
    dream.voyage=!dream.voyage;$('dream-play').setAttribute('aria-pressed',String(dream.voyage));
    if(dream.voyage)clock.play(performance.now());else clock.pause(performance.now());
    lastRenderedPhase=NaN;refresh();render();
  };
  $('typo-cut').onclick=()=>applyTypo('cut');
  $('typo-hole').onclick=()=>applyTypo('hole');
  $('typo-split').onclick=()=>applyTypo('split');
  $('preset').replaceChildren(...Object.entries(PRESETS).map(([key,value])=>{const option=document.createElement('option');option.value=key;option.textContent=value.label;return option;}));
  $('preset').onchange=e=>{
    if(pending||gesture||!PRESETS[e.target.value]){refresh();return;}
    const before=snapshot();look=e.target.value;const chosen=preset(look);thumbs.clear();
    edited(before);refresh();render();message('Mood · '+chosen.label);
  };
  $('up').onclick=()=>reorder(1);$('down').onclick=()=>reorder(-1);$('remove').onclick=removeSelected;
  $('reset-loop').onclick=()=>{
    if(gesture)return;const clip=selection()?.clip;if(!clip)return;
    const before=snapshot();clip.tracks=[];shapes.delete(clip.id);
    const rest=assets.get(clip.assetId)?.material?.rest;
    if(rest){clip.transform={...rest};clip.pivot={x:0,y:0};}
    edited(before);refresh();render();message('Loop cleared.');
  };
  $('style').onchange=e=>{if(selected&&!gesture){const before=snapshot();effects.set(selected,{...effect(),mode:Number(e.target.value)});edited(before);refresh();render();}};
  $('intensity').oninput=e=>{if(selected&&!gesture){intensityBefore??=snapshot();effects.set(selected,{...effect(),intensity:Number(e.target.value)/100});render();}};
  $('intensity').onchange=()=>{edited(intensityBefore);intensityBefore=null;refresh();};
  $('playhead').oninput=e=>{if(gesture||pending)return;const now=performance.now();freezeLoopSelection();clock.seek(Number(e.target.value)/1000,now);syncPlay();render();};
  $('play').onclick=()=>{
    if(gesture||pending)return;
    if(clock.playing){freezeLoopSelection();learning?.event('loop-frozen');}else resumeLoop();
    render();
  };
  $('duration').onchange=e=>{
    const secs=Number(e.target.value);if(gesture||!Number.isFinite(secs)||secs<1||secs>60){e.target.value=project.durationMs/1000;return;}
    const before=snapshot();project.durationMs=secs*1000;clock.setDuration(project.durationMs,performance.now());edited(before);refresh();render();
  };
  $('flip-h').onclick=()=>flipSelected('h');
  $('flip-v').onclick=()=>flipSelected('v');
  $('save-project').onclick=saveProject;
  $('project-name').onchange=markScene;
  $('project-name').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();markScene();void autosave.flush();}};
  $('project-file').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)void importProjectFile(file);};
  $('sound-open').onclick=()=>openSheet('sound');
  $('export-open').onclick=()=>openSheet('export');
  $('sheet-close').onclick=()=>$('sheet').close();
  $('export-image').onclick=exportImage;
  $('export-video').onclick=exportVideo;
  $('export-file').onclick=exportProjectFile;
  $('audio-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      pending=true;message('Loading audio…');
      const info=await audio.loadFile(file);
      audioState={name:info.name,mediaId:null,blob:file,volume:.8,reactivity:0};
      audio.setVolume(.8);refreshSound();
      message('Audio “'+info.name+'” · '+(info.durationMs/1000).toFixed(1)+' s');markScene();
    }catch(error){message('Audio failed: '+error.message);}
    finally{pending=false;refresh();}
  };
  $('record-mic').onclick=async()=>{
    try{
      await audio.startMic();
      audioState={name:'Micro',mediaId:null,blob:null,volume:.8,reactivity:0};
      audio.setVolume(.8);refreshSound();
      markScene();message('Microphone active. Live microphone audio is not recorded.');
    }catch(error){message('Microphone unavailable: '+error.message);}
  };
  $('clear-audio').onclick=()=>{finishSoundCapture();audio.stop();audioState=null;refreshSound();markScene();message('Audio removed.');};
  $('audio-volume').oninput=e=>{if(!audioState)return;audioState.volume=Number(e.target.value)/100;audio.setVolume(audioState.volume);};
  $('audio-volume').onchange=markScene;
  $('audio-reactivity').oninput=e=>{if(!audioState)return;audioState.reactivity=Number(e.target.value)/100;render();};
  $('audio-reactivity').onchange=markScene;
  refreshSound();
  try{
    let last=null;try{last=localStorage.getItem(ACTIVE_SCENE_KEY);}catch{}
    if(last&&await projectStore.get(last))await openDocument(last,{startup:true});
    else{await restorePalette();switchPhase('cut');}
  }catch(error){message('Could not restore the local workspace: '+error.message);switchPhase('cut');}
  refresh();render();void refreshLibrary();learning.setReady();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!pending&&!gesture){flushMaterialStyle();void autosave.flush();}});
  window.addEventListener('pagehide',()=>{if(!pending&&!gesture)void autosave.flush();});

  const tick=now=>{
    if(editorPhase==='mount'){film.tick(now);requestAnimationFrame(tick);return;}
    if(workshop!=='cut'&&(dream.voyage||(clock.playing&&(editorPhase==='animate'||workshop==='animate'||walk().some(({clip})=>clip.tracks.length||shapes.get(clip.id)?.keys?.length))&&viewPhase(now)!==lastRenderedPhase)))render(now);const phase=clock.phase(now);if(editorPhase==='animate'){$('playhead').value=Math.floor(phase*1000);$('timecode').textContent=(phase*project.durationMs/1000).toFixed(1)+' s';$('timeline').style.setProperty('--playhead',phase*100+'%');}
    requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
}
start().catch(e=>{message('Rendering unavailable: '+e.message);$('empty').querySelector('strong').textContent='Graphics unavailable';$('empty').querySelector('span').textContent='DaliCut requires WebGL. Use a browser with graphics acceleration enabled.';$('start-import').hidden=true;$('action-strip').hidden=true;$('library-handle').hidden=true;$('bottom-panel').querySelector('.drawer-tabs').hidden=true;for(const id of ['phase-cut','phase-compose','phase-animate','phase-mount','top-library','top-keep','add-photo','add-text','add-drawing','loop-sound','tools-toggle','project-toggle','fullscreen-toggle'])$(id).disabled=true;});

if(import.meta.env.PROD&&'serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline-status').textContent='Library available offline.';}).catch(()=>{$('offline-status').textContent='Offline cache unavailable.';}),{once:true});
}
