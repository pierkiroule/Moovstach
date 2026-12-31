import {addShot,filmDuration,filmTime,MAX_FILM_MS,moveShot,setShotDuration,shotAt,validateFilm,shotPresentation,updateShotPresentation,filmTransitionAt,morphSettings,transitionHalf,loopPhaseAt} from '../core/film.js';
import {cameraAt,planDream,styleMixAt} from '../core/director.js';
import {ImageAssets} from '../renderer/assets.js';
import {blobToCanvas} from '../storage/codec.js';
import {mediaStore,projectStore} from '../storage/database.js';
import {AudioEngine} from '../audio/engine.js';
import {stopMotionPhase} from '../mosh/cadence.js';
import {gradeOf} from '../mosh/presets.js';
import {download,recordingSupport,recordLoop,timestamp} from '../export/output.js';

import {appendScenes,initialScene,availableFormat,pickerScenes,filmCamera} from './film-workflow.js';
import {EditHistory} from './history.js';
import {setControlIcon} from './ui-icons.js';

const $=id=>document.getElementById(id);
const KEY='daliloop:film:v1';
const empty={roots:[],durationMs:4000};
const noEffects=new Map(),noShapes=new Map();
function sceneGrade(entry,phase){
  if(!entry.plan)return entry.grade;
  const mix=styleMixAt(entry.plan,entry.frames,phase);
  if(!mix)return entry.grade;
  const step=Math.round(mix.t*16),key=mix.from.grade+'|'+mix.to.grade+'|'+step;
  if(entry.gradeCache?.key===key)return entry.gradeCache.value;
  const a=gradeOf(mix.from.grade),b=gradeOf(mix.to.grade),t=step/16;
  const blend=(x,y)=>x+(y-x)*t;
  const value=Object.fromEntries(Object.keys(a).map(k=>[k,Array.isArray(a[k])?a[k].map((x,i)=>blend(x,b[k][i])):blend(a[k],b[k])]));
  entry.gradeCache={key,value};return value;
}
const visit=(roots,fn)=>{for(const root of roots){fn(root);visit(root.children,fn);}};
export class FilmStudio {
  constructor({renderer,editorAssets,message,onState,onPlaybackStart,onLearning,onOpenLibrary,onCloseLibrary}){
    Object.assign(this,{renderer,editorAssets,message,onState,onPlaybackStart,onLearning,onOpenLibrary,onCloseLibrary,shots:[],scenes:[],cache:new Map(),audio:new AudioEngine(),sound:null,selected:null,time:0,playing:false,busy:false,active:false,shown:null,abort:null,formatOverride:null,hasSavedFilm:false,preferredScene:null,resumePreview:false,scrubbed:false,sceneOnly:false,pickerIds:[]});
    try{
      const data=JSON.parse(localStorage.getItem(KEY)||'null');
      if(data){this.shots=validateFilm(data.shots);this.sound=data.sound??null;this.hasSavedFilm=true;}
    }catch{this.message('The local film cannot be read.');}
    this.selected=this.shots[0]?.id??null;this.history=new EditHistory(24);this.presentationEdit=null;
    $('film-add').onclick=()=>this.openPicker();
    $('film-use-current').onclick=()=>this.addMany([this.preferredScene]);
    $('film-shot-close').onclick=()=>$('film-shot-sheet').close();
    $('film-shot-done').onclick=()=>$('film-shot-sheet').close();
    $('film-shot-sheet').addEventListener('close',()=>{if(this.active&&!this.busy){const row=[...$('film-list').children].find(r=>r.dataset.id===this.selected);row?.focus({preventScroll:true});}});
    $('film-picker-add').onclick=()=>{const ids=[...this.pickerIds];this.onCloseLibrary?.();void this.addMany(ids);};
    $('film-clear').onclick=()=>{if(this.busy||!this.shots.length)return;if(confirm('Remove all scenes from this film? Your saved scenes stay in Library. You can undo this.'))void this.edit(()=>{this.selected=null;return [];});};
    $('film-play').onclick=()=>this.play({fromStart:!this.resumePreview});
    $('film-scrub').oninput=e=>{this.pause();this.seek(Number(e.target.value));this.resumePreview=this.time<filmDuration(this.shots);this.scrubbed=this.resumePreview;this.syncPlayButton();};
    $('film-shorter').onclick=()=>this.adjustDuration(-1000);
    $('film-longer').onclick=()=>this.adjustDuration(1000);
    $('film-duration').onchange=e=>this.changeDuration(Number(e.target.value));
    $('film-title').oninput=e=>this.presentation({title:e.target.value});
    $('film-title-position').onchange=e=>this.presentation({titlePosition:e.target.value});
    $('film-transition').onchange=e=>{this.presentation({transition:e.target.value});if(e.target.value==='morph')this.onLearning?.('morph-chosen');};
    $('film-morph-duration').onchange=e=>this.presentation({morphDurationMs:Number(e.target.value)*1000});
    $('film-morph-fluidity').oninput=e=>this.presentation({morphFluidity:Number(e.target.value)/100});
    $('film-morph-preview').onclick=()=>this.previewMorph();

    $('film-up').onclick=()=>this.edit(()=>moveShot(this.shots,this.selected,-1));
    $('film-down').onclick=()=>this.edit(()=>moveShot(this.shots,this.selected,1));
    $('film-duplicate').onclick=()=>{const shot=this.shots.find(s=>s.id===this.selected);if(!shot)return;this.edit(()=>{const next=addShot(this.shots,{...shot,id:crypto.randomUUID()});const duplicate=next.pop();next.splice(next.findIndex(s=>s.id===shot.id)+1,0,duplicate);this.selected=duplicate.id;return next;});};
    $('film-remove').onclick=()=>{if(this.busy)return;$('film-shot-sheet').close();void this.edit(()=>{const index=this.shots.findIndex(s=>s.id===this.selected),next=this.shots.filter(s=>s.id!==this.selected);this.selected=next[Math.min(index,next.length-1)]?.id??null;return next;});};
    $('film-audio-file').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)this.setSound(file);};
    $('film-audio-remove').onclick=()=>{this.pause();const old=this.sound;this.sound=null;this.audio.stop();this.persist();this.ui();if(old)mediaStore.remove(old.mediaId).catch(()=>{});};
    $('film-volume').oninput=e=>{if(this.sound){this.sound.volume=Number(e.target.value)/100;this.audio.setVolume(this.sound.volume);this.persist();}};
    $('film-export').onclick=()=>{const format=this.videoFormat();if(format)void this.export(format);};
    $('film-cancel').onclick=()=>this.abort?.abort();
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.abort)this.abort.abort();});
  }
  references(id){return this.shots.some(s=>s.sceneId===id);}
  persist(){this.hasSavedFilm=true;try{localStorage.setItem(KEY,JSON.stringify({shots:this.shots,sound:this.sound}));$('film-save-state').textContent='Film saved';$('film-save-state').dataset.state='saved';}catch{$('film-save-state').textContent='Not saved';$('film-save-state').dataset.state='error';this.message('The film cannot be saved on this device.');}}
  async enter(preferredScene=null,referenceViewport=null,{seed:allowSeed=true}={}){
    this.active=true;this.lastPose=null;this.resumePreview=false;this.preferredScene=preferredScene;
    $('film-save-state').textContent=this.hasSavedFilm?'Film saved':'Film draft';$('film-save-state').dataset.state='saved';
    this.previousView=this.renderer.view;this.referenceViewport=referenceViewport??{width:this.renderer.canvas.clientWidth,height:this.renderer.canvas.clientHeight};this.renderer.resetView();this.shown=null;this.renderer.setAssets(new ImageAssets());
    this.busy=true;this.ui();this.draw();
    try{
      this.scenes=(await projectStore.list()).filter(s=>s.kind!=='matter'&&s.kind!=='reserve'&&s.clipCount>0);
      const seed=allowSeed?initialScene(this.shots,this.scenes,preferredScene,this.hasSavedFilm):null;
      if(seed){
        const {shots,added}=appendScenes(this.shots,this.scenes,[seed],()=>crypto.randomUUID());
        if(added.length){this.history.commit(this.snapshot());this.shots=shots;this.selected=added[0].id;this.time=0;this.persist();}
      }
      if(!this.shots.some(s=>s.id===this.selected))this.selected=this.shots[0]?.id??null;
      await this.prepare();
    }catch(error){this.message(error.message);}
    finally{this.busy=false;this.select(this.selected);}
  }
  leave(){
    this.pause();this.pickerIds=[];if($('film-shot-sheet').open)$('film-shot-sheet').close();this.active=false;this.renderer.clearMorph();this.renderer.setAssets(this.editorAssets);this.renderer.setView(this.previousView);
    for(const entry of this.cache.values())for(const id of [...entry.assets.ids()])entry.assets.remove(id);
    this.cache.clear();this.shown=null;
  }
  async prepare(){
    for(const [id,entry] of this.cache)if(!this.references(id)){
      if(this.shown===id){this.renderer.setAssets(new ImageAssets());this.shown=null;}
      for(const key of [...entry.assets.ids()])entry.assets.remove(key);this.cache.delete(id);
    }
    for(const id of new Set(this.shots.map(s=>s.sceneId))){
      if(this.cache.has(id))continue;
      const record=await projectStore.get(id);
      if(!record||['matter','reserve'].includes(record.kind))throw new Error('A scene is missing from this film. Remove or restore it.');
      const doc=record.document,assets=new ImageAssets(),used=new Set();
      assets.setStyle(doc.materialStyle);
      visit(doc.project.roots,c=>{if(c.assetId)used.add(c.assetId);});
      try{
        for(const a of doc.assets.filter(a=>used.has(a.id))){
          const source=await mediaStore.get(a.mediaId);
          if(!source)throw new Error('Missing photo in '+record.name);
          const canvas=await blobToCanvas(source),donor=a.donorId?await mediaStore.get(a.donorId):null;
          assets.restore(a,canvas,donor?await blobToCanvas(donor):a.rest?canvas:null);
        }
        for(const key of used){if(!assets.get(key))throw new Error('Missing photo in '+record.name);assets.styleCanvas(key);}
        const shapes=new Map(doc.shapes.map(([key,s])=>[key,{...s,keys:s.keys.map(k=>({...k,field:Float32Array.from(k.field)}))}]));
        const frames=doc.dream?.frames??[];
        this.cache.set(id,{doc,assets,shapes,effects:new Map(doc.effects),frames,plan:frames.length?planDream(frames):null,grade:gradeOf(doc.look??'neutre')});
      }catch(error){for(const key of [...assets.ids()])assets.remove(key);throw error;}
    }
  }
  snapshot(){return {shots:structuredClone(this.shots),selected:this.selected,time:this.time};}
  undo(){return this.restoreHistory('undo');}
  redo(){return this.restoreHistory('redo');}
  async restoreHistory(direction){
    if(this.busy||!this.active)return;
    const next=this.history[direction](this.snapshot());if(!next)return;
    this.presentationEdit=null;this.pause();this.renderer.clearMorph();
    if(next.shots.some(s=>!this.scenes.some(scene=>scene.id===s.sceneId))){this.history.clear();this.message('Undo unavailable: a referenced scene was deleted.');this.ui();return;}
    this.shots=next.shots;this.selected=next.selected;this.time=next.time;this.persist();this.busy=true;this.ui();
    try{await this.prepare();}catch(error){this.message(error.message);}
    finally{this.busy=false;this.seek(Math.min(next.time,filmDuration(this.shots)));this.ui();}
  }
  async edit(fn){
    if(this.busy)return;this.pause();this.renderer.clearMorph();
    const before=this.snapshot();this.presentationEdit=null;
    try{this.shots=fn();if(JSON.stringify(before.shots)!==JSON.stringify(this.shots))this.history.commit(before);this.persist();this.busy=true;this.ui();await this.prepare();}
    catch(error){this.message(error.message);}
    finally{this.busy=false;this.select(this.selected);this.ui();}
  }
  add(id){return this.addMany([id]);}
  addMany(ids){
    if(this.busy)return;
    const {shots,added}=appendScenes(this.shots,this.scenes,ids,()=>crypto.randomUUID());
    if(!added.length){this.message('The film is full or no scene was chosen.');return;}
    if(added.length<ids.length)this.message('Some scenes did not fit within the six-minute film limit.');
    return this.edit(()=>{this.selected=added[0].id;return shots;});
  }
  openPicker(){
    if(!this.active||this.busy||!this.scenes.length||filmDuration(this.shots)>MAX_FILM_MS-1000)return;
    this.pause();this.pickerIds=[];this.onOpenLibrary?.();
  }
  renderPicker(){
    const grid=$('film-picker-grid');grid.replaceChildren();
    for(const scene of pickerScenes(this.scenes,this.preferredScene)){
      const button=document.createElement('button');button.type='button';button.className='film-picker-card';button.dataset.sceneId=scene.id;
      const image=document.createElement('div');image.className='film-picker-thumb';
      if(scene.thumbnail){const img=document.createElement('img');img.src=scene.thumbnail;img.alt='';image.append(img);}
      else{const icon=document.createElement('span');icon.textContent='Scene';image.append(icon);}
      const mark=document.createElement('span');mark.className='film-picker-mark';mark.setAttribute('aria-hidden','true');image.append(mark);
      const name=document.createElement('strong');name.textContent=scene.name;
      const detail=document.createElement('small');detail.textContent=(scene.durationMs/1000).toLocaleString('en-GB',{maximumFractionDigits:1})+' s'+(scene.id===this.preferredScene?' · Current':'');
      button.append(image,name,detail);
      button.onclick=()=>{const i=this.pickerIds.indexOf(scene.id);if(i<0)this.pickerIds.push(scene.id);else this.pickerIds.splice(i,1);this.syncPicker();};
      grid.append(button);
    }
    $('film-picker-empty').hidden=!!this.scenes.length;
    this.syncPicker();
  }
  syncPicker(){
    const count=this.pickerIds.length;
    for(const button of $('film-picker-grid').children){
      const index=this.pickerIds.indexOf(button.dataset.sceneId);button.setAttribute('aria-pressed',String(index>=0));
      button.querySelector('.film-picker-mark').textContent=index>=0?String(index+1):'+';
    }
    $('film-picker-count').textContent=count+' selected';$('film-picker-add').textContent=count?'Add '+count+(count===1?' scene':' scenes'):'Add scenes';$('film-picker-add').disabled=!count;
  }
  adjustDuration(delta){
    const shot=this.shots.find(s=>s.id===this.selected);if(!shot||this.busy)return;
    const duration=Math.max(1000,Math.min(MAX_FILM_MS-filmDuration(this.shots)+shot.durationMs,shot.durationMs+delta));
    if(duration!==shot.durationMs)void this.edit(()=>setShotDuration(this.shots,shot.id,duration));
  }
  presentation(changes){
    if(this.busy||!this.selected)return;
    const morphChange=Object.hasOwn(changes,'transition')||Object.hasOwn(changes,'morphDurationMs')||Object.hasOwn(changes,'morphFluidity');
    const before=this.snapshot(),key=this.selected+':'+Object.keys(changes).join(','),now=performance.now();
    this.pause();this.shots=updateShotPresentation(this.shots,this.selected,changes);
    if(JSON.stringify(before.shots)!==JSON.stringify(this.shots)){
      if(this.presentationEdit?.key!==key||now-this.presentationEdit.time>750||!['title','morphFluidity'].some(k=>Object.hasOwn(changes,k)))this.history.commit(before);
      this.presentationEdit={key,time:now};
    }
    this.persist();this.lastPose=null;
    const index=this.shots.findIndex(s=>s.id===this.selected),shot=this.shots[index],next=this.shots[index+1];
    let start=0;for(let i=0;i<index;i++)start+=this.shots[i].durationMs;
    if(morphChange&&shotPresentation(shot).transition==='morph'&&next){
      // Show a real midpoint when the user adjusts the fluidity, rather than
      // leaving an apparently inert slider at the beginning of a scene.
      this.sceneOnly=false;this.time=start+shot.durationMs-.01;
    }else if(shotAt(this.shots,this.time)?.shot.id!==this.selected)this.time=start;
    this.syncMorphControls(shot,index);this.draw();this.progress();this.onState?.();
  }
  syncMorphControls(shot,index){
    const show=shotPresentation(shot).transition==='morph',next=shot?this.shots[index+1]:null,settings=morphSettings(shot);
    $('film-morph-controls').hidden=!show;
    $('film-morph-duration').value=String(settings.morphDurationMs/1000);
    $('film-morph-fluidity').value=String(Math.round(settings.morphFluidity*100));
    $('film-morph-fluidity-value').textContent=Math.round(settings.morphFluidity*100)+'%';
    $('film-morph-duration').disabled=this.busy||!next;
    $('film-morph-fluidity').disabled=this.busy||!next;
    $('film-morph-preview').disabled=this.busy||!next||!this.ready();
    const effective=next?2*transitionHalf(shot,next):0;
    $('film-morph-note').textContent=!next?'Add another scene to use Morph.':
      effective<settings.morphDurationMs?'Actual duration: '+(effective/1000).toLocaleString('en-GB')+' s (limited by scene lengths).':'Both scenes keep moving during the transition.';
  }
  previewMorph(){
    if(this.busy||!this.ready())return;
    const index=this.shots.findIndex(s=>s.id===this.selected),shot=this.shots[index],next=this.shots[index+1];
    if(!shot||!next||shotPresentation(shot).transition!=='morph')return;
    this.pause();if($('film-shot-sheet').open)$('film-shot-sheet').close();
    const boundary=this.shots.slice(0,index+1).reduce((sum,s)=>sum+s.durationMs,0);
    this.seek(boundary-transitionHalf(shot,next));void this.play();
  }
  changeDuration(seconds){
    if(!Number.isFinite(seconds)||seconds<1){this.ui();return;}
    this.edit(()=>setShotDuration(this.shots,this.selected,Math.round(seconds*1000)));
  }
  select(id){
    this.presentationEdit=null;this.selected=id;let time=0;
    for(const s of this.shots){if(s.id===id)break;time+=s.durationMs;}
    this.resumePreview=false;this.scrubbed=false;this.seek(id?time:0,{sceneOnly:true});this.ui();
  }
  seek(time,{sceneOnly=false}={}){this.sceneOnly=sceneOnly;this.lastPose=null;this.time=Math.max(0,Math.min(filmDuration(this.shots),time));this.draw();this.progress();}
  syncPlayButton(){
    const label=this.playing?'Pause':this.resumePreview?(this.scrubbed?'Play here':'Resume'):'Play film';
    $('film-play').textContent=label;setControlIcon($('film-play'),this.playing?'pause':'play',label);
  }
  pause({resume=false}={}){this.playing=false;this.resumePreview=resume;this.scrubbed=false;this.audio.pause();this.syncPlayButton();}
  async ensureSound(){
    if(!this.sound||this.audio.ready)return;
    const blob=await mediaStore.get(this.sound.mediaId);
    if(!blob)throw new Error('Soundtrack missing. Import it again.');
    await this.audio.loadFile(new File([blob],this.sound.name,{type:blob.type}),{autoplay:false});
    this.audio.setVolume(this.sound.volume);
  }
  async setSound(file){
    if(this.busy)return;this.pause();this.busy=true;this.ui();
    const previous=this.sound;
    try{
      await this.audio.loadFile(file,{autoplay:false});const mediaId=await mediaStore.put(file);
      this.sound={mediaId,name:file.name,volume:.8};this.audio.setVolume(.8);this.persist();
      if(previous)await mediaStore.remove(previous.mediaId);
    }catch(error){this.audio.stop();this.message('Audio unavailable: '+error.message);}
    finally{this.busy=false;this.ui();}
  }
  async play({fromStart=false}={}){
    if(this.playing){this.pause({resume:true});return;}if(this.busy||!this.ready())return;
    if(fromStart||this.time>=filmDuration(this.shots))this.seek(0);
    this.resumePreview=false;this.scrubbed=false;this.sceneOnly=false;
    this.busy=true;this.ui();
    try{await this.ensureSound();this.audio.playAt(this.time);this.start=performance.now()-this.time;this.playing=true;this.onPlaybackStart?.();this.onLearning?.('film-played');}
    catch(error){this.message(error.message);}
    finally{this.busy=false;this.ui();}
  }
  videoFormat(){return this.formatOverride==='webm'&&recordingSupport('webm')?'webm':availableFormat(recordingSupport('mp4'),recordingSupport('webm'));}
  ready(){return this.shots.length>0&&this.shots.every(s=>this.cache.has(s.sceneId));}
  tick(now){
    if(!this.playing)return;
    this.time=Math.min(filmDuration(this.shots),Math.max(0,now-this.start));
    const pos=shotAt(this.shots,this.time),entry=pos&&this.cache.get(pos.shot.sceneId);
    const pose=entry?pos.shot.id+':'+stopMotionPhase(loopPhaseAt(pos.localMs,entry.doc.project.durationMs),entry.doc.project.durationMs,entry.doc.cadence):null;
    const transition=filmTransitionAt(this.shots,this.time);
    if(entry?.plan||this.abort||transition||this.lastTransition||pose!==this.lastPose){this.draw();this.lastPose=pose;}
    this.lastTransition=!!transition;this.progress();
    if(this.time>=filmDuration(this.shots))this.pause();
  }
  frameFor(position){
    const entry=position&&this.cache.get(position.shot.sceneId);if(!entry)return null;
    const duration=entry.doc.project.durationMs,phase=loopPhaseAt(position.localMs,duration);
    const c=entry.plan&&cameraAt(entry.plan,entry.frames,phase),viewport={width:this.renderer.canvas.clientWidth,height:this.renderer.canvas.clientHeight},camera=filmCamera(c,viewport,this.referenceViewport??viewport);
    return {assets:entry.assets,project:entry.doc.project,phase:stopMotionPhase(phase,duration,entry.doc.cadence),
      shapes:entry.shapes,effects:entry.effects,camera,grade:sceneGrade(entry,phase)};
  }
  draw(){
    const position=shotAt(this.shots,this.time),entry=this.frameFor(position),transition=this.sceneOnly?null:filmTransitionAt(this.shots,this.time);
    if(!entry){this.renderer.render(empty,0,null,noEffects,[],noShapes,{grade:gradeOf('neutre')});return;}
    if(transition?.type==='morph'){
      const from=this.frameFor(transition.from),to=this.frameFor(transition.to);
      if(from&&to){
        const {progress,fluidity}=transition;
        const film={...shotPresentation(position.shot),transition:null,titleOpacity:Math.min(1,Math.abs(2*progress-1)*2)};
        try{this.renderer.renderMorph(from,to,{progress,fluidity,film});return;}
        catch(error){
          // Do not export a broken transition as if it were the intended film.
          this.renderer.clearMorph();this.pause();this.abort?.abort();
          this.morphFailure='Morph unavailable: '+(error.message??String(error));
          this.message(this.morphFailure);
        }
      }
    }
    if(this.shown!==position.shot.sceneId){this.renderer.setAssets(entry.assets);this.shown=position.shot.sceneId;}
    this.renderer.render(entry.project,entry.phase,null,entry.effects,[],entry.shapes,{camera:entry.camera,grade:entry.grade,film:{...shotPresentation(position.shot),transition}});
  }
  progress(){
    $('film-scrub').value=String(this.time);$('film-time').textContent=filmTime(this.time)+' / '+filmTime(filmDuration(this.shots));
    const id=shotAt(this.shots,this.time)?.shot.id;
    for(const row of $('film-list').children){const current=row.dataset.id===id;row.classList.toggle('film-current',current);if(current)row.setAttribute('aria-current','step');else row.removeAttribute('aria-current');}
  }
  ui(){
    const total=filmDuration(this.shots);
    const list=$('film-list'),scroll=list.scrollLeft;list.replaceChildren();
    for(const [index,shot] of this.shots.entries()){
      const scene=this.scenes.find(s=>s.id===shot.sceneId),row=document.createElement('button');
      row.dataset.id=shot.id;row.className='film-shot';row.setAttribute('aria-pressed',String(shot.id===this.selected));row.disabled=this.busy;
      const thumb=document.createElement('div');thumb.className='film-shot-thumb';
      if(scene?.thumbnail){const img=document.createElement('img');img.src=scene.thumbnail;img.alt='';thumb.append(img);}
      const number=document.createElement('span');number.className='film-shot-number';number.textContent=index+1;thumb.append(number);
      const name=document.createElement('span');name.textContent=scene?.name??'Missing scene';
      const duration=document.createElement('small');duration.textContent=(shot.durationMs/1000).toLocaleString('en-GB',{maximumFractionDigits:1})+' s';
      row.setAttribute('aria-label','Scene '+(index+1)+': '+name.textContent+', '+duration.textContent);
      row.append(thumb,name,duration);
      row.onclick=()=>{if(this.busy)return;this.pause();this.select(shot.id);$('film-presentation').open=false;$('film-shot-sheet').showModal();};list.append(row);
    }
    list.scrollLeft=scroll;
    const selected=this.shots.find(s=>s.id===this.selected),index=this.shots.indexOf(selected);
    const selectedCard=list.children[index];if(selectedCard){const left=selectedCard.offsetLeft,right=left+selectedCard.offsetWidth;if(left<list.scrollLeft)list.scrollLeft=left;else if(right>list.scrollLeft+list.clientWidth)list.scrollLeft=right-list.clientWidth;}
    $('film-preview-empty').hidden=!this.active||this.shots.length>0;
    $('film-empty').hidden=this.shots.length>0;
    $('film-empty').textContent=this.busy?'Loading saved scenes…':this.scenes.length?'Choose scenes from Library to make a film.':'Create a collage in Stick. It will be saved in Library.';
    $('film-list').hidden=!this.shots.length;$('film-edit-hint').hidden=!this.shots.length;
    $('film-use-current').hidden=!!this.shots.length||!this.scenes.some(s=>s.id===this.preferredScene);
    $('film-use-current').disabled=this.busy;
    $('film-create').hidden=!!this.shots.length||!!this.scenes.length||this.busy;
    $('film-clear').hidden=!this.shots.length;$('film-clear').disabled=this.busy;
    $('film-selected-name').textContent=selected?'Scene '+(index+1)+' · '+(this.scenes.find(s=>s.id===selected.sceneId)?.name??'Missing scene'):'Scene';
    $('film-shorter').disabled=this.busy||!selected||selected.durationMs<=1000;
    $('film-longer').disabled=this.busy||!selected||total>=MAX_FILM_MS;

    $('film-edit').hidden=!selected;$('film-duration').value=selected?selected.durationMs/1000:1;
    if(!selected&&$('film-shot-sheet').open)$('film-shot-sheet').close();
    const presentation=shotPresentation(selected);
    $('film-presentation').hidden=!selected;
    $('film-title').value=presentation.title;$('film-title').disabled=this.busy||!selected;
    $('film-title-position').value=presentation.titlePosition;$('film-title-position').disabled=this.busy||!selected;
    $('film-transition').value=presentation.transition;$('film-transition').disabled=this.busy||!selected||index>=this.shots.length-1;
    this.syncMorphControls(selected,index);

    $('film-duration').max=String((MAX_FILM_MS-total+(selected?.durationMs??0))/1000);
    $('film-total').textContent=this.shots.length+' '+(this.shots.length===1?'scene':'scenes')+' · '+filmTime(total);$('film-scrub').max=String(total);
    $('film-add').disabled=this.busy||!this.scenes.length||total>MAX_FILM_MS-1000;
    $('film-up').disabled=this.busy||index<=0;$('film-down').disabled=this.busy||index<0||index===this.shots.length-1;
    $('film-duplicate').disabled=this.busy||!selected||total+selected.durationMs>MAX_FILM_MS;
    $('film-remove').disabled=this.busy||!selected;$('film-duration').disabled=this.busy||!selected;
    $('film-play').disabled=this.busy||!this.ready();this.syncPlayButton();
    $('film-scrub').disabled=this.busy||!this.ready();$('film-transport').hidden=!this.shots.length;
    $('film-audio-name').textContent=this.sound?.name??'None';$('film-audio-remove').hidden=!this.sound;
    $('film-audio-remove').disabled=this.busy;$('film-audio-file').disabled=this.busy;$('film-volume').disabled=this.busy||!this.sound;$('film-volume').value=Math.round((this.sound?.volume??.8)*100);
    const format=this.videoFormat();
    $('film-export').disabled=this.busy||!this.ready()||!format;
    $('film-export').textContent='Save video';
    $('film-format-note').textContent=!format?'Video export is not supported by this browser.':(this.formatOverride==='webm'?'Try WebM · MP4 failed':' '+format.toUpperCase()+' · Portrait video').trim();
    $('film-exporting').hidden=!this.abort;
    document.body.classList.toggle('film-recording',!!this.abort&&this.active);
    this.progress();this.onState?.();
  }
  async export(format){
    if(this.busy||!this.ready()||!recordingSupport(format))return;
    this.pause();this.busy=true;this.morphFailure=null;this.abort=new AbortController();$('film-progress').value=0;$('film-progress-label').textContent='0%';this.ui();
    try{
      await this.ensureSound();if(this.abort.signal.aborted)throw new DOMException('Cancelled','AbortError');
      // Recording uses the original full-window renderer rather than an upscaled small preview.
      const host=$('stage');this.renderer.resize(host.clientWidth,host.clientHeight);this.renderer.resetView();this.seek(0);
      const canvas=this.renderer.beginRecording();
      $('film-format-note').textContent=format.toUpperCase()+' · '+canvas.width+' × '+canvas.height;
      const result=await recordLoop({canvas,audioStream:this.sound?this.audio.recordingStream:null,durationMs:filmDuration(this.shots),format,signal:this.abort.signal,
        onStart:()=>{this.start=performance.now();this.playing=true;this.audio.playAt(0);},
        onProgress:p=>{$('film-progress').value=p;$('film-progress-label').textContent=Math.round(p*100)+'%';}});
      if(result.extension!==format)throw new Error('Requested format unavailable.');
      download(result.blob,'DaliCut-'+timestamp()+'.'+result.extension);this.message('Video ready · '+result.extension.toUpperCase()+' download started.');this.onLearning?.('film-exported');
    }catch(error){if(!this.morphFailure&&error.name!=='AbortError'&&format==='mp4'&&recordingSupport('webm')&&(['NotSupportedError','EncodingError'].includes(error.name)||error.message==='Requested format unavailable.')){this.formatOverride='webm';this.message('MP4 export failed. Try Save video again in WebM.');}else this.message(this.morphFailure??(error.name==='AbortError'?'Export cancelled.':'Export failed: '+error.message));}
    finally{this.pause();this.renderer.endRecording();this.abort=null;this.busy=false;this.ui();}
  }
}
