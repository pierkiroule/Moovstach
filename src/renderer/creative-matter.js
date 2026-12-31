import {graphemes} from '../core/typography.js';
import {fontCss} from '../mask/text.js';
const canvasOf=(w,h)=>Object.assign(document.createElement('canvas'),{width:Math.max(1,Math.ceil(w)),height:Math.max(1,Math.ceil(h))});
export function textMatter(text,font,color){
  text=text.trim().replace(/\s+/g,' ').slice(0,120);
  if(!text)return null;
  const chars=graphemes(text),probe=canvasOf(1,1).getContext('2d');
  probe.font=fontCss(font,100);const natural=chars.reduce((n,c)=>n+probe.measureText(c).width,0);
  const size=Math.min(100,920/Math.max(1,natural)*100);
  probe.font=fontCss(font,size);const widths=chars.map(c=>probe.measureText(c).width),pad=size*.24;
  const canvas=canvasOf(widths.reduce((n,w)=>n+w,0)+2*pad,size*1.6),ctx=canvas.getContext('2d');
  ctx.font=fontCss(font,size);ctx.textBaseline='middle';ctx.fillStyle=color;
  let x=pad;const letters=[];
  chars.forEach((c,i)=>{letters.push(i===0?0:x/canvas.width);ctx.fillText(c,x,canvas.height/2);x+=widths[i];});
  return {canvas,matter:{kind:'text',text,letters},name:text.slice(0,35)};
}
function segment(ctx,a,b,width,color){
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  if(a.x===b.x&&a.y===b.y){ctx.beginPath();ctx.arc(a.x,a.y,width/2,0,Math.PI*2);ctx.fill();}
}
export function paintStrokes(ctx,strokes){
  for(const s of strokes){
    const p=s.points;if(!p.length)continue;
    if(p.length===1){segment(ctx,p[0],p[0],s.width,s.color);continue;}
    ctx.strokeStyle=s.color;ctx.lineWidth=s.width;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);ctx.stroke();
  }
}
export function drawingMatter(strokes){
  const all=strokes.flatMap(s=>s.points.map(p=>({...p,r:s.width/2+2})));
  if(!all.length)return null;
  const left=Math.min(...all.map(p=>p.x-p.r)),top=Math.min(...all.map(p=>p.y-p.r));
  const width=Math.max(4,Math.max(...all.map(p=>p.x+p.r))-left),height=Math.max(4,Math.max(...all.map(p=>p.y+p.r))-top);
  const ratio=Math.min(3,1200/Math.max(width,height)),canvas=canvasOf(width*ratio,height*ratio),ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/width,canvas.height/height);ctx.translate(-left,-top);paintStrokes(ctx,strokes);
  const start=Math.min(...all.map(p=>p.t)),duration=Math.max(1,Math.max(...all.map(p=>p.t))-start),longest=Math.max(width,height);
  const matter={kind:'drawing',durationMs:duration,strokes:strokes.map(s=>({color:s.color,width:s.width/longest,points:s.points.map(p=>({x:(p.x-left)/width,y:(p.y-top)/height,t:(p.t-start)/duration}))}))};
  return {canvas,matter,name:'Drawing',bounds:{x:left+width/2,y:top+height/2,width,height}};
}
// First arrival time for each pixel, in a small opaque grayscale texture.
// Later strokes never cover earlier timestamps, even when crossing them.
export function timingCanvas(asset){
  const m=asset.matter;if(!['drawing','text'].includes(m?.kind))return null;
  const ratio=Math.min(1,768/Math.max(asset.source.width,asset.source.height));
  const canvas=canvasOf(asset.source.width*ratio,asset.source.height*ratio),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const gray=t=>{const n=Math.round(Math.max(1,Math.min(254,t*253+1)));return 'rgb('+n+','+n+','+n+')';};
  if(m.kind==='text'){
    for(let i=0;i<m.letters.length;i++){ctx.fillStyle=gray(i/Math.max(1,m.letters.length));ctx.fillRect(Math.floor(m.letters[i]*w),0,Math.ceil((m.letters[i+1]??1)*w)-Math.floor(m.letters[i]*w),h);}
  }else{
    ctx.globalCompositeOperation='destination-over';
    for(const s of m.strokes){
      const points=s.points.map(p=>({x:p.x*w,y:p.y*h,t:p.t})),width=s.width*Math.max(w,h)+2;
      if(!points.length)continue;
      segment(ctx,points[0],points[0],width,gray(points[0].t));
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],steps=Math.min(64,Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/3)));
        for(let j=1;j<=steps;j++){const f=j/steps,g=(j-1)/steps;segment(ctx,{x:a.x+(b.x-a.x)*g,y:a.y+(b.y-a.y)*g},{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},width,gray(a.t+(b.t-a.t)*f));}
      }
    }
  }
  ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,w,h);return canvas;
}
