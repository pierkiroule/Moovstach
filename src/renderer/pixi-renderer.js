// Register the rendering pipes explicitly before Application.init. Vite's production
// tree-shaking must not discard the mesh and text side-effect modules.
import 'pixi.js/graphics';
import 'pixi.js/mesh';
import 'pixi.js/text';
import {Application,Container,Graphics,Rectangle,Text} from 'pixi.js';
import {evaluateScene} from '../core/index.js';
import {motionFromRest} from '../mosh/material.js';
import {materialFrames} from '../mosh/deform.js';
import {sampleShape} from '../mosh/loop-record.js';
import {fitViewport,screenToScene,SCENE,withinScene,portraitCrop} from './geometry.js';
import {createPhotoMesh,photoSoftness,photoMask,destroyPhotoMesh} from './photo-mesh.js';
import {effectiveMask,maskAt,maskEmpty} from '../core/actor.js';

function updateMesh(item,map){
  const pos=item.geometry.positions;
  for(let i=0;i<pos.length;i+=2){
    const p=map({x:item.base[i],y:item.base[i+1]});
    pos[i]=p.x;pos[i+1]=p.y;
  }
  item.geometry.getBuffer('aPosition').update();
}


export class MoovRenderer {
  #app; #viewport; #paper; #art; #overlay; #filmLayer; #filmText; #titlePlate; #transitionLayer; #titleKey; #assets; #sprites=new Map(); #frames=[];
  #view={scale:1,x:0,y:0}; #screen=null; #last=null; #lastPhase=0; #recording=null;
  constructor(assets){this.#assets=assets;}
  setAssets(assets){
    if(assets===this.#assets)return;
    for(const item of this.#sprites.values())destroyPhotoMesh(item);
    this.#sprites.clear();this.#frames=[];this.#last=null;this.#assets=assets;
  }
  get canvas(){return this.#app.canvas;}
  get frames(){return this.#frames;}
  get view(){return {...this.#view};}
  async mount(host){
    this.#app=new Application();
    await this.#app.init({width:Math.max(1,host.clientWidth),height:Math.max(1,host.clientHeight),
      resolution:Math.min(devicePixelRatio||1,2),autoDensity:true,antialias:true,
      background:0xe8e5de,preference:['webgl'],failIfMajorPerformanceCaveat:false,autoStart:false});
    host.appendChild(this.canvas);
    this.canvas.setAttribute('aria-label','DaliCut collage canvas, portrait 9:16');
    this.#viewport=new Container();
    const paper=this.#paper=new Graphics().rect(0,0,SCENE.width,SCENE.height).fill(0xfffcf4);
    this.#art=new Container();this.#overlay=new Graphics();
    const scene=new Container();
    scene.addChild(paper,this.#art,this.#overlay);
    this.#viewport.addChild(scene);
    this.#app.stage.addChild(this.#viewport);
    this.#filmLayer=new Container();this.#titlePlate=new Graphics();this.#transitionLayer=new Graphics();
    this.#filmText=new Text({text:'',style:{fontFamily:'Arial, sans-serif',fontWeight:'700',fill:0xffffff,align:'center',wordWrap:true,breakWords:true}});
    this.#filmText.anchor.set(.5);
    this.#filmLayer.addChild(this.#titlePlate,this.#filmText,this.#transitionLayer);
    this.#app.stage.addChild(this.#filmLayer);this.#filmLayer.visible=false;

    this.resize(host.clientWidth,host.clientHeight);
  }
  resize(width,height){
    if(!width||!height)return;
    this.#app.renderer.resize(width,height);
    const previous=this.#screen;
    this.#screen={width,height};
    if(previous){this.#view.x+=(width-previous.width)/2;this.#view.y+=(height-previous.height)/2;}
    else this.#view=fitViewport(width,height);
    this.#viewport.position.set(this.#view.x,this.#view.y);
    this.#viewport.scale.set(this.#view.scale);
  }
  resetView(){this.#view=fitViewport(this.#screen.width,this.#screen.height);}
  setView(view){this.#view={...view};}
  scenePoint(event){
    const rect=this.canvas.getBoundingClientRect();
    return screenToScene({x:event.clientX-rect.left,y:event.clientY-rect.top},this.#view);
  }
  pick(point,allowedIds=null){
    for(let i=this.#frames.length-1;i>=0;i--){
      const frame=this.#frames[i];
      if(allowedIds&&!allowedIds.has(frame.id))continue;
      const asset=this.#assets.get(frame.clip.assetId),local=frame.unmap(point);
      if(asset&&local&&Math.abs(local.x)<=asset.width/2&&Math.abs(local.y)<=asset.height/2&&asset.hitTest(local)){
        const mask=effectiveMask(frame.clip);
        if(mask&&maskAt(mask,local.x/asset.width+.5,local.y/asset.height+.5)<8)continue;
        return frame;
      }
    }return null;
  }
  render(project,phase,selectedId,effects=new Map(),lasso=[],shapes=new Map(),options={}){
    this.#last=[project,phase,selectedId,effects,lasso,shapes,options];this.#lastPhase=phase;
    // The dream camera only moves the root viewport: no second scene, no 3D.
    if(options.camera&&options.camera.scale>0){
      this.#viewport.position.set(options.camera.x,options.camera.y);
      this.#viewport.scale.set(options.camera.scale);
    }else{
      this.#viewport.position.set(this.#view.x,this.#view.y);
      this.#viewport.scale.set(this.#view.scale);
    }
    const pulse=options.pulse??1;
    const evaluate=(roots,shapeMap,p)=>materialFrames(evaluateScene(roots,p),id=>this.#assets.get(id),id=>sampleShape(shapeMap.get(id),p),()=>pulse);
    this.#frames=evaluate(project.roots,shapes,phase);
    // Classical collage: only the paper and the masked photographic layers.
    // No binder, feedback, healing patches, pixel flow or trails, including
    // when an older document still contains those effect settings.
    const view=options.camera??this.#view,screen=this.#screen;
    this.#paper.position.set(-view.x/view.scale,-view.y/view.scale);
    this.#paper.scale.set(screen.width/view.scale/SCENE.width,screen.height/view.scale/SCENE.height);
    const live=new Set();let index=0;
    for(const frame of this.#frames){
      const asset=this.#assets.get(frame.clip.assetId);
      if(!asset||(frame.clip.mask&&maskEmpty(frame.clip.mask)))continue;
      live.add(frame.id);
      let item=this.#sprites.get(frame.id);
      if(item&&item.asset!==asset){destroyPhotoMesh(item);this.#sprites.delete(frame.id);item=null;}
      if(!item){item=createPhotoMesh(asset,{clean:true});this.#art.addChild(item.mesh);this.#sprites.set(frame.id,item);}
      const image=this.#assets.styleTexture?.(asset.id)??asset.texture;
      if(image&&item.displayTexture!==image){item.shader.resources.uImage=image.source;item.displayTexture=image;}
      photoSoftness(item,0,options.grade??null);
      photoMask(item,frame.clip);
      const atRest=asset.material&&frame.parentId&&motionFromRest(frame,asset.material.rest,asset.width,asset.height).magnitude<.00001;
      item.mesh.visible=!atRest;item.mesh.alpha=(options.focusIds&&!options.focusIds.has(frame.id))?0.24:1;
      if(!atRest)updateMesh(item,frame.map);
      this.#art.setChildIndex(item.mesh,index++);
    }
    for(const [id,item] of this.#sprites)if(!live.has(id)){destroyPhotoMesh(item);this.#sprites.delete(id);}
    this.#overlay.clear();
    const frame=this.#frames.find(f=>f.id===selectedId);
    if(frame){
      const asset=this.#assets.get(frame.clip.assetId);
      if(asset){
        const {width:w,height:h}=asset;
        if(asset.material?.outline){
          const points=asset.material.outline.map(frame.map);
          this.#overlay.poly(points.flatMap(p=>[p.x,p.y]),true).stroke({color:0xb45f45,alpha:.65,width:1.2/this.#view.scale});
        }else{
          // A complete box makes a soft-edged photo look square again.
          // Indicate selection only by four small corners.
          const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
          const leg=Math.min(w,h)*.08;
          for(const [sx,sy] of corners){
            const x=sx*w/2,y=sy*h/2;
            const a=frame.map({x:x-sx*leg,y}),b=frame.map({x,y}),c=frame.map({x,y:y-sy*leg});
            this.#overlay.moveTo(a.x,a.y).lineTo(b.x,b.y).lineTo(c.x,c.y);
          }
          this.#overlay.stroke({color:0xb45f45,alpha:.65,width:1.4/this.#view.scale});
        }
      }
    }
    if(lasso.length>1){
      this.#overlay.poly(lasso.flatMap(p=>[p.x,p.y]),true).fill({color:0xb45f45,alpha:.15}).stroke({color:0xb45f45,width:2/this.#view.scale});
    }
    this.#renderFilm(options.film);
    this.#app.render();
    if(this.#recording)this.#copyRecording();
  }
  // Screen-space film overlays are part of Pixi's actual canvas, therefore
  // preview, scrubbing and video recording see exactly the same title/transition.
  #renderFilm(film){
    this.#filmLayer.visible=!!film;if(!film)return;
    const {width:w,height:h}=this.#screen,crop=portraitCrop(w,h),title=film.title?.trim()??'';
    const key=[title,film.titlePosition,w,h].join('|');
    if(this.#titleKey!==key){
      this.#titleKey=key;this.#titlePlate.clear();this.#filmText.visible=!!title;
      if(title){
        let size=Math.max(11,Math.min(crop.width*.085,crop.width*(title.length>90?.052:.07)));
        this.#filmText.style.fontSize=size;this.#filmText.style.wordWrapWidth=crop.width*.80;
        this.#filmText.text=title;
        if(this.#filmText.height>crop.height*.27){size=Math.max(6,size*crop.height*.27/this.#filmText.height);this.#filmText.style.fontSize=size;}
        const tw=Math.min(crop.width*.88,this.#filmText.width+size*.8),th=this.#filmText.height+size*.55;
        const y=film.titlePosition==='top'?crop.y+crop.height*.13+th/2:
          film.titlePosition==='center'?crop.y+crop.height/2:crop.y+crop.height*.87-th/2;
        this.#filmText.position.set(crop.x+crop.width/2,y);
        this.#titlePlate.roundRect(crop.x+(crop.width-tw)/2,y-th/2,tw,th,size*.28).fill({color:0x151522,alpha:.76});
      }
    }
    const tr=film.transition;this.#transitionLayer.clear();
    if(!tr)return;
    if(tr.type==='wipe'){
      const width=w*tr.amount,x=tr.side==='out'?0:w-width;
      this.#transitionLayer.rect(x,0,width,h).fill(0x151522);
    }else this.#transitionLayer.rect(0,0,w,h).fill({color:tr.type==='white'?0xffffff:0x000000,alpha:tr.amount});
  }
  // The drawing buffer is read synchronously after each rendered frame,
  // before WebGL may clear it. A small portrait copy keeps the exported
  // video format independent of the screen and drawer sizes.
  #copyRecording(){
    const canvas=this.#recording,source=this.canvas;
    const c=portraitCrop(source.width,source.height);
    canvas.getContext('2d').drawImage(source,c.x,c.y,c.width,c.height,0,0,canvas.width,canvas.height);
  }
  beginRecording(){
    if(!this.#last)throw new Error('Aucune scène à exporter.');
    const crop=portraitCrop(this.canvas.width,this.canvas.height);
    const width=Math.max(18,Math.floor(Math.min(1080,crop.width)/18)*18);
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=width*16/9;
    this.#recording=canvas;this.render(...this.#last);
    return canvas;
  }
  endRecording(){this.#recording=null;}

  // Full-resolution still of the current scene, without editor overlay.
  async capture({width=1080}={}){
    if(!this.#last)throw new Error('Aucune scène à exporter.');
    const last=this.#last;
    try{
      this.render(last[0],this.#lastPhase,null,last[3],[],last[5],{...last[6],focusIds:null});
      const {width:w,height:h}=this.#screen,crop=portraitCrop(w,h);
      const canvas=this.#app.renderer.extract.canvas({target:this.#app.stage,frame:new Rectangle(crop.x,crop.y,crop.width,crop.height),resolution:width/crop.width});
      const output=document.createElement('canvas');output.width=width;output.height=Math.round(width*16/9);
      output.getContext('2d').drawImage(canvas,0,0,output.width,output.height);
      return await new Promise((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(new Error('Capture impossible.')),'image/png'));
    }finally{this.render(...last);}

  }
}
