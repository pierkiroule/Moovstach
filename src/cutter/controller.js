import {toLocal} from '../renderer/geometry.js';
import {paintStroke,selectMask} from './segmentation.js';
import {CutterClient} from './client.js';
import {SamClient} from './ai/client.js';

export class CutController {
  #client=new CutterClient();#sam=null;#renderer;#overlay;#maskCanvas;#host;#message;#active=null;
  constructor(host,renderer,message){
    this.#host=host;this.#renderer=renderer;this.#message=message;
    this.#overlay=document.createElement('canvas');this.#overlay.className='cut-overlay';
    this.#overlay.setAttribute('aria-hidden','true');host.append(this.#overlay);
    this.#maskCanvas=document.createElement('canvas');
  }
  get active(){return !!this.#active;}
  stopAI(){this.#sam?.dispose();this.#sam=null;}
  async prepare(asset,method='classic'){
    if(method==='ai'){
      this.#sam??=new SamClient(text=>this.#message(text));
      return this.#sam.prepare(asset);
    }
    return this.#client.prepare(asset);
  }
  #sourcePoint(frame,asset,point){
    const local=toLocal(frame.world,point);if(!local)return null;
    return {x:Math.max(0,Math.min(1,local.x/asset.width+.5)),y:Math.max(0,Math.min(1,local.y/asset.height+.5))};
  }
  begin(frame,asset,point,options){
    if(this.#active)return false;
    const first=this.#sourcePoint(frame,asset,point);if(!first)return false;
    const s={frame,asset,first,points:[first],options,seg:null,mask:null,painted:0,painting:true};
    this.#active=s;
    this.#message('Découpe…');
    if(options.method==='ai')this.#drawGuide(s);
    s.ready=this.prepare(asset,options.method).then(seg=>{
      if(options.method!=='ai'){s.seg=seg;s.brush=new Uint8Array(seg.width*seg.height);
        if(this.#active===s)this.#update(s);}
      return seg;
    }).catch(error=>{s.error=error;return null;});
    return true;
  }
  move(point){
    const s=this.#active;if(!s||!s.painting)return;
    const next=this.#sourcePoint(s.frame,s.asset,point);
    if(!next)return;
    const previous=s.points.at(-1);
    if(Math.hypot(next.x-previous.x,next.y-previous.y)<.001)return;
    s.points.push(next);
    if(s.options.method==='ai'&&s.points.length>512)s.points.splice(1,1);
    if((s.seg||s.options.method==='ai')&&!s.scheduled){
      s.scheduled=true;requestAnimationFrame(()=>{
        s.scheduled=false;if(this.#active===s&&s.painting){if(s.options.method==='ai')this.#drawGuide(s);else this.#update(s);}
      });
    }
  }
  #update(s){
    const {seg,asset,options}=s;
    const points=s.points.slice(Math.max(0,s.painted-1)).map(p=>({x:p.x*(seg.width-1),y:p.y*(seg.height-1)}));
    const radius=options.diameter/2*seg.width/asset.width;
    paintStroke(s.brush,seg.width,seg.height,points,radius);
    s.painted=s.points.length;s.mask=selectMask(seg,s.brush,options.magnetism);
    this.#paintMask(s);
  }
  #paintMask(s){
    const {seg}=s;
    this.#maskCanvas.width=seg.width;this.#maskCanvas.height=seg.height;
    const ctx=this.#maskCanvas.getContext('2d'),image=ctx.createImageData(seg.width,seg.height);
    for(let i=0;i<s.mask.length;i++)if(s.mask[i]){
      image.data[i*4]=223;image.data[i*4+1]=101;image.data[i*4+2]=58;image.data[i*4+3]=120;
    }
    ctx.putImageData(image,0,0);this.#draw(s);
  }
  #surface(s){
    const dpr=Math.min(devicePixelRatio||1,2),width=this.#host.clientWidth,height=this.#host.clientHeight;
    this.#overlay.width=Math.round(width*dpr);this.#overlay.height=Math.round(height*dpr);
    this.#overlay.style.width=width+'px';this.#overlay.style.height=height+'px';
    const ctx=this.#overlay.getContext('2d'),view=this.#renderer.view;
    const [a,b,c,d,e,f]=s.frame.world,k=dpr*view.scale;
    ctx.setTransform(a*k,b*k,c*k,d*k,(e*view.scale+view.x)*dpr,(f*view.scale+view.y)*dpr);
    return ctx;
  }
  #draw(s){this.#surface(s).drawImage(this.#maskCanvas,-s.asset.width/2,-s.asset.height/2,s.asset.width,s.asset.height);}
  #drawGuide(s){
    const ctx=this.#surface(s),w=s.asset.width,h=s.asset.height;
    ctx.strokeStyle='#df653a';ctx.fillStyle='#df653a';ctx.lineWidth=2/this.#renderer.view.scale;
    ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
    s.points.forEach((p,i)=>{const x=(p.x-.5)*w,y=(p.y-.5)*h;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
    const first=s.first;ctx.beginPath();ctx.arc((first.x-.5)*w,(first.y-.5)*h,3/this.#renderer.view.scale,0,Math.PI*2);ctx.fill();
  }
  async end(){
    const s=this.#active;if(!s||!s.painting)return null;
    s.painting=false;
    try{
      const seg=await s.ready;
      if(this.#active!==s)return null;
      if(!seg)throw s.error??new Error('Segmentation indisponible.');
      if(s.options.method==='ai'){
        const result=await this.#sam.mask(s.asset,s.points);
        if(this.#active!==s)return null;
        s.seg={width:result.width,height:result.height};s.mask=result.mask;this.#paintMask(s);
      }else this.#update(s);
      this.#message(s.options.reconstruct?'Reconstruction du fond…':'Extraction du fragment…');
      const crop=await this.#client.cut(s.asset,s.seg,s.mask,s.options.reconstruct);
      if(this.#active!==s)return null;
      return {crop,first:s.first,asset:s.asset,clipId:s.frame.id};
    }finally{if(this.#active===s)this.cancel();}
  }
  cancel(){
    this.#active=null;
    const ctx=this.#overlay.getContext('2d');ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,this.#overlay.width,this.#overlay.height);
  }
}
