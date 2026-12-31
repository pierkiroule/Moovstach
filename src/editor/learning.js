// Tutorial progress and tips are UI preferences, never part of a scene document.
const KEY='dalicut:learning:v1';
export const LESSONS=[
  {id:'select',phase:'cut',event:'cut-add',target:'#cut-method',en:'Trace a shape around part of the photo with Lasso.',fr:'Avec Lasso, entoure une partie de la photo.'},
  {id:'subtract',phase:'cut',event:'cut-subtract',target:'[data-correction="subtract"]',en:'Tap Subtract, then trace a small area inside your selection.',fr:'Touche Subtract, puis entoure une petite zone dans ta sélection.'},
  {id:'keep',phase:'cut',event:'cut-saved',target:'#validate-cut',en:'Tap Done to keep your fragment automatically.',fr:'Touche Done : ton fragment est gardé automatiquement.'},
  {id:'stick',phase:'compose',event:'phase-compose',target:'#phase-compose',en:'Go to Stick to build your collage.',fr:'Va dans Stick pour composer ton collage.'},
  {id:'insert',phase:'compose',event:'fragment-inserted',target:'#top-library',en:'Open Library and tap the fragment you just cut.',fr:'Ouvre Library et touche le fragment que tu viens de découper.',action:'insert'},
  {id:'copy',phase:'compose',event:'object-copied',target:'#matter-toggle',en:'Make a second piece using More → Duplicate.',fr:'Crée une deuxième pièce avec More → Duplicate.',action:'copy'},
  {id:'move',phase:'compose',event:'object-moved',target:null,en:'Drag a piece to arrange your collage.',fr:'Déplace une pièce pour composer ton collage.'},
  {id:'loop',phase:'animate',event:'phase-animate',target:'#phase-animate',en:'Go to Loop to bring your collage to life.',fr:'Va dans Loop pour donner vie à ton collage.'},
  {id:'record',phase:'animate',event:'loop-recorded',target:null,en:'Drag a piece, then release. Your gesture repeats!',fr:'Déplace une pièce, puis lâche-la. Ton geste se répète !'},
  {id:'export',phase:'mount',event:'phase-mount',target:'#phase-mount',en:'Open Export to see how to make a film.',fr:'Ouvre Export pour découvrir comment créer un film.'},
  {id:'film',phase:'mount',event:'film-exported',target:'#film-add',en:'Add your saved scene, Play film, then Save video. You can finish without changing your film.',fr:'Ajoute ta scène, lance Play film puis Save video. Tu peux terminer sans modifier ton film.',action:'finish'}
];
export const TIPS=[
  {id:'cut-combine',phase:'cut',target:'#cut-method',events:['cut-subtract','cut-mixed'],en:'Combine Lasso, Shape, Brush or Smart selection before Done.',fr:'Combine Lasso, Shape, Brush ou Smart selection avant Done.'},
  {id:'cut-brush',phase:'cut',method:'brush',target:'#cut-brush-size',events:['brush-edited'],en:'Adjust Brush size. Add paints; Subtract erases.',fr:'Ajuste Brush size. Add ajoute, Subtract efface.'},
  {id:'cut-undo',phase:'cut',target:'#cut-undo',events:['cut-undo'],en:'Undo corrects just the last selection gesture.',fr:'Undo annule seulement le dernier geste de sélection.'},
  {id:'stick-move',phase:'compose',target:null,events:['object-moved'],en:'Drag to move. Pinch or use the handles to resize and rotate.',fr:'Glisse pour déplacer. Pince ou utilise les poignées pour agrandir et tourner.'},
  {id:'stick-copy',phase:'compose',target:'#matter-toggle',events:['object-copied'],en:'More → Duplicate creates an independent copy.',fr:'More → Duplicate crée une copie indépendante.'},
  {id:'loop-freeze',phase:'animate',target:'#loop-layers',events:['loop-frozen'],en:'Tap a thumbnail to freeze a moving object; drag to record.',fr:'Touche une vignette pour figer une pièce en mouvement ; glisse pour enregistrer.'},
  {id:'loop-sound',phase:'animate',target:'#loop-sound',events:['sound-reactive'],en:'Try Sound and turn on sound reactivity in Effects.',fr:'Essaie Sound et active la réaction au son dans Effects.'},
  {id:'loop-ink',phase:'animate',target:'#add-drawing',events:['drawing-kept'],en:'Draw while the loop plays; use Effects to reveal your strokes.',fr:'Dessine pendant la boucle ; Effects révèle tes tracés.'},
  {id:'film-play',phase:'mount',target:'#film-play',events:['film-played','film-exported'],en:'Add saved scenes, preview with Play film, then Save video.',fr:'Ajoute les scènes gardées, prévisualise avec Play film puis Save video.'},
  {id:'film-morph',phase:'mount',target:'#film-list',expert:true,events:['morph-chosen'],en:'Tap a scene in the film to try the Morph transition.',fr:'Touche une scène du film pour essayer la transition Morph.'},
  {id:'library-save',phase:'library',target:'#top-library',events:['cut-saved','scene-saved'],en:'Cuts and scenes are saved automatically in Library.',fr:'Les découpes et scènes sont gardées automatiquement dans Library.'}
];
const knownSteps=new Set(LESSONS.map(s=>s.id)),knownTips=new Set(TIPS.map(s=>s.id));
export function readLearning(storage){
  let raw={};try{raw=JSON.parse(storage.getItem(KEY)||'{}')??{};}catch{}
  const practice=raw.practice&&knownSteps.has(raw.practice.step)?{step:raw.practice.step,fragment:typeof raw.practice.fragment==='string'?raw.practice.fragment:null,scene:typeof raw.practice.scene==='string'?raw.practice.scene:null}:null;
  return {tips:raw.tips!==false,seen:Array.isArray(raw.seen)?raw.seen.filter(id=>knownTips.has(id)):[],practice};
}
export function writeLearning(storage,state){try{storage.setItem(KEY,JSON.stringify(state));}catch{}}
export function nextLesson(step,event){
  const i=LESSONS.findIndex(s=>s.id===step);
  if(i<0||LESSONS[i].event!==event)return step;
  return LESSONS[i+1]?.id??null;
}
export function chooseTip({phase,method,expert,seen=[],hasSource=true,hasObject=true}){
  return TIPS.filter(t=>t.phase===phase&&(!t.expert||expert)&&(!t.method||t.method===method)&&!seen.includes(t.id))
    .filter(t=>phase!=='cut'||hasSource).filter(t=>!['compose','animate'].includes(phase)||hasObject)
    .sort((a,b)=>Number(!!b.method)-Number(!!a.method))[0]??null;
}
export function resumeLesson(practice){
  if(!practice)return 'select';
  const i=LESSONS.findIndex(s=>s.id===practice.step);
  // Selection masks are transient. A saved fragment or exercise scene is the
  // only checkpoint that can be reopened after a full page reload.
  if(!practice.fragment)return 'select';
  if(!practice.scene&&i>=4)return practice.fragment?'stick':'select';
  return practice.step;
}
const $=id=>document.getElementById(id);
export class Learning {
  constructor({context,prepare,action,storage=localStorage}){
    Object.assign(this,{context,prepare,action,storage,state:readLearning(storage),active:false,running:false,ready:false,tip:null,tipKey:null,highlight:null,complete:false});
    $('learn-open').onclick=()=>this.start();
    $('learn-reset').onclick=()=>this.start(true);
    $('learn-tips').onchange=e=>{this.state.tips=e.target.checked;this.tip=null;this.tipKey=null;this.save();this.render();};
    $('learn-reset-tips').onclick=()=>{this.state.seen=[];this.tip=null;this.tipKey=null;this.save();this.render();};
    $('learning-close').onclick=()=>{if(this.active||this.complete)this.pause();else if(this.tip){this.seen(this.tip.id);this.tip=null;this.render();}};
    $('learning-skip').onclick=()=>{if(!this.active)return;const s=this.lesson();if(s.id==='subtract')this.event('cut-subtract');};
    $('learning-action').onclick=async()=>{if(!this.active||this.running)return;$('learning-inline-error').hidden=true;const s=this.lesson();if(s.action==='finish'){this.event('film-exported');return;}this.running=true;this.render();try{await this.action(s.action,this.state.practice);}catch(e){this.error(e);}finally{this.running=false;this.render();}};
    document.addEventListener('dalicut-guide-language',()=>this.render());
  }
  lang(){try{return this.storage.getItem('dalicut-guide-language')==='fr'?'fr':'en';}catch{return 'en';}}
  tr(en,fr){return this.lang()==='fr'?fr:en;}
  lesson(){return LESSONS.find(s=>s.id===this.state.practice?.step);}
  save(){writeLearning(this.storage,this.state);}
  seen(id){if(!this.state.seen.includes(id)){this.state.seen.push(id);this.save();}}
  error(e){const el=$('welcome').open?$('learning-error'):$('learning-inline-error');el.textContent=this.tr('Could not continue: ','Impossible de continuer : ')+e.message;el.hidden=false;}
  setReady(){this.ready=true;this.render();}
  async start(restart=false){
    if(!this.ready||this.running)return;
    $('learning-error').hidden=true;$('learning-inline-error').hidden=true;
    if(this.active&&!restart){$('welcome').close();this.render();return;}
    this.active=false;this.running=true;this.complete=false;this.render();
    try{
      const previous=!restart?this.state.practice:null;
      const result=await this.prepare(previous,resumeLesson(previous));
      this.state.practice=result;this.active=true;this.tip=null;this.tipKey=null;this.save();$('welcome').close();
    }catch(e){this.active=false;this.error(e);}
    finally{this.running=false;this.render();}
  }
  pause(){this.active=false;this.complete=false;$('learning-inline-error').hidden=true;this.save();this.render();}
  checkpointScene(id){if(this.state.practice?.fragment&&!this.state.practice.scene){this.state.practice.scene=id;this.save();}}
  event(event,data={}){
    // One event advances at most one lesson; normal editor actions still run.
    if(this.active&&this.state.practice){
      const p=this.state.practice,s=this.lesson();
      if(event==='cut-saved'&&['select','subtract','keep'].includes(s?.id)){p.fragment=data.id;p.step='keep';}
      if(event==='fragment-inserted'&&['stick','insert'].includes(s?.id)){if(data.id!==p.fragment)return;p.step='insert';}
      const next=nextLesson(p.step,event);
      if(next!==p.step){$('learning-inline-error').hidden=true;if(!next){this.active=false;this.complete=true;this.state.practice=null;}else p.step=next;this.save();}
    }
    for(const t of TIPS)if(t.events.includes(event))this.seen(t.id);
    if(this.tip&&this.state.seen.includes(this.tip.id))this.tip=null;
    this.render();
  }
  render(){
    const fr=this.lang()==='fr',ctx=this.context(),card=$('learning-card'),s=this.active?this.lesson():null;
    $('learn-open').textContent=this.running?this.tr('Preparing…','Préparation…'):this.state.practice?this.tr('Resume guided tutorial','Reprendre le tutoriel guidé'):this.tr('Learn by doing','Apprendre en jouant');
    $('learn-open').disabled=!this.ready||this.running;$('learn-reset').hidden=!this.state.practice;$('learn-reset').disabled=this.running||!this.ready;
    $('learn-reset').textContent=this.tr('Restart exercise','Recommencer l’exercice');
    $('learn-description').textContent=this.tr('Practice in a new scene. Your existing scenes stay safe.','Exerce-toi dans une nouvelle scène. Tes créations restent intactes.');$('learn-tips').checked=this.state.tips;
    $('learn-tips-label').textContent=this.tr('Contextual tips','Astuces contextuelles');$('learn-reset-tips').textContent=this.tr('Show tips again','Réafficher les astuces');
    const key=[ctx.phase,ctx.method,ctx.expert,ctx.library,ctx.hasSource,ctx.hasObject].join('|');
    if(!s&&!this.complete&&this.state.tips&&this.ready&&this.tipKey!==key){
      this.tipKey=key;this.tip=chooseTip({...ctx,phase:ctx.library?'library':ctx.phase,seen:this.state.seen});
    }
    if(!this.state.tips)this.tip=null;
    const t=!s&&!this.complete?this.tip:null;
    const show=this.ready&&!!(s||t||this.complete)&&!ctx.free&&!ctx.gesture&&(!ctx.library||s?.id==='insert'||t?.phase==='library');
    card.hidden=!show;card.lang=fr?'fr':'en';card.dataset.kind=s||this.complete?'lesson':'tip';
    $('learning-kicker').textContent=s?this.tr('Learn','Apprendre')+' · '+(LESSONS.indexOf(s)+1)+'/'+LESSONS.length:this.complete?this.tr('Well done!','Bravo !'):this.tr('Tip','Astuce');
    let target=s?.target??t?.target;
    let copy=s?s[this.lang()]:t?t[this.lang()]:'';
    if(s&&ctx.phase!==s.phase&&!s.id.match(/^(stick|loop|export)$/)){
      target='#phase-'+s.phase;copy=this.tr('Return to ','Retourne dans ')+({cut:'Cut',compose:'Stick',animate:'Loop',mount:'Export'})[s.phase]+'. '+copy;
    }
    if(s?.id==='subtract'&&ctx.correction==='subtract')target=null;
    if(s?.id==='film'&&ctx.filmHasScenes)target='#film-play';
    if(t?.id==='film-play'&&!ctx.filmHasScenes)target='#film-add';
    if(s?.id==='insert'&&ctx.library&&this.state.practice?.fragment){const item=[...document.querySelectorAll('[data-library-id]')].find(el=>el.dataset.libraryId===this.state.practice.fragment);if(item)target=item;}
    if(this.complete){copy=this.tr('Your first collage is saved in Library. Keep creating!','Ton premier collage est gardé dans Library. Continue à créer !');}
    if($('learning-copy').textContent!==copy)$('learning-copy').textContent=copy;
    const b=$('learning-action');b.hidden=!s?.action||ctx.phase!==s.phase;b.disabled=this.running||ctx.busy;
    b.textContent=s?.action==='insert'?this.tr('Use my fragment','Utiliser mon fragment'):s?.action==='copy'?this.tr('Duplicate','Dupliquer'):this.tr('Finish','Terminer');
    $('learning-skip').hidden=s?.id!=='subtract';$('learning-skip').textContent=this.tr('Skip','Passer');
    $('learning-close').ariaLabel=s?this.tr('Pause tutorial','Mettre le tutoriel en pause'):this.tr('Dismiss','Fermer');$('learning-close').title=$('learning-close').ariaLabel;
    const el=show&&target?(typeof target==='string'?document.querySelector(target):target):null;
    if(this.highlight!==el){this.highlight?.classList.remove('learning-target');this.highlight=el;el?.classList.add('learning-target');}
  }
}
