import {createClip,createProject,captureBranch,evaluateScene,createDocument,cloneClip,groupClips,offsetRoots,deserializeDocument,LoopClock,localMatrix,wrap,defaultTransform,maskSize,createMask,maskPolygon,composeMasks,effectiveMask,cutActor,cutGroup,paintMask,flushMask,ungroupActor,createFlow,paintFlow,flushFlow,eraseActor,maskEmpty,planDream,cameraAt,createDreamFrame,moveDreamFrame,styleMixAt,STYLES} from '../core/index.js';
import {ImageAssets,assetRecord} from '../renderer/assets.js';
import {encodeMedia,decodeMedia,restoreDocument,exportDocumentFile,dataURLToBlob,blobToCanvas} from '../storage/codec.js';
import {projectStore,mediaStore} from '../storage/database.js';
import {AudioEngine} from '../audio/engine.js';
import {reactivityGain} from '../audio/reactivity.js';
import {recordingSupport,download,downloadText,recordLoop,timestamp} from '../export/output.js';
import {MoovRenderer} from '../renderer/pixi-renderer.js';
import {SCENE,toLocal,sceneFit,withinScene} from '../renderer/geometry.js';
import {selectionPolygon} from '../mosh/material.js';
import {recordTimeline,timelineTracks,touchTransform,sampleShape} from '../mosh/loop-record.js';
import {pullField,fieldActive,zeroField} from '../mosh/deform.js';
import {CutterClient} from '../cutter/client.js';
import {pairedPlacement} from '../cutter/pair.js';
import {lassoProposal,magneticProposal,normalizedPoints,correctProposal} from '../cutter/proposal.js';
import {instantiate,snapCenter} from '../composition/reserve.js';
import {stopMotionPhase,CADENCES} from '../mosh/cadence.js';
import {timelineRows} from './timeline.js';
import {PRESETS,DEFAULT_PRESET,preset,gradeOf} from '../mosh/presets.js';
import {EditHistory} from './history.js';
import {scopeFrame,scopeIds} from './scope.js';
import {workbenchState} from './workbench.js';
import {matterPreview,matterThumbnail} from './matter-preview.js';
import {gestureHidesChrome,canQuietChrome,contextVisible} from './chrome.js';
import {FilmStudio} from './film-studio.js';
import {TEXT_FONTS,fontCss,textMask,fitFontSize} from '../mask/text.js';

const $=id=>document.getElementById(id);
const assets=new ImageAssets(),renderer=new MoovRenderer(assets);
const project=createProject([],4000),clock=new LoopClock(project.durationMs),effects=new Map(),shapes=new Map();
const cutProject=createProject([],4000),reserve=[],thumbs=new Map();
let selected=null,tool='record',workshop='compose',gesture=null,pending=false,cutSource=null,proposal=null,correction='add',model=false,magnet=true,requestId=0;
let cutter,sam,maskCanvas,maskPreview,importing=false,cadence=8,lastRenderedPhase=NaN,intensityBefore=null,typo=null;
let dream={frames:[],selectedId:null,voyage:false,tool:'draw'},dreamPlan=null;
// Frames are a guide of the animate workshop, not a workshop of their own:
// the lens is on when the frames tool is active or the projection is running.
const lensOn=()=>workshop==='animate'&&(tool==='frames'||dream.voyage);
const invalidateDream=()=>{dreamPlan=null;};
const history=new EditHistory();
const binder={mode:'off',intensity:0};
const audio=new AudioEngine();
let audioState=null,currentId=null,musicPulse=1,exporting=false,look='neutre';
let film=null,libraryMode='matter';
let editorPhase='cut',focusId=null,navigating=false,preview=false,holdTimer=null,lastTap=null,cutView=null;
let quietTimer=null;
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
  if(text&&!/erreur|impossible|indisponible|introuvable|manquant|échou|annul|refus|invalide|ne peut pas/i.test(text))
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
    const drawer=toolsOpen||timelineOpen||phaseOpen||['reserve-tray','matter-menu','project-menu','pieces-panel'].some(id=>!$(id).hidden);
    if(canQuietChrome({gesture,pending,proposal,busy:exporting||film?.busy,drawer,dialog:$('sheet').open,activeTool:$('action-strip').classList.contains('tool-active')}))
      document.body.classList.add('chrome-quiet');
  },3500);
}
function closePanels(){
  phaseOpen=false;syncDrawers();
  for(const [panel,button] of [['reserve-tray','reserve-toggle'],['matter-menu','matter-toggle'],['project-menu','project-toggle'],['pieces-panel','pieces-toggle']]){
    $(panel).hidden=true;$(button).setAttribute('aria-expanded','false');
  }
}
function syncDrawers(){
  syncGestureChrome();wakeChrome();
  $('phase-toggle').textContent=({cut:'Découper',compose:'Coller',animate:'Animer',mount:'Monter'})[editorPhase]+' '+(phaseOpen?'▴':'▾');
  $('phase-toggle').setAttribute('aria-expanded',String(phaseOpen&&!freeView));
  $('phase-tabs').hidden=!phaseOpen||freeView;
  $('tool-drawer').hidden=!toolsOpen||editorPhase==='mount';
  $('action-strip').hidden=!contextVisible({montage:editorPhase==='mount',activeTool:$('action-strip').classList.contains('tool-active'),selection:!$('selection-actions').hidden,source:workshop==='cut'&&!!source(),toolsOpen});
  $('tools-toggle').hidden=editorPhase==='mount';
  $('tools-toggle').setAttribute('aria-expanded',String(toolsOpen));
  $('tools-toggle').textContent=toolsOpen?'Outils ▾':'Outils ▴';
  const montage=editorPhase==='mount';
  const timelineAvailable=montage||(editorPhase==='animate'&&workshop!=='cut');
  $('timeline-toggle').hidden=!timelineAvailable;
  $('timeline-toggle').setAttribute('aria-controls',montage?'film-panel':'timeline-drawer');
  $('timeline-drawer').hidden=montage||!timelineAvailable||!timelineOpen;
  $('film-panel').hidden=!montage||(!timelineOpen&&!film?.abort);
  $('film-play').hidden=!montage;
  $('phase-toggle').disabled=montage&&!!film?.busy;
  if(montage){$('fullscreen-toggle').disabled=!!film?.busy;$('timeline-toggle').disabled=!!film?.busy;}else $('timeline-toggle').disabled=false;
  $('timeline-toggle').setAttribute('aria-expanded',String(timelineAvailable&&timelineOpen));
  $('timeline-toggle').textContent=(montage?'Montage':'Calques')+(timelineOpen?' ▾':' ▴');
  document.body.classList.toggle('free-view',freeView);
  $('fullscreen-toggle').setAttribute('aria-pressed',String(freeView));
  $('fullscreen-toggle').setAttribute('aria-label',freeView?'Afficher les menus':'Masquer les menus');
  $('fullscreen-toggle').title=freeView?'Afficher les menus':'Masquer les menus';
  $('fullscreen-toggle').textContent=freeView?'▣':'⛶';
}
function togglePanel(panel,button){
  const show=$(panel).hidden;closePanels();$(panel).hidden=!show;$(button).setAttribute('aria-expanded',String(show));
}
function openMatter(){
  if(!selection()||workshop==='cut')return;
  closePanels();$('matter-menu').hidden=false;$('matter-toggle').setAttribute('aria-expanded','true');refresh();
}
function enterMatter(){
  if(gesture||pending)return;lastTap=null;
  const item=selection();if(!item?.clip.children.length)return;
  focusId=item.clip.id;let carrier=item.clip;while(carrier.children.length===1&&carrier.children[0].mask&&maskEmpty(carrier.children[0].mask)&&carrier.children[0].children.length){carrier=carrier.children[0];focusId=carrier.id;}selected=null;closePanels();setWorkshop('compose');refresh();render();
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
function snapshot(){
  return structuredClone({roots:project.roots,reserve,shapes,effects,selected,focusId,editorPhase,cutSource,proposal,correction,workshop,tool,model,magnet,cadence,binder,look,dream,duration:project.durationMs,phase:clock.phase(performance.now()),playing:clock.playing});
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
  if(!s)return;focusId=s.focusId??null;editorPhase=s.editorPhase??'compose';closePanels();
  project.roots.splice(0,project.roots.length,...s.roots);reserve.splice(0,reserve.length,...s.reserve);
  shapes.clear();for(const [id,v] of s.shapes)shapes.set(id,v);
  effects.clear();for(const [id,v] of s.effects)effects.set(id,v);
  ({selected,cutSource,proposal,correction,workshop,tool,model,magnet,cadence}=s);if(workshop!=='cut'){workshop='compose';tool='record';}navigating=false;look=s.look??DEFAULT_PRESET;
  typo=null;dream=s.dream?structuredClone(s.dream):{frames:[],selectedId:null,voyage:false,tool:'draw'};invalidateDream();
  const a=source();cutProject.roots.splice(0,cutProject.roots.length);
  if(a){const scale=sceneFit(a.width,a.height);cutProject.roots.push(instantiate(a,'cut-'+a.id,{x:SCENE.width/2,y:SCENE.height/2,scaleX:scale,scaleY:scale}));}
  const now=performance.now();clock.pause(now);project.durationMs=s.duration;clock.setDuration(s.duration,now);clock.seek(s.phase,now);if(s.playing&&editorPhase==='animate'&&workshop!=='cut')clock.play(now);
  $('play').textContent=clock.playing?'Pause':'Lire';$('play').ariaLabel=clock.playing?'Mettre en pause':'Lire';
  intensityBefore=null;refresh();render();if(workshop!=='cut')drawMask();pruneAssets();
}
function drawMask(){
  if(!maskCanvas)return;
  const host=$('stage'),dpr=Math.min(devicePixelRatio||1,2),w=host.clientWidth,h=host.clientHeight;
  if(maskCanvas.width!==Math.round(w*dpr)||maskCanvas.height!==Math.round(h*dpr)){
    maskCanvas.width=Math.round(w*dpr);maskCanvas.height=Math.round(h*dpr);maskCanvas.style.width=w+'px';maskCanvas.style.height=h+'px';
  }
  const ctx=maskCanvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,maskCanvas.width,maskCanvas.height);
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
  if(editorPhase==='mount'){film?.draw();return;}
  const lasso=gesture?.kind==='lasso'&&!gesture.correcting?gesture.points:[];
  const phase=workshop==='cut'?0:viewPhase(now);lastRenderedPhase=phase;
  const reaction=audioState&&audioState.reactivity>0?reactivityGain(audio.sample(),audioState.reactivity):null;
  musicPulse=gesture?.frames?gesture.pulse:(reaction?.pulse??1);
  const dreamPhase=lensOn()||exporting?clock.phase(performance.now()):phase;
  const camera=dreamCamera(dreamPhase);
  const focusIds=focusId&&!preview&&!exporting&&!freeView&&workshop!=='cut'&&level()?new Set(walk([level()]).map(({clip})=>clip.id)):null;
  const mix=camera&&dreamPlan?styleMixAt(dreamPlan,dream.frames,dreamPhase):null;
  const grade=gradeFor(mix,mix?mix.t:0);
  renderer.render(activeProject(),phase,workshop==='cut'||preview||exporting||freeView?null:(gesture||workshop==='compose'||!selectedFrame()?.clip.tracks.length?selected:null),effects,lasso,shapes,{pulse:musicPulse,grade:workshop==='cut'?gradeOf('neutre'):grade,camera,focusIds});
  if(!dream.voyage)drawMask();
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
function gradePixels(canvas,grade){
  const context=canvas.getContext('2d',{willReadFrequently:true});
  const image=context.getImageData(0,0,canvas.width,canvas.height),data=image.data;
  const [tr,tg,tb]=grade.tint;
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    let r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255;
    const l=.299*r+.587*g+.114*b,s=smooth((l-.2)/.6),lift=grade.lift*.1;
    r=(l+(r-l)*grade.saturation)*tr;g=(l+(g-l)*grade.saturation)*tg;b=(l+(b-l)*grade.saturation)*tb;
    r+=grade.warm*((-.014)*(1-s)+.024*s);g+=grade.warm*(.002*(1-s)+.010*s);b+=grade.warm*(.020*(1-s)+(-.012)*s);
    r=r*(1-lift)+lift*.90;g=g*(1-lift)+lift*.93;b=b*(1-lift)+lift*.99;
    data[i]=Math.round(Math.max(0,Math.min(1,r))*255);
    data[i+1]=Math.round(Math.max(0,Math.min(1,g))*255);
    data[i+2]=Math.round(Math.max(0,Math.min(1,b))*255);
  }
  context.putImageData(image,0,0);
  return canvas;
}
function thumbnail(asset){
  const key=asset.id+'|'+look;
  if(thumbs.has(key))return thumbs.get(key);
  const c=document.createElement('canvas'),k=Math.min(1,112/Math.max(asset.source.width,asset.source.height));c.width=Math.max(1,Math.round(asset.source.width*k));c.height=Math.max(1,Math.round(asset.source.height*k));
  c.getContext('2d').drawImage(asset.source,0,0,c.width,c.height);
  gradePixels(c,gradeOf(look));
  const url=c.toDataURL();thumbs.set(key,url);return url;
}
function showSource(asset){
  cutSource=asset.id;proposal=null;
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
function addToScene(asset){
  if(pending||gesture)return;
  const before=snapshot();if(editorPhase!=='compose'||workshop!=='compose')switchPhase('compose');
  placeAsset(asset);edited(before);closePanels();refresh();render();message('Photo ajoutée.');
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
  message('Cadre C'+dream.frames.length+' posé sur ce que vous voyez.');
}
function setWorkshop(next){
  if(pending||gesture)return;
  if(next==='cut'&&workshop!=='cut'){cutView=renderer.view;renderer.resetView();}
  if(next!=='cut'&&workshop==='cut'&&cutView){renderer.setView(cutView);cutView=null;}
  workshop=next;tool='record';proposal=null;typo=null;navigating=false;closePanels();
  if(next!=='animate'&&dream.voyage){dream.voyage=false;$('dream-play').setAttribute('aria-pressed','false');}
  const now=performance.now();
  if(next!=='cut'&&(editorPhase==='animate'||preview))clock.play(now);else clock.pause(now);
  syncPlay();
  
  refresh();render();if(next!=='cut')drawMask();message('');
}
function syncPlay(){
  $('play').textContent=clock.playing?'Pause':'Lire';
  $('play').ariaLabel=clock.playing?'Mettre en pause':'Lire';
}
function switchPhase(next){
  if(pending||gesture||preview||exporting||film?.busy||next===editorPhase&&next==='mount')return;
  if(editorPhase==='mount')film.leave();
  if(next==='mount'){clock.pause(performance.now());audio.pause();editorPhase=next;timelineOpen=!film?.shots.length;toolsOpen=false;freeView=false;closePanels();refresh();if(maskCanvas)maskCanvas.getContext('2d').clearRect(0,0,maskCanvas.width,maskCanvas.height);film.enter();return;}
  if(next==='animate'&&audioState?.blob)audio.playAt(0,{loop:true});
  editorPhase=next;phaseOpen=false;toolsOpen=false;timelineOpen=false;
  if(next==='animate'){focusId=null;if(!project.roots.some(c=>c.id===selected))selected=project.roots.at(-1)?.id??null;}
  setWorkshop(next==='cut'?'cut':'compose');
}
function refresh(){
  document.body.dataset.phase=editorPhase;
  $('phase-mount').setAttribute('aria-pressed',String(editorPhase==='mount'));
  $('phase-mount').disabled=pending||!!gesture||!!film?.busy;
  if(editorPhase==='mount'){
    for(const id of ['phase-cut','phase-compose','phase-animate']){$(id).setAttribute('aria-pressed','false');$(id).disabled=!!film?.busy;}
    $('phase-animate').disabled=!project.roots.length;
    $('empty').hidden=true;syncDrawers();return;
  }
  $('save-scene').hidden=editorPhase!=='animate';$('save-scene').disabled=pending||!!gesture||!project.roots.length;
  $('project-settings').hidden=editorPhase!=='animate';$('frames-toggle').hidden=editorPhase!=='animate';$('sound-open').hidden=editorPhase!=='animate';
  $('navigate-toggle').hidden=editorPhase!=='compose';$('look-toggle').hidden=editorPhase==='cut';
  $('save-shortcut').hidden=editorPhase==='cut';$('project-name').hidden=editorPhase==='cut';$('scene-library').hidden=editorPhase==='cut';
  $('empty').hidden=activeProject().roots.length>0;
  $('undo-top').disabled=pending||!!gesture||!history.canUndo;$('redo-top').disabled=pending||!!gesture||!history.canRedo;
  $('cadence').value=String(cadence);$('duration').value=project.durationMs/1000;
  $('model').setAttribute('aria-pressed',String(model));$('magnet').setAttribute('aria-pressed',String(magnet));
  $('empty').querySelector('strong').textContent=editorPhase==='cut'?'Découper une photo':'Assembler un collage';
  $('empty').querySelector('span').textContent=editorPhase==='cut'?'Importez une photo, puis tracez le contour.':'Choisissez vos fragments dans la réserve.';
  $('start-import').textContent=editorPhase==='cut'?'+ Importer une photo':'Ouvrir la réserve';
  $('cut-actions').hidden=workshop!=='cut'||!source();$('compose-actions').hidden=editorPhase!=='compose'||workshop!=='compose';
  $('correction').hidden=!proposal;$('cancel-cut').hidden=importing||(!proposal&&!pending);$('validate-cut').disabled=pending;
  for(const b of document.querySelectorAll('[data-correction]'))b.setAttribute('aria-pressed',String(b.dataset.correction===correction));
  $('cut-method').disabled=pending||!!proposal;$('transport').hidden=editorPhase!=='animate'||workshop==='cut';$('scene-controls').hidden=workshop==='cut';
  $('reserve').replaceChildren();
  $('reserve').hidden=libraryMode==='scene';
  $('reserve-title').hidden=libraryMode==='scene'||!reserve.some(id=>!['photo','negative'].includes(assets.get(id)?.matter?.kind));
  for(const id of reserve.filter(id=>!['photo','negative'].includes(assets.get(id)?.matter?.kind))){
    const asset=assets.get(id),b=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    img.src=thumbnail(asset);img.alt='';label.textContent=asset.name;b.title=asset.name;
    b.append(img,label);b.setAttribute('aria-pressed',String(workshop==='cut'&&id===cutSource));
    b.onclick=()=>{if(pending||gesture)return;if(workshop==='cut'){showSource(asset);closePanels();}else addToScene(asset);};$('reserve').append(b);
  }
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
  $('matter-name').textContent=item?.clip.name??'Matière';
  $('matter-enter').disabled=!item?.clip.children.length;
  $('play').disabled=gesture?.kind==='lasso';
  for(const id of ['matter-cut','matter-animate','matter-stash','matter-copy','matter-erase','matter-flow','matter-text'])$(id).disabled=!item||pending;
  for(const id of ['matter-erase','matter-flow','matter-text','assisted-cut'])$(id).disabled=!item?.clip.assetId||pending;
  const ui=workbenchState({phase:editorPhase,workshop,tool,navigating,selected:!!item,children:!!item?.clip.children.length,empty:editorPhase==='cut'?!source():!project.roots.length});
  document.body.dataset.phase=editorPhase;
  $('phase-cut').setAttribute('aria-pressed',String(editorPhase==='cut'));$('phase-cut').disabled=!!gesture||pending;
  $('phase-compose').setAttribute('aria-pressed',String(editorPhase==='compose'));
  $('phase-animate').setAttribute('aria-pressed',String(editorPhase==='animate'));
  $('phase-compose').disabled=!!gesture||pending;$('phase-animate').disabled=!!gesture||pending||!project.roots.length;
  $('selection-name').textContent=item&&ui.idle?item.clip.name:'';
  $('selection-actions').hidden=!ui.idle||!item;
  $('matter-cut').hidden=true;$('matter-animate').hidden=!ui.canRecord;
  $('matter-stash').hidden=!ui.canStash;$('matter-enter').hidden=!ui.canEnter;$('matter-toggle').hidden=!ui.canMore;
  $('matter-erase').hidden=editorPhase!=='compose';$('matter-text').hidden=editorPhase!=='compose';
  $('assisted-cut').hidden=true;$('matter-flow').hidden=true;
  $('brush-controls').hidden=ui.active!=='erase';
  $('pieces-toggle').hidden=workshop==='cut';$('pieces-toggle').textContent='Pièces '+levelRoots().length;
  $('level-back').hidden=!focusId||!ui.idle;$('level-name').textContent=workshop==='cut'?'':level()?.name??'';
  $('add-photo').hidden=editorPhase!=='cut';$('reserve-toggle').hidden=editorPhase!=='compose';
  $('preview-toggle').hidden=editorPhase!=='animate';
  $('add-photo').disabled=!!gesture||pending;$('reserve-toggle').disabled=!!gesture||pending||!ui.idle;
  $('pieces-toggle').disabled=!ui.idle||pending||!!gesture;
  $('project-toggle').disabled=!!gesture||pending||(!ui.idle&&editorPhase!=='cut');
  $('export-open').hidden=editorPhase==='cut';$('export-open').disabled=!!gesture||pending||!ui.idle||!project.roots.length;
  $('preview-toggle').disabled=!preview&&(!!gesture||pending||!ui.idle);
  $('level-back').disabled=!!gesture||pending;
  $('done-tool').disabled=!!gesture||pending;
  $('done-tool').hidden=ui.idle;
  $('done-tool').textContent=ui.active==='record'?'Annuler':'Terminer';
  $('active-tool').textContent=gesture?.kind==='record'?'Enregistrement… relâchez pour boucler.':ui.hint;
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
  for(const id of ['matter-copy','remove','up','down','ungroup'])$(id).hidden=editorPhase!=='compose';
  $('clear-flow').hidden=true;$('reset-loop').hidden=editorPhase!=='animate';$('intensity').value=Math.round(effect().intensity*100);$('style').value=effect().mode;
  
  $('typo-controls').hidden=workshop==='cut'||tool!=='typo';
  $('dream-controls').hidden=workshop!=='animate'||tool!=='frames';
  const chosen=dream.frames.find(frame=>frame.id===dream.selectedId)??null;
  $('dream-remove').disabled=!chosen;$('dream-up').disabled=!chosen;$('dream-down').disabled=!chosen;
  $('dream-count').textContent=dream.frames.length?(dream.frames.length+' cadre'+(dream.frames.length>1?'s':'')):'';
  if(chosen&&$('dream-style').value!==chosen.styleId&&document.activeElement!==$('dream-style'))$('dream-style').value=chosen.styleId;
  $('dream-play').disabled=dream.frames.length<1;
  $('dream-draw').setAttribute('aria-pressed',String(dream.tool==='draw'));
  $('dream-move').setAttribute('aria-pressed',String(dream.tool==='move'));
  
  $('binder-controls').hidden=workshop==='cut';
  $('preset').value=look;
  
  // A new contour must expose confirmation even after a fullscreen lasso.
  if(proposal&&proposal!==lastDrawerProposal){toolsOpen=true;freeView=false;}
  lastDrawerProposal=proposal;
  if(['erase','typo','frames','flow'].includes(ui.active)&&!freeView)toolsOpen=true;
  $('fullscreen-toggle').disabled=!!gesture||exporting;
  refreshTimeline();syncDrawers();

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
    track.setAttribute('aria-label',row.animated?'Boucle enregistrée':'Calque statique');
    b.append(name,track);b.onclick=()=>{selected=row.id;closePanels();refresh();render();};rows.append(b);
  }
  $('playhead').disabled=!!gesture||pending;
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
async function importFiles(files){
  if(pending||gesture||!files.length)return;
  const before=snapshot();pending=true;importing=true;refresh();message('Import…');const errors=[],added=[];
  for(const file of files.slice(0,1))try{const asset=await assets.import(file);asset.matter={kind:'photo'};added.push(asset);}
  catch(e){errors.push(file.name+' : '+e.message);}
  pending=false;importing=false;
  if(added.length){switchPhase('cut');showSource(added[0]);toolsOpen=true;edited(before);closePanels();}
  refresh();render();message(errors.join(' · ')||(added.length?'Photo prête à découper.':''));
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
  const before=snapshot(),asset=source(),token=++requestId;
  pending=true;refresh();message('Rangement du fragment…');
  try{
    const crop=await client().pair(asset,proposal);if(token!==requestId)return;
    const place=pairedPlacement(asset,crop);
    const positive=assets.addGenerated({rgba:crop.positive,pixelWidth:crop.width,pixelHeight:crop.height,width:place.width,height:place.height,name:'Fragment · '+asset.name,original:asset.original});
    positive.matter={kind:'positive'};
    const clip=instantiate(positive,crypto.randomUUID());
    const doc=createDocument({project:createProject([clip],project.durationMs),assets:[assetRecord(positive)],selected:clip.id,binder,look:'neutre',cadence});
    const encoded=await encodeMedia(doc,assets,blob=>mediaStore.put(blob));
    await projectStore.save({id:crypto.randomUUID(),name:positive.name,kind:'matter',document:encoded,thumbnail:matterThumbnail([clip],id=>assets.get(id))});
    proposal=null;edited(before);await refreshLibrary();
    message('Fragment rangé. Découpez encore ou passez à Coller.');
  }catch(e){if(token===requestId)message(e.message);}
  finally{if(token===requestId){pending=false;refresh();render();}}
}

// LiveCut: the region becomes a child actor sharing the same photograph and
// mask space. No pixels are copied, the parent is punched with a hole, and the
// child inherits the animation of its source because it lives inside it.
function extractActor(actor,mask){
  const child=cutActor(actor,{id:crypto.randomUUID(),name:actor.name+' · prélevé',mask});
  child.transform=defaultTransform();actor.children.push(child);
  effects.set(child.id,{mode:0,intensity:.65});return child;
}
function liveCutActor(g){
  const actor=g.frame.clip,asset=assets.get(actor.assetId);
  if(!asset)throw new Error('Choisissez une matière photographique.');
  if(g.local.length<3)throw new Error('Entourez une zone pour la prélever.');
  const {w,h}=actor.mask??maskSize(asset.width,asset.height);
  const mask=maskPolygon(w,h,g.local.map(p=>({x:p.x/asset.width,y:p.y/asset.height})));
  const visible=effectiveMask(actor);
  if(maskEmpty(visible?composeMasks(visible,mask):mask))throw new Error('Aucune matière dans ce contour.');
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
  if(!frame||!frame.clip.assetId){message('Sélectionnez une matière photographique.');typo=null;return;}
  const centre=frame.map({x:0,y:0});
  typo={actorId:frame.clip.id,x:centre.x,y:centre.y,
    size:(Number($('typo-size').value)||30)/100,angle:(Number($('typo-angle').value)||0)*Math.PI/180,
    text:$('typo-text').value||'',font:$('typo-font').value||'serif'};
  selected=frame.clip.id;
}
function typoMaskFor(actor,frame,{perGrapheme=false}={}){
  const asset=assets.get(actor.assetId);
  const {w,h}=actor.mask??maskSize(asset.width,asset.height);
  const local=frame.unmap({x:typo.x,y:typo.y});
  if(!local)throw new Error('Le découpoir est hors de la matière.');
  const worldAngle=Math.atan2(frame.world[1],frame.world[0]);
  const sx=w/asset.width;
  return textMask({text:typo.text,font:typo.font,fontSize:Math.max(2,typo.size*asset.height*sx),
    transform:{x:(local.x/asset.width+.5)*w,y:(local.y/asset.height+.5)*h,rotation:typo.angle-worldAngle,scale:1},
    width:w,height:h,perGrapheme});
}
function applyTypo(kind){
  if(pending||gesture||!typo)return;
  const frame=typoFrame(),actor=frame?.clip;
  if(!frame||!actor?.assetId){message('Sélectionnez une matière photographique.');return;}
  const before=snapshot();
  try{
    if(kind==='hole'){
      eraseActor(actor,typoMaskFor(actor,frame).mask);
      message('Lettres évidées · la photographie reste intacte.');
    }else if(kind==='split'){
      const {pieces}=typoMaskFor(actor,frame,{perGrapheme:true});
      const visible=effectiveMask(actor);
      const solid=pieces.filter(piece=>!maskEmpty(visible?composeMasks(visible,piece.mask):piece.mask));
      if(!solid.length)throw new Error('Aucune lettre visible dans ce découpoir.');
      const made=solid.map(piece=>{
        const child=cutActor(actor,{id:crypto.randomUUID(),name:actor.name+' · '+piece.text,mask:piece.mask,mode:'duplicate'});
        child.transform=defaultTransform();
        actor.children.push(child);
        return child;
      });
      effects.set(made.at(-1).id,{mode:0,intensity:.65});
      focusId=actor.id;selected=made.at(-1).id;
      message('Lettres séparées · '+made.length+' acteurs indépendants.');
    }else{
      const visible=effectiveMask(actor),mask=typoMaskFor(actor,frame).mask;
      if(maskEmpty(visible?composeMasks(visible,mask):mask))throw new Error('Aucune matière dans ce contour.');
      const child=cutActor(actor,{id:crypto.randomUUID(),name:actor.name+' · texte',mask});
      child.transform=defaultTransform();
      actor.children.push(child);effects.set(child.id,{mode:0,intensity:.65});
      focusId=actor.id;selected=child.id;
      message('Mot prélevé · masque typographique, même photographie.');
    }
    if(kind!=='hole'){typo=null;tool='record';workshop='compose';}
    edited(before);refresh();render();
    if(kind==='cut')void stashMatter();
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
  const {w,h}=maskSize(asset.width,asset.height);
  const mask=frame.clip.erase??createMask(w,h,0);
  frame.clip.erase=mask;
  const g={kind:'erase',id,frame,asset,mask,before};
  maskDab(g,point);return g;
}
function groupSiblings(){
  if(gesture)return;
  const clips=levelRoots();
  if(clips.length<2){message('Il faut au moins deux pièces au même niveau.');return;}
  const before=snapshot();
  const {clip:group,map}=groupClips(clips,{name:'Collage'});
  clips.splice(0,clips.length,group);closePanels();
  for(const [old,next] of map){
    if(effects.has(old))effects.set(next,{...effects.get(old)});
    if(shapes.has(old))shapes.set(next,structuredClone(shapes.get(old)));
  }
  selected=group.id;edited(before);refresh();render();message('Groupe créé · les boucles internes continuent.');
}
function ungroupSelected(){
  if(gesture)return;
  const item=selection();
  if(!item||item.clip.assetId||!item.clip.children.length){message('Sélectionnez un groupe sans photographie propre.');return;}
  const before=snapshot(),group=item.clip,i=item.clips.indexOf(group);
  const children=ungroupActor(group,{newId:()=>crypto.randomUUID()});
  item.clips.splice(i,1,...children);
  effects.delete(group.id);shapes.delete(group.id);
  selected=children[0]?.id??null;edited(before);refresh();render();
  message('Groupe défait · transformations et boucles conservées.');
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
  if(!clock.playing){clock.play(performance.now());$('play').textContent='Pause';$('play').ariaLabel='Mettre en pause';}
  workshop='compose';tool='record';edited(g.before);message('Boucle créée. Sélectionnez une autre pièce ou enregistrez à nouveau.');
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
  const before=snapshot(),map=new Map(),clone=cloneClip(item.clip,undefined,map);
  for(const [old,next] of map){
    if(effects.has(old))effects.set(next,{...effects.get(old)});
    if(shapes.has(old))shapes.set(next,structuredClone(shapes.get(old)));
  }
  clone.name+=' · copie';offsetRoots([clone],18);
  item.clips.push(clone);selected=clone.id;edited(before);refresh();render();
}
function flipSelected(axis){
  if(gesture)return;
  const item=selection();if(!item)return;
  const clip=item.clip,channel=axis==='h'?'scaleX':'scaleY';
  const before=snapshot();
  clip.transform[channel]*=-1;
  for(const track of clip.tracks)if(track.channel===channel)for(const key of track.keys)key.value*=-1;
  edited(before);refresh();render();message('Symétrie appliquée au clip.');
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
      .map(([id,effect])=>[id,{mode:effect.mode,intensity:effect.intensity,heal:effect.heal??'off'}]),
    shapes:[...shapes].filter(([id,shape])=>ids.has(id)&&shape.keys)
      .map(([id,shape])=>[id,{cycles:shape.cycles,offset:shape.offset,
        keys:shape.keys.map(key=>({phase:key.phase,field:Array.from(key.field)}))}]),
    binder:{mode:binder.mode,intensity:binder.intensity},
    cadence,
    selected:ids.has(selected)?selected:null,
    audio:audioState?{mediaId:audioState.mediaId??'',name:audioState.name,
      volume:audioState.volume,reactivity:audioState.reactivity}:null,
    look,
    dream:{frames:structuredClone(dream.frames)},
  });
}
function resetSession(){
  gesture=null;proposal=null;pending=true;focusId=null;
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
  dream={frames:structuredClone(document.dream?.frames??[]),selectedId:null,voyage:false,tool:'draw'};invalidateDream();
  editorPhase='compose';workshop='compose';tool='record';focusId=null;
  if(selected){const frames=evaluateScene(project.roots,0);focusId=frames.find(f=>f.id===selected)?.parentId??null;}
  renderer.resetView();
  const now=performance.now();clock.setDuration(project.durationMs,now);clock.seek(0,now);clock.pause(now);
  $('play').textContent='Lire';$('play').ariaLabel='Lire';
  pending=false;refresh();render();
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
    audioState={name,mediaId:entry.mediaId??null,blob,volume:entry.volume,reactivity:entry.reactivity};
  }catch(error){message('Son indisponible : '+error.message);}
  refreshSound();
}
function refreshSound(){
  $('audio-volume').value=Math.round((audioState?.volume??.8)*100);
  $('audio-reactivity').value=Math.round((audioState?.reactivity??0)*100);
  $('clear-audio').hidden=!audioState;
  $('audio-status').textContent=audioState
    ?'Son : '+audioState.name+(audioState.mediaId?'':' · non enregistré localement')
    :'Le son réactif reste dans la scène. La bande-son du film se règle dans Monter.';
  $('sound-open').setAttribute('aria-pressed',String(!!audioState));
}
async function saveProject(){
  if(pending||gesture||!project.roots.length)return;
  const requested=($('project-name').value||'').trim();
  const name=requested||('Scène '+new Date().toLocaleTimeString('fr-FR'));
  try{
    pending=true;message('Enregistrement local…');
    if(audioState&&!audioState.mediaId&&audioState.blob)audioState.mediaId=await mediaStore.put(audioState.blob);
    const document=currentDocument();
    if(document.audio&&audioState?.mediaId)document.audio={...document.audio,mediaId:audioState.mediaId};
    const stored=await encodeMedia(document,assets,blob=>mediaStore.put(blob));
    const id=currentId??crypto.randomUUID();
    await projectStore.save({id,name,document:stored,kind:'scene',thumbnail:matterThumbnail(project.roots,id=>assets.get(id),viewPhase())});
    currentId=id;$('project-name').value=name;
    message('Scène enregistrée. Retrouvez-la dans Monter.');
  }catch(error){message('Enregistrement impossible : '+error.message);}
  finally{pending=false;refresh();await refreshLibrary();}
}
async function stashMatter(){
  const item=selection();if(!item||pending||gesture)return;
  closePanels();
  pending=true;refresh();message('Rangement de la matière…');
  try{
  const id=selected,name=item.clip.name,doc=currentDocument();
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
    message('Fragment ou collage sélectionné rangé dans la réserve.');
    await refreshLibrary();
  }catch(error){message('Rangement impossible : '+error.message);}
  finally{pending=false;refresh();}
}
async function refreshLibrary(){
  const list=$('library');
  list.replaceChildren();
  try{
    const mode=libraryMode,items=(await projectStore.list()).filter(item=>mode==='scene'?item.kind!=='matter':item.kind==='matter');
    if(mode!==libraryMode)return;
    $('library-title').textContent=mode==='scene'?'Mes scènes':'Mes matières';
    $('library-heading').textContent=mode==='scene'?'Scènes enregistrées':'Fragments et collages rangés';
    $('reserve').hidden=mode==='scene';
    $('reserve-title').hidden=mode==='scene'||!reserve.some(id=>!['photo','negative'].includes(assets.get(id)?.matter?.kind));
    $('library-status').textContent=items.length?'':mode==='scene'?'Enregistrez une scène dans Animer.':'Découpez une pièce pour la retrouver ici.';
    for(const item of items){
      const row=document.createElement('div');row.className='library-item';
      const open=document.createElement('button');open.type='button';open.className='library-open';
      if(item.thumbnail){const img=document.createElement('img');img.src=item.thumbnail;img.alt='';open.append(img);}
      const title=document.createElement('span');title.textContent=item.name;open.append(title);
      const meta=document.createElement('small');
      meta.textContent=(item.clipCount?item.clipCount+' clip'+(item.clipCount>1?'s':''):'vide')
        +(item.hasAudio?' · son':'')+(item.id===currentId?' · ouverte':'');
      open.append(meta);
      open.onclick=()=>{if(mode==='scene'){if(project.roots.length&&!confirm('Ouvrir cette scène ? Enregistrez d’abord la scène actuelle si nécessaire.'))return;closePanels();openDocument(item.id).catch(error=>message(error.message));}else insertDocument(item.id).catch(error=>message(error.message));};
      const insert=document.createElement('button');insert.type='button';insert.className='library-act';
      insert.textContent='Ouvrir seul';insert.title='Ouvrir dans une composition séparée';
      insert.setAttribute('aria-label','Ouvrir '+item.name);
      insert.onclick=()=>{if(project.roots.length&&!confirm('Ouvrir cette matière seule ? Enregistrez d’abord votre composition si nécessaire.'))return;closePanels();openDocument(item.id).catch(error=>message(error.message));};
      const remove=document.createElement('button');remove.type='button';remove.className='library-act';
      remove.textContent='✕';remove.setAttribute('aria-label','Supprimer '+item.name);
      let armed=false;
      remove.onclick=async()=>{
        if(film?.references(item.id)){message('Retirez cette scène du montage avant de la supprimer.');return;}
        if(!armed){armed=true;remove.textContent='?';setTimeout(()=>{armed=false;remove.textContent='✕';},2500);return;}
        try{await projectStore.remove(item.id);if(item.id===currentId)currentId=null;message('Scène supprimée.');}
        catch(error){message(error.message);}
        await refreshLibrary();
      };
      row.append(open);if(mode!=='scene')row.append(insert);row.append(remove);list.append(row);
    }
  }catch(error){$('library-status').textContent=error.message;}
}
async function openDocument(id){
  if(pending||gesture)return;
  const record=await projectStore.get(id);
  if(!record)throw new Error('Scène introuvable.');
  pending=true;message('Ouverture…');
  resetSession();
  try{
    await decodeMedia(record.document,mediaId=>mediaStore.get(mediaId),assets);
    await applyAudio(record.document.audio);
    applyDocument(record.document);
    currentId=record.kind==='matter'?null:id;$('project-name').value=record.name;
    message('Scène « '+record.name+' » ouverte.');
  }catch(error){pending=false;refresh();throw error;}
}
async function insertDocument(id){
  if(pending||gesture)return;
  const record=await projectStore.get(id);
  if(!record)throw new Error('Scène introuvable.');
  if(!record.document.project.roots.length){message('Cette composition est vide.');return;}
  const before=snapshot();pending=true;message('Insertion…');
  try{
    for(const asset of record.document.assets){
      if(assets.get(asset.id))continue;
      const blob=await mediaStore.get(asset.mediaId);
      if(!blob)continue;
      const donor=asset.donorId?await mediaStore.get(asset.donorId):null;
      assets.restore(asset,await blobToCanvas(blob),donor?await blobToCanvas(donor):null);
    }
    const {clip,map}=groupClips(record.document.project.roots,{name:record.name,keepExternal:false});
    for(const [old,effect] of record.document.effects){const next=map.get(old);if(next)effects.set(next,{...effect});}
    for(const [old,shape] of record.document.shapes){
      const next=map.get(old);
      if(next)shapes.set(next,{cycles:shape.cycles,offset:shape.offset,
        keys:shape.keys.map(key=>({phase:key.phase,field:Float32Array.from(key.field)}))});
    }
    for(const assetId of record.document.reserve)if(!reserve.includes(assetId))reserve.push(assetId);
    const {bounds}=matterPreview(record.document.project.roots,id=>assets.get(id));
    const center=centerForLevel();clip.transform.x=center.x-(bounds?(bounds.left+bounds.right)/2:SCENE.width/2);clip.transform.y=center.y-(bounds?(bounds.top+bounds.bottom)/2:SCENE.height/2);
    levelRoots().push(clip);selected=clip.id;closePanels();
    if(workshop==='cut'){workshop='compose';tool='record';}editorPhase='compose';clock.pause(performance.now());syncPlay();
    edited(before);message('« '+record.name+' » insérée comme un clip réutilisable.');
  }finally{pending=false;refresh();render();}
}
function openSheet(kind){
  closePanels();
  $('sheet-title').textContent=kind==='export'?'Exporter':'Son';
  $('sheet-export').hidden=kind!=='export';
  $('sheet-sound').hidden=kind!=='sound';
  if(kind==='export'){
    $('export-note').textContent='Pour créer un film vidéo, enregistrez la scène puis ouvrez Monter.';
  }else refreshSound();
  if(!$('sheet').open)$('sheet').showModal();
}
async function exportImage(){
  try{message('Préparation de l’image…');const blob=await renderer.capture({width:1080});download(blob,`daliloop-${timestamp()}.png`);message('Image exportée · 1080 × 1920.');}
  catch(error){message('Export image impossible : '+error.message);}
}
async function exportVideo(){
  if(exporting)return;
  if(!recordingSupport()){message('Enregistrement vidéo indisponible dans ce navigateur.');return;}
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
    download(blob,`daliloop-${timestamp()}.${extension}`);
    message('Vidéo exportée · '+(blob.size/1048576).toFixed(1)+' Mo');
  }catch(error){
    message(error.name==='AbortError'?'Export annulé.':'Export vidéo impossible : '+error.message);
  }finally{
    renderer.endRecording();exporting=false;$('export-video').disabled=false;$('export-progress').hidden=true;
    setWorkshop('compose');
    if(!wasPlaying)clock.pause(performance.now());
    syncPlay();refresh();
  }
}
async function exportProjectFile(){
  try{
    const document=currentDocument();
    const json=await exportDocumentFile(document,assets,audioState?{blob:audioState.blob}:null);
    downloadText(json,`daliloop-${timestamp()}.daliloop`);
    message('Projet exporté · '+Math.round(json.length/1024)+' Ko');
  }catch(error){message('Export impossible : '+error.message);}
}
async function importProjectFile(file){
  try{
    const document=deserializeDocument(await file.text());
    pending=true;message('Import du projet…');
    resetSession();
    await restoreDocument(document,assets);
    await applyAudio(document.audio);
    applyDocument(document);
    currentId=null;$('project-name').value=file.name.replace(/\.(daliloop|json)$/i,'');
    message('Projet importé · '+document.project.roots.length+' acte(s).');
  }catch(error){pending=false;refresh();message('Projet refusé : '+error.message);}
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
async function start(){
  const host=$('stage');await renderer.mount(host);
  film=new FilmStudio({renderer,editorAssets:assets,message,onState:syncDrawers,onPlaybackStart:()=>{timelineOpen=false;syncDrawers();}});
  maskCanvas=document.createElement('canvas');maskCanvas.className='cut-mask-overlay';maskCanvas.setAttribute('aria-hidden','true');host.append(maskCanvas);maskPreview=document.createElement('canvas');
  new ResizeObserver(()=>{renderer.resize(host.clientWidth,host.clientHeight);render();}).observe(host);
  const canvas=renderer.canvas;
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(editorPhase!=='mount'&&workshop==='compose'&&!gesture){const frame=pickMatter(renderer.scenePoint(e));if(frame){selected=frame.id;openMatter();render();}}});
  canvas.addEventListener('wheel',e=>{if(editorPhase==='mount'||workshop==='cut'||gesture||preview)return;e.preventDefault();const p=renderer.scenePoint(e),v=renderer.view,scale=Math.max(.08,Math.min(8,v.scale*Math.exp(-e.deltaY*.001)));renderer.setView({scale,x:v.x+p.x*(v.scale-scale),y:v.y+p.y*(v.scale-scale)});render();},{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(editorPhase==='mount'){if(!film?.busy&&e.button===0){timelineOpen=false;closePanels();}return;}
    if(e.button!==0||pending||preview||exporting)return;
    const point=renderer.scenePoint(e);
    if(gesture){
      stopHold();
      if(gesture.kind==='nav'){
        if(gesture.points.size<2){gesture.points.set(e.pointerId,{x:e.clientX,y:e.clientY});navRebase(gesture);canvas.setPointerCapture(e.pointerId);}return;
      }
      if(gesture.pointers&&gesture.pointers.size<2&&!gesture.pointers.has(e.pointerId)){
        gesture.pointers.set(e.pointerId,point);gesture.moved=true;rebase(gesture);canvas.setPointerCapture(e.pointerId);
      }return;
    }
    if(workshop==='cut'&&!withinScene(point))return;
    if(navigating){gesture={kind:'nav',points:new Map([[e.pointerId,{x:e.clientX,y:e.clientY}]])};navRebase(gesture);canvas.setPointerCapture(e.pointerId);return;}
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
      if(!frame||!frame.clip.assetId){message('Le flux agit sur une matière photographique.');return;}
      const before=snapshot();selected=frame.id;
      gesture=beginFlow(frame,point,e.pointerId,before);
      canvas.setPointerCapture(e.pointerId);refresh();render();return;
    }
    if(workshop!=='cut'&&tool==='erase'){
      const frame=selectedFrame()?.clip.assetId?selectedFrame():picked;
      if(!frame)return;
      if(!frame.clip.assetId){message('La gomme agit sur une matière photographique.');return;}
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
      const before=snapshot(),correcting=!!proposal;
      gesture={kind:'lasso',id:e.pointerId,frame:target,points:[point],local:[local],correcting,before,add:correction==='add'};
      if(correcting)correctProposal(proposal,source(),[local],gesture.add);
    }else{
      if(editorPhase==='animate'&&workshop==='compose'){
        selected=picked?.id??null;refresh();render();return;
      }
      const frame=workshop==='compose'?picked:selectedFrame();
      if(!frame){selected=null;refresh();render();return;}
      if(workshop==='animate'&&picked?.id!==frame.id){message('Touchez la pièce sélectionnée pour enregistrer son mouvement.');return;}
      const before=snapshot();selected=frame.id;
      const clip=frame.clip,oldTracks=clip.tracks,oldTransform=clip.transform,oldShape=shapes.get(clip.id),field=currentField(clip.id);
      clip.transform={...frame.transform};clip.tracks=[];shapes.set(clip.id,{live:true,field});
      const fx=effect();
      gesture={kind:workshop==='compose'?'compose':'record',before,clip,oldTracks,oldTransform,oldShape,pointers:new Map([[e.pointerId,point]]),
        strength:(workshop==='compose'?model&&!oldTracks.length:fx.mode===1||fx.mode===2)? .45+fx.intensity*.55:0,elastic:[1,2].includes(fx.mode)||(workshop==='compose'&&model),start:performance.now(),
        samples:[{time:0,transform:{...clip.transform},field}],screenStart:{x:e.clientX,y:e.clientY},moved:false};
      if(workshop==='compose'){const g=gesture;holdTimer=setTimeout(()=>{if(gesture!==g||g.moved)return;restoreRecord(g);gesture=null;openMatter();render();},480);}
      rebase(gesture);if(workshop==='animate'){document.body.classList.add('recording');message('Enregistrement…');}
    }
    canvas.setPointerCapture(e.pointerId);refresh();render();
  });
  canvas.addEventListener('pointermove',e=>{
    const g=gesture;if(!g)return;const point=renderer.scenePoint(e);
    if(g.kind==='nav'){if(g.points.has(e.pointerId)){g.points.set(e.pointerId,{x:e.clientX,y:e.clientY});navUpdate(g);render();}return;}
    if(g.screenStart&&Math.hypot(e.clientX-g.screenStart.x,e.clientY-g.screenStart.y)>7){g.moved=true;stopHold();}
    if(g.kind==='lasso'&&g.id===e.pointerId){
      if(g.points.length<2000&&Math.hypot(point.x-g.points.at(-1).x,point.y-g.points.at(-1).y)>1){
        const local=(g.frames?g.frame:renderer.frames.find(f=>f.id===g.frame.id))?.unmap(point);if(local){if(g.correcting)correctProposal(proposal,source(),[g.local.at(-1),local],g.add);g.points.push(point);g.local.push(local);}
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
      g.pointers.set(e.pointerId,point);updateRecord(g);
    }
  });
  canvas.addEventListener('pointerup',e=>{
    stopHold();const g=gesture;if(!g)return;
    if(g.kind==='nav'){g.points.delete(e.pointerId);if(g.points.size)navRebase(g);else gesture=null;return;}
    if(g.kind==='compose'&&!g.moved&&g.pointers.size===1){
      restoreRecord(g);gesture=null;selected=g.clip.id;
      const now=performance.now();
      if(lastTap?.id===selected&&now-lastTap.time<330&&g.clip.children.length){lastTap=null;enterMatter();}
      else{lastTap={id:selected,time:now};refresh();render();}
      return;
    }
    if(g.kind==='erase'&&g.id===e.pointerId){
      maskDab(g,renderer.scenePoint(e));flushMask(g.mask);edited(g.before);gesture=null;
      refresh();render();message('Gomme appliquée · la photographie reste intacte.');return;
    }
    if(g.kind==='dream-frame'&&g.id===e.pointerId){
      const before=snapshot(),frame=frameFromRect(g.start,g.current);
      gesture=null;
      if(frame){dream.frames.push(frame);dream.selectedId=frame.id;invalidateDream();edited(before);
        message('Cadre C'+dream.frames.length+' posé · style '+(STYLES[frame.styleId]?.label??frame.styleId)+'.');}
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
      refresh();render();message('Flux insufflé · la matière respire dans la boucle.');return;
    }
    if(g.kind==='lasso'&&g.id===e.pointerId){
      const p=renderer.scenePoint(e),local=(g.frames?g.frame:renderer.frames.find(f=>f.id===g.frame.id))?.unmap(p);
      if(local){if(g.correcting)correctProposal(proposal,source(),[g.local.at(-1),local],g.add);g.points.push(p);g.local.push(local);}gesture=null;
      try{
        if(g.correcting){edited(g.before);refresh();render();}
        else if(workshop==='cut')propose(g);
        else if(g.group)cutGroupActor(g);
        else liveCutActor(g);
      }catch(err){message(err.message);refresh();render();}
      finally{endLiveLasso(g);refresh();render();}
    }else if(g.pointers?.has(e.pointerId)){
      g.pointers.set(e.pointerId,renderer.scenePoint(e));updateRecord(g,true);
      g.pointers.delete(e.pointerId);
      if(g.pointers.size){rebase(g);return;}
      gesture=null;document.body.classList.remove('recording');if(g.kind==='compose')finishCompose(g);else finishRecord(g);refresh();render();
    }
  });
  const cancel=e=>{
    stopHold();const g=gesture;if(!g)return;
    if(g.kind==='nav'){gesture=null;refresh();render();return;}
    if((g.kind==='erase'||g.kind==='flow')&&g.id===e.pointerId){restore(g.before);gesture=null;}
    else if(g.kind==='lasso'&&g.id===e.pointerId){if(g.correcting)proposal=g.before.proposal;gesture=null;endLiveLasso(g);}
    else if(['dream-frame','dream-move','typo'].includes(g.kind)&&g.id===e.pointerId){if(g.before)restore(g.before);gesture=null;invalidateDream();}
    else if(g.pointers?.has(e.pointerId)){
      restoreRecord(g);gesture=null;document.body.classList.remove('recording');
    }else return;
    message('Geste annulé.');refresh();render();
  };
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
  // Run after the existing gesture handlers, including their early returns.
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(name,()=>{syncGestureChrome();if(name!=='pointermove')wakeChrome();});
  document.addEventListener('pointerdown',wakeChrome,{capture:true,passive:true});
  document.addEventListener('focusin',wakeChrome);

  $('project-menu').insertBefore($('project-name'),$('save-shortcut'));
  const chooseTool=next=>{toolsOpen=!['record','navigate'].includes(next);closePanels();setWorkshop('animate');setTool(next);};
  $('phase-toggle').onclick=()=>{if(gesture||pending)return;const open=!phaseOpen;closePanels();phaseOpen=open;syncDrawers();};
  $('tools-toggle').onclick=()=>{if(gesture)return;toolsOpen=!toolsOpen;closePanels();syncDrawers();};
  $('timeline-toggle').onclick=()=>{if(gesture)return;timelineOpen=!timelineOpen;closePanels();syncDrawers();};
  $('fullscreen-toggle').onclick=()=>{if(gesture||exporting||film?.busy)return;freeView=!freeView;closePanels();syncDrawers();render();};
  const openLibrary=mode=>{const different=libraryMode!==mode;libraryMode=mode;if(different)$('reserve-tray').hidden=true;refreshLibrary();togglePanel('reserve-tray','reserve-toggle');};
  $('reserve-toggle').onclick=()=>openLibrary('matter');
  $('scene-library').onclick=()=>openLibrary('scene');
  $('save-scene').onclick=()=>saveProject();
  $('start-import').onclick=()=>editorPhase==='cut'?$('import').click():openLibrary('matter');
  $('add-photo').onclick=()=>$('import').click();
  $('phase-cut').onclick=()=>switchPhase('cut');$('phase-compose').onclick=()=>switchPhase('compose');$('phase-animate').onclick=()=>switchPhase('animate');$('phase-mount').onclick=()=>switchPhase('mount');
  $('pieces-toggle').onclick=()=>togglePanel('pieces-panel','pieces-toggle');$('pieces-close').onclick=closePanels;
  $('reserve-close').onclick=closePanels;
  $('matter-toggle').onclick=()=>togglePanel('matter-menu','matter-toggle');
  $('matter-close').onclick=closePanels;
  $('project-toggle').onclick=()=>togglePanel('project-menu','project-toggle');
  $('project-close').onclick=closePanels;
  $('matter-enter').onclick=enterMatter;$('level-back').onclick=leaveMatter;
  $('matter-stash').onclick=stashMatter;
  $('matter-cut').onclick=()=>chooseTool('subclip');
  $('matter-animate').onclick=()=>chooseTool('record');
  $('matter-erase').onclick=()=>chooseTool('erase');$('matter-flow').onclick=()=>chooseTool('flow');$('matter-text').onclick=()=>chooseTool('typo');
  $('assisted-cut').onclick=()=>{const a=assets.get(selection()?.clip.assetId);if(a&&!pending&&!gesture){setWorkshop('cut');showSource(a);}};
  $('matter-copy').onclick=()=>{closePanels();duplicateSelected();};
  $('fit-view').onclick=()=>{renderer.resetView();closePanels();render();};
  $('navigate-toggle').onclick=()=>{if(gesture||pending)return;const next=!navigating;setWorkshop('compose');navigating=next;refresh();render();};
  $('done-tool').onclick=()=>setWorkshop('compose');
  $('cut-whole').onclick=()=>switchPhase('compose');
  $('frames-toggle').onclick=()=>{if(lensOn())setWorkshop('compose');else{switchPhase('animate');chooseTool('frames');}};
  $('preview-toggle').onclick=()=>{if(pending||gesture||exporting)return;closePanels();preview=!preview;freeView=false;document.body.classList.toggle('preview',preview);$('preview-toggle').setAttribute('aria-pressed',String(preview));$('preview-toggle').lastChild.textContent=preview?'Retour':'Voir';if(preview){setWorkshop('animate');if(dream.frames.length){setTool('frames');dream.voyage=true;}}else setWorkshop('compose');refresh();render();};
  $('save-shortcut').onclick=()=>{closePanels();saveProject();};
  $('project-new').onclick=()=>{if(pending||gesture)return;if(project.roots.length&&!confirm('Commencer une nouvelle composition ? Enregistrez votre création si nécessaire.'))return;const before=snapshot();project.roots.length=0;effects.clear();shapes.clear();selected=null;focusId=null;currentId=null;dream.frames=[];invalidateDream();audio.stop();audioState=null;refreshSound();$('project-name').value='';edited(before);switchPhase('compose');renderer.resetView();refresh();render();};
  $('import').onchange=e=>{const files=[...e.target.files];e.target.value='';importFiles(files);};
  host.addEventListener('dragover',e=>e.preventDefault());host.addEventListener('drop',e=>{e.preventDefault();if(editorPhase==='cut')importFiles([...e.dataTransfer.files]);});
  for(const b of document.querySelectorAll('[data-workshop]'))b.onclick=()=>setWorkshop(b.dataset.workshop);
  for(const b of document.querySelectorAll('[data-tool]'))b.onclick=()=>setTool(b.dataset.tool);
  for(const b of document.querySelectorAll('[data-correction]'))b.onclick=()=>{correction=b.dataset.correction;for(const c of document.querySelectorAll('[data-correction]'))c.setAttribute('aria-pressed',String(c===b));};
  $('validate-cut').onclick=validateCut;
  $('cancel-cut').onclick=()=>{if(gesture)return;const before=!pending&&proposal?snapshot():null;requestId++;sam?.dispose();sam=null;pending=false;proposal=null;edited(before);refresh();render();message('');};
  $('model').onclick=()=>{model=!model;$('model').setAttribute('aria-pressed',String(model));};
  $('magnet').onclick=()=>{magnet=!magnet;$('magnet').setAttribute('aria-pressed',String(magnet));};
  $('clear-flow').onclick=()=>{
    const item=selection();if(!item||gesture)return;
    if(!item.clip.flow){refresh();return;}
    const before=snapshot();delete item.clip.flow;edited(before);refresh();render();message('Flux retiré.');
  };
  $('group').onclick=$('group-collage').onclick=groupSiblings;$('ungroup').onclick=ungroupSelected;
  $('undo-top').onclick=()=>{if(!pending&&!gesture){restore(history.undo(snapshot()));message('Action annulée.');}};
  $('redo-top').onclick=()=>{if(!pending&&!gesture){restore(history.redo(snapshot()));message('Action rétablie.');}};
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
    edited(before);refresh();render();message('Ambiance · '+chosen.label);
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
  $('playhead').oninput=e=>{if(gesture||pending)return;const now=performance.now();clock.pause(now);clock.seek(Number(e.target.value)/1000,now);syncPlay();render();};
  $('play').onclick=()=>{
    if(gesture?.kind==='lasso')return;
    if(clock.playing){clock.pause(performance.now());$('play').textContent='Lire';$('play').ariaLabel='Lire';}
    else{clock.play(performance.now());$('play').textContent='Pause';$('play').ariaLabel='Mettre en pause';}
  };
  $('duration').onchange=e=>{
    const secs=Number(e.target.value);if(gesture||!Number.isFinite(secs)||secs<1||secs>60){e.target.value=project.durationMs/1000;return;}
    const before=snapshot();project.durationMs=secs*1000;clock.setDuration(project.durationMs,performance.now());edited(before);refresh();render();
  };
  $('flip-h').onclick=()=>flipSelected('h');
  $('flip-v').onclick=()=>flipSelected('v');
  $('save-project').onclick=saveProject;
  $('project-name').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();saveProject();}};
  $('project-file').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file&&(!project.roots.length||confirm('Ouvrir un autre projet ? Enregistrez d’abord la composition actuelle si nécessaire.')))importProjectFile(file);};
  $('sound-open').onclick=()=>openSheet('sound');
  $('export-open').onclick=()=>openSheet('export');
  $('sheet-close').onclick=()=>$('sheet').close();
  $('export-image').onclick=exportImage;
  $('export-video').onclick=exportVideo;
  $('export-file').onclick=exportProjectFile;
  $('audio-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      pending=true;message('Lecture du son…');
      const mediaId=await mediaStore.put(file);
      const info=await audio.loadFile(file);
      audioState={name:info.name,mediaId,blob:file,volume:.8,reactivity:0};
      audio.setVolume(.8);refreshSound();
      message('Piste « '+info.name+' » · '+(info.durationMs/1000).toFixed(1)+' s');
    }catch(error){message('Son impossible : '+error.message);}
    finally{pending=false;refresh();}
  };
  $('record-mic').onclick=async()=>{
    try{
      await audio.startMic();
      audioState={name:'Micro',mediaId:null,blob:null,volume:.8,reactivity:0};
      audio.setVolume(.8);refreshSound();
      message('Micro actif. La prise micro n’est pas conservée dans la bibliothèque.');
    }catch(error){message('Micro indisponible : '+error.message);}
  };
  $('clear-audio').onclick=()=>{audio.stop();audioState=null;refreshSound();message('Son retiré.');};
  $('audio-volume').oninput=e=>{if(!audioState)return;audioState.volume=Number(e.target.value)/100;audio.setVolume(audioState.volume);};
  $('audio-reactivity').oninput=e=>{if(!audioState)return;audioState.reactivity=Number(e.target.value)/100;render();};
  refreshSound();refreshLibrary();
  switchPhase('cut');refresh();render();
  const tick=now=>{
    if(editorPhase==='mount'){film.tick(now);requestAnimationFrame(tick);return;}
    if(workshop!=='cut'&&(dream.voyage||(clock.playing&&(workshop==='animate'||walk().some(({clip})=>clip.tracks.length||shapes.get(clip.id)?.keys?.length))&&viewPhase(now)!==lastRenderedPhase)))render(now);const phase=clock.phase(now);if(editorPhase==='animate'){$('playhead').value=Math.floor(phase*1000);$('timecode').textContent=(phase*project.durationMs/1000).toFixed(1)+' s';$('timeline').style.setProperty('--playhead',phase*100+'%');}
    requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
}
start().catch(e=>{message('Rendu indisponible : '+e.message);$('empty').querySelector('span').textContent='WebGL est nécessaire pour modeler la photo.';});
