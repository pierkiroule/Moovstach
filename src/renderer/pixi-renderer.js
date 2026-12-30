import {Application,Container,Graphics,Mesh,MeshGeometry} from 'pixi.js';
import {evaluateScene,transformPoint,localMatrix} from '../core/index.js';
import {motionFromRest} from '../mosh/material.js';
import {createMoshPatch} from '../mosh/shader.js';
import {materialFrames,meshGrid,bridgePoint} from '../mosh/deform.js';
import {sampleShape} from '../mosh/loop-record.js';
import {fitViewport,screenToScene,SCENE} from './geometry.js';

function updateMesh(item,map){
  const pos=item.geometry.positions;
  for(let i=0;i<pos.length;i+=2){
    const p=map({x:item.base[i],y:item.base[i+1]});
    pos[i]=p.x;pos[i+1]=p.y;
  }
  item.geometry.getBuffer('aPosition').update();
}
function materialMesh(asset){
  const grid=meshGrid(asset.width,asset.height),base=grid.positions.slice(),geometry=new MeshGeometry(grid);
  return {mesh:new Mesh({geometry,texture:asset.texture}),geometry,base};
}

export class MoovRenderer {
  #app; #viewport; #art; #overlay; #assets; #sprites=new Map(); #patches=new Map(); #bridges=new Map(); #frames=[];
  #view={scale:1,x:0,y:0};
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
    this.canvas.setAttribute('aria-label','Surface de composition Moovstach');
    this.#viewport=new Container();
    const paper=new Graphics().rect(0,0,SCENE.width,SCENE.height).fill(0xfffcf4);
    this.#art=new Container();this.#overlay=new Graphics();
    this.#viewport.addChild(paper,this.#art,this.#overlay);
    this.#app.stage.addChild(this.#viewport);
    this.resize(host.clientWidth,host.clientHeight);
  }
  resize(width,height){
    if(!width||!height)return;
    this.#app.renderer.resize(width,height);
    this.#view=fitViewport(width,height);
    this.#viewport.position.set(this.#view.x,this.#view.y);
    this.#viewport.scale.set(this.#view.scale);
  }
  scenePoint(event){
    const rect=this.canvas.getBoundingClientRect();
    return screenToScene({x:event.clientX-rect.left,y:event.clientY-rect.top},this.#view);
  }
  pick(point){
    for(let i=this.#frames.length-1;i>=0;i--){
      const frame=this.#frames[i],asset=this.#assets.get(frame.clip.assetId),local=frame.unmap(point);
      if(asset&&local&&Math.abs(local.x)<=asset.width/2&&Math.abs(local.y)<=asset.height/2&&asset.hitTest(local))return frame;
    }return null;
  }
  render(project,phase,selectedId,effects=new Map(),lasso=[],shapes=new Map()){
    this.#frames=materialFrames(evaluateScene(project.roots,phase),id=>this.#assets.get(id),id=>sampleShape(shapes.get(id),phase));
    const live=new Set();
    let index=0;
    const byId=new Map(this.#frames.map(f=>[f.id,f]));
    for(const frame of this.#frames){
      const asset=this.#assets.get(frame.clip.assetId);
      if(!asset)continue;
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
        item=materialMesh(asset);this.#art.addChild(item.mesh);this.#sprites.set(frame.id,item);
      }
      item.mesh.visible=!atRest;
      if(!atRest)updateMesh(item,frame.map);
      this.#art.setChildIndex(item.mesh,index++);
    }
    for(const [id,item] of this.#sprites){
      if(!live.has(id)){item.mesh.destroy();item.geometry.destroy();this.#sprites.delete(id);}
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
        const outline=asset.material?.outline??[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,y])=>({x,y}));
        const points=outline.map(frame.map);
        this.#overlay.poly(points.flatMap(p=>[p.x,p.y]),true).stroke({color:0xb45f45,alpha:.75,width:1.2/this.#view.scale});
      }
    }
    if(lasso.length>1){
      this.#overlay.poly(lasso.flatMap(p=>[p.x,p.y]),true).fill({color:0xb45f45,alpha:.15}).stroke({color:0xb45f45,width:2/this.#view.scale});
    }
    this.#app.render();
  }
}
