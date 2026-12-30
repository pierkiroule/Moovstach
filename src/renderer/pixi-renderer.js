import {Application,Container,Graphics,Rectangle} from 'pixi.js';
import {evaluateScene,transformPoint,localMatrix} from '../core/index.js';
import {healingMotion} from '../mosh/healing.js';
import {motionFromRest} from '../mosh/material.js';
import {createMoshPatch} from '../mosh/shader.js';
import {materialFrames,bridgePoint} from '../mosh/deform.js';
import {sampleShape} from '../mosh/loop-record.js';
import {fitViewport,screenToScene,SCENE,withinScene} from './geometry.js';
import {BinderRenderer} from './binder-renderer.js';
import {createPhotoMesh,photoSoftness,photoMask,photoFlow,destroyPhotoMesh} from './photo-mesh.js';
import {actorPhase} from '../core/actor.js';
import {effectiveMask,maskAt,maskEmpty} from '../core/actor.js';
import {binderParameters} from '../mosh/binder.js';

function updateMesh(item,map){
  const pos=item.geometry.positions;
  for(let i=0;i<pos.length;i+=2){
    const p=map({x:item.base[i],y:item.base[i+1]});
    pos[i]=p.x;pos[i+1]=p.y;
  }
  item.geometry.getBuffer('aPosition').update();
}


export class MoovRenderer {
  #app; #binder; #viewport; #paper; #art; #overlay; #assets; #sprites=new Map(); #patches=new Map(); #bridges=new Map(); #heals=new Map(); #frames=[];
  #view={scale:1,x:0,y:0}; #screen=null; #last=null; #lastPhase=0;
  constructor(assets){this.#assets=assets;}
  get canvas(){return this.#app.canvas;}
  get frames(){return this.#frames;}
  get view(){return {...this.#view};}
  async mount(host){
    this.#app=new Application();
    await this.#app.init({width:Math.max(1,host.clientWidth),height:Math.max(1,host.clientHeight),
      resolution:Math.min(devicePixelRatio||1,2),autoDensity:true,antialias:true,
      background:0xe8e5de,preference:'webgl',autoStart:false});
    host.appendChild(this.canvas);
    this.canvas.setAttribute('aria-label','Surface de composition DaliLoop, portrait 9:16');
    this.#viewport=new Container();
    const paper=this.#paper=new Graphics().rect(0,0,SCENE.width,SCENE.height).fill(0xfffcf4);
    this.#art=new Container();this.#overlay=new Graphics();
    this.#binder=new BinderRenderer(this.#app.renderer,id=>this.#assets.get(id));
    const scene=new Container();
    scene.addChild(paper,this.#binder.view,this.#art,this.#overlay);
    this.#viewport.addChild(scene);
    this.#app.stage.addChild(this.#viewport);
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
    const solids=frames=>frames.filter(f=>{
      const a=this.#assets.get(f.clip.assetId);
      return a&&(!f.clip.mask||!maskEmpty(f.clip.mask))&&(!a.material||!f.parentId||motionFromRest(f,a.material.rest,a.width,a.height).magnitude>=.00001);
    });
    const origin=options.origin?solids(evaluate(options.origin.roots,options.origin.shapes,phase)):null;
    // The logical 360×640 binder follows the visible window rather than
    // allocating a texture for the potentially unbounded universe.
    const view=options.camera??this.#view;
    const screen=this.#screen, sx=SCENE.width/screen.width, sy=SCENE.height/screen.height;
    const projectPoint=p=>({x:(p.x*view.scale+view.x)*sx,y:(p.y*view.scale+view.y)*sy});
    const visibleSpace=list=>list.map(f=>({...f,map:p=>projectPoint(f.map(p))}));
    const vx=-view.x/view.scale,vy=-view.y/view.scale;
    const vw=screen.width/view.scale,vh=screen.height/view.scale;
    this.#paper.position.set(vx,vy);this.#paper.scale.set(vw/SCENE.width,vh/SCENE.height);
    this.#binder.view.position.set(vx,vy);this.#binder.view.scale.set(vw/SCENE.width,vh/SCENE.height);
    this.#binder.render(options.binder,visibleSpace(solids(this.#frames)),phase,project.durationMs,p=>visibleSpace(solids(evaluate(project.roots,shapes,p))),
      this.#frames.some(f=>f.clip.tracks.length||shapes.get(f.id)?.keys?.length||f.clip.flow),origin&&visibleSpace(origin),options.grade??null);
    const softness=binderParameters(options.binder).enabled?1:0;
    const live=new Set();
    let index=0;
    const byId=new Map(this.#frames.map(f=>[f.id,f]));
    // DreamHeal occupies a separate pass BELOW every photographic instance,
    // regardless of its z order. Opaque matter always occludes the repair.
    const activeHeals=new Set();
    for(const frame of this.#frames){
      const asset=this.#assets.get(frame.clip.assetId),effect=effects.get(frame.id),mode=effect?.heal??'off';
      if(mode==='off'||!asset?.healing||(frame.clip.mask&&maskEmpty(frame.clip.mask)))continue;
      activeHeals.add(frame.id);
      let heal=this.#heals.get(frame.id);
      if(!heal){heal=createMoshPatch(asset.healing);this.#heals.set(frame.id,heal);this.#art.addChild(heal.mesh);}
      const motion=healingMotion(mode,phase,frame,asset,this.#frames,id=>this.#assets.get(id));
      heal.uniforms.uMotion[0]=motion.x;heal.uniforms.uMotion[1]=motion.y;
      heal.uniforms.uIntensity=effect.intensity??.65;heal.uniforms.uMode=mode==='natural'?0:mode==='dream'?2:3;heal.uniforms.uReveal=1;
      updateMesh(heal,frame.map);this.#art.setChildIndex(heal.mesh,index++);
    }
    for(const [id,p] of this.#heals)if(!activeHeals.has(id)){p.mesh.destroy();p.geometry.destroy();p.shader.destroy();this.#heals.delete(id);}
    for(const frame of this.#frames){
      const asset=this.#assets.get(frame.clip.assetId);
      if(!asset||(frame.clip.mask&&maskEmpty(frame.clip.mask)))continue;
      live.add(frame.id);
      const parent=byId.get(frame.parentId);
      let atRest=false;
      if(asset.material&&parent){
        let patch=this.#patches.get(frame.id);
        if(!patch){patch=createMoshPatch(asset);this.#patches.set(frame.id,patch);this.#art.addChild(patch.mesh);}
        const rest=asset.material.rest;
        const motion=motionFromRest(frame,rest,asset.width,asset.height);
        const effect=effects.get(frame.id)??{mode:3,intensity:.65};
        patch.uniforms.uMotion[0]=motion.x;patch.uniforms.uMotion[1]=motion.y;
        patch.uniforms.uIntensity=effect.intensity;patch.uniforms.uMode=effect.mode;
        patch.uniforms.uReveal=Math.min(1,motion.magnitude*100);
        atRest=motion.magnitude<.00001;
        patch.mesh.visible=!atRest;
        const matrix=localMatrix(rest,{x:0,y:0});
        if(!atRest)updateMesh(patch,p=>parent.map(transformPoint(matrix,p)));
        this.#art.setChildIndex(patch.mesh,index++);
        let bridge=this.#bridges.get(frame.id);
        if(!bridge){bridge=createMoshPatch(asset,true);this.#bridges.set(frame.id,bridge);this.#art.addChild(bridge.mesh);}
        const center=transformPoint(frame.local,{x:0,y:0}),dx=center.x-rest.x,dy=center.y-rest.y;
        const reach=Math.hypot(dx,dy)/Math.max(1,Math.min(asset.width,asset.height));
        bridge.mesh.visible=!atRest&&effect.mode>0&&effect.intensity>0&&reach>.025;
        if(bridge.mesh.visible){
          bridge.uniforms.uMotion[0]=motion.x;bridge.uniforms.uMotion[1]=motion.y;
          bridge.uniforms.uIntensity=effect.intensity;bridge.uniforms.uMode=effect.mode;
          bridge.uniforms.uReveal=Math.min(.9,reach*.9)*(.45+.55*effect.intensity);
          const amount=effect.mode===1?.4:effect.mode===2?.75:1;
          updateMesh(bridge,p=>parent.map(transformPoint(matrix,bridgePoint(p,asset.width,asset.height,dx,dy,amount))));
        }
        this.#art.setChildIndex(bridge.mesh,index++);

      }
      let item=this.#sprites.get(frame.id);
      if(!item){
        item=createPhotoMesh(asset);this.#art.addChild(item.mesh);this.#sprites.set(frame.id,item);
      }
      photoSoftness(item,softness,options.grade??null);
      photoMask(item,frame.clip);
      photoFlow(item,frame.clip,actorPhase(frame.clip,phase));
      item.mesh.visible=!atRest;item.mesh.alpha=(options.focusIds&&!options.focusIds.has(frame.id))?0.24:1;
      if(!atRest)updateMesh(item,frame.map);
      this.#art.setChildIndex(item.mesh,index++);
    }
    for(const [id,item] of this.#sprites){
      if(!live.has(id)){destroyPhotoMesh(item);this.#sprites.delete(id);}
    }
    for(const map of [this.#patches,this.#bridges])for(const [id,p] of map){
      if(!live.has(id)){p.mesh.destroy();p.geometry.destroy();p.shader.destroy();map.delete(id);}
    }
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
    this.#app.render();
  }
  // Full-resolution still of the current scene, without editor overlay.
  async capture({width=1080}={}){
    if(!this.#last)throw new Error('Aucune scène à exporter.');
    const last=this.#last;
    try{
      this.render(last[0],this.#lastPhase,null,last[3],[],last[5],{...last[6],focusIds:null});
      const {width:w,height:h}=this.#screen;
      const canvas=this.#app.renderer.extract.canvas({target:this.#app.stage,frame:new Rectangle(0,0,w,h),resolution:width/w});
      const output=document.createElement('canvas');output.width=width;output.height=Math.round(width*16/9);
      output.getContext('2d').drawImage(canvas,0,0,output.width,output.height);
      return await new Promise((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(new Error('Capture impossible.')),'image/png'));
    }finally{this.render(...last);}

  }
}
