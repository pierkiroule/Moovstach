import {Application,Container,Graphics,Matrix,Sprite} from 'pixi.js';
import {evaluateScene,transformPoint,localMatrix,multiply} from '../core/index.js';
import {motionFromRest} from '../mosh/material.js';
import {createMoshPatch} from '../mosh/shader.js';
import {fitViewport,screenToScene,SCENE,pickFrame} from './geometry.js';

export class MoovRenderer {
  #app; #viewport; #art; #overlay; #assets; #sprites=new Map(); #patches=new Map(); #frames=[];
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
  pick(point){return pickFrame(this.#frames,point,id=>this.#assets.get(id));}
  render(project,phase,selectedId,effects=new Map(),lasso=[]){
    this.#frames=evaluateScene(project.roots,phase);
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
        patch.mesh.setFromMatrix(new Matrix(...multiply(parent.world,localMatrix(rest,{x:0,y:0}))));
        this.#art.setChildIndex(patch.mesh,index++);
      }
      let sprite=this.#sprites.get(frame.id);
      if(!sprite){
        sprite=new Sprite(asset.texture);
        sprite.anchor.set(.5);
        this.#art.addChild(sprite);
        this.#sprites.set(frame.id,sprite);
      }
      sprite.visible=!atRest;
      if(sprite.texture!==asset.texture)sprite.texture=asset.texture;
      const [a,b,c,d,e,f]=frame.world;
      // Width/height are local logical bounds, independent of bitmap pixels.
      const sx=asset.width/asset.texture.width,sy=asset.height/asset.texture.height;
      sprite.setFromMatrix(new Matrix(a*sx,b*sx,c*sy,d*sy,e,f));
      this.#art.setChildIndex(sprite,index++);
    }
    for(const [id,sprite] of this.#sprites){
      if(!live.has(id)){sprite.destroy();this.#sprites.delete(id);}
    }
    for(const [id,p] of this.#patches){
      if(!live.has(id)){p.mesh.destroy();p.geometry.destroy();p.shader.destroy();this.#patches.delete(id);}
    }
    this.#overlay.clear();
    const frame=this.#frames.find(f=>f.id===selectedId);
    if(frame){
      const asset=this.#assets.get(frame.clip.assetId);
      const width=1.5/this.#view.scale;
      if(asset){
        const {width:w,height:h}=asset;
        const corners=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]
          .map(([x,y])=>transformPoint(frame.world,{x,y}));
        this.#overlay.poly(corners.flatMap(p=>[p.x,p.y]),true).stroke({color:0xb45f45,width});
      }
      const pivot=transformPoint(frame.world,frame.clip.pivot);
      this.#overlay.circle(pivot.x,pivot.y,6/this.#view.scale).fill(0xfffcf4).stroke({color:0xb45f45,width});
      this.#overlay.circle(pivot.x,pivot.y,2/this.#view.scale).fill(0xb45f45);
    }
    if(lasso.length>1){
      this.#overlay.poly(lasso.flatMap(p=>[p.x,p.y]),true).fill({color:0xb45f45,alpha:.15}).stroke({color:0xb45f45,width:2/this.#view.scale});
    }
    this.#app.render();
  }
}
