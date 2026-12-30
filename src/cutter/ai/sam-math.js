export const SAM_SIZE=1024;
const MEAN=[123.675,116.28,103.53],STD=[58.395,57.12,57.375];
export function samDimensions(width,height){
  if(!(width>0&&height>0))throw new RangeError('Dimensions invalides.');
  const scale=SAM_SIZE/Math.max(width,height);
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

// The encoder receives RGB CHW, normalized; the bottom/right padding is zero.
export function samInput(rgba,width,height){
  if(width>SAM_SIZE||height>SAM_SIZE||rgba.length!==width*height*4)throw new Error('Données SAM invalides.');
  const plane=SAM_SIZE*SAM_SIZE,input=new Float32Array(3*plane);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const p=(y*width+x)*4,i=y*SAM_SIZE+x,alpha=rgba[p+3]/255;
    for(let c=0;c<3;c++)input[c*plane+i]=(rgba[p+c]*alpha+255*(1-alpha)-MEAN[c])/STD[c];
  }
  return input;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function polygonArea(points){
  let area=0;
  for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a.x*b.y-b.x*a.y;}
  return Math.abs(area)/2;
}
export function insidePolygon(p,points){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
function edgeDistance(p,points){
  let best=Infinity;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
    best=Math.min(best,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));
  }
  return best;
}
export function gesturePrompt(points){
  if(!points.length)throw new Error('Aucun point.');
  const bounded=points.map(p=>({x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))}));
  const minX=Math.min(...bounded.map(p=>p.x)),maxX=Math.max(...bounded.map(p=>p.x));
  const minY=Math.min(...bounded.map(p=>p.y)),maxY=Math.max(...bounded.map(p=>p.y));
  const dx=maxX-minX,dy=maxY-minY,diag=Math.hypot(dx,dy);
  const closed=bounded.length>=4&&polygonArea(bounded)>.00008&&distance(bounded[0],bounded.at(-1))<Math.max(.015,diag*.25);
  if(!closed){
    const positives=[bounded[0]];
    if(diag>.025){
      for(const index of [Math.floor(bounded.length/2),bounded.length-1])
        if(positives.every(p=>distance(p,bounded[index])>.012))positives.push(bounded[index]);
    }
    return {points:positives.map(p=>({...p,label:1})),closed:false};
  }
  // An approximate closed outline is translated into interior and exterior hints.
  const candidates=[];
  for(let j=0;j<9;j++)for(let i=0;i<9;i++){
    const p={x:minX+dx*(i+.5)/9,y:minY+dy*(j+.5)/9};
    if(insidePolygon(p,bounded))candidates.push({...p,margin:edgeDistance(p,bounded)});
  }
  candidates.sort((a,b)=>b.margin-a.margin);
  if(!candidates.length)return {points:[{...bounded[0],label:1}],closed:false};
  const positive=[candidates[0]];
  for(let i=1;i<3;i++){
    let best=null,score=0;
    for(const c of candidates){const d=Math.min(...positive.map(p=>distance(p,c)));
      const value=d*Math.sqrt(c.margin);
      if(d>diag*.12&&value>score){best=c;score=value;}}
    if(best)positive.push(best);
  }
  const pad=Math.max(.012,diag*.08),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  const negative=[{x:minX-pad,y:cy},{x:maxX+pad,y:cy},{x:cx,y:minY-pad},{x:cx,y:maxY+pad}]
    .filter(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&!insidePolygon(p,bounded));
  return {points:[...positive.map(({x,y})=>({x,y,label:1})),...negative.map(p=>({...p,label:0}))],closed:true,
    bounds:{minX:Math.max(0,minX-pad),maxX:Math.min(1,maxX+pad),minY:Math.max(0,minY-pad),maxY:Math.min(1,maxY+pad)}};
}
export function samPoints(prompt,width,height){
  const array=new Float32Array((prompt.points.length+1)*3);
  prompt.points.forEach((p,i)=>{array[i*3]=p.x*(width-1);array[i*3+1]=p.y*(height-1);array[i*3+2]=p.label;});
  array[array.length-1]=-1;
  return array;
}
const MASK_EDGE=256,MASK_PIXELS=MASK_EDGE*MASK_EDGE;
function bilinear(logits,offset,x,y){
  x=Math.max(0,Math.min(255,x));y=Math.max(0,Math.min(255,y));
  const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(255,x0+1),y1=Math.min(255,y0+1),fx=x-x0,fy=y-y0;
  return (logits[offset+y0*256+x0]*(1-fx)+logits[offset+y0*256+x1]*fx)*(1-fy)
    +(logits[offset+y1*256+x0]*(1-fx)+logits[offset+y1*256+x1]*fx)*fy;
}
export function decodeSamMask(data,prompt,resizedWidth,resizedHeight,width,height){
  if(data.length!==4*MASK_PIXELS+4)throw new Error('Sortie du modèle inattendue.');
  let index=0;
  if(prompt.points.length===1){
    index=1;
    for(let i=2;i<=3;i++)if(data[4*MASK_PIXELS+i]>data[4*MASK_PIXELS+index])index=i;
  }
  const mask=new Uint8Array(width*height),offset=index*MASK_PIXELS;
  let count=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const nx=(x+.5)/width,ny=(y+.5)/height;
    if(prompt.bounds&&(nx<prompt.bounds.minX||nx>prompt.bounds.maxX||ny<prompt.bounds.minY||ny>prompt.bounds.maxY))continue;
    if(bilinear(data,offset,nx*resizedWidth/4-.5,ny*resizedHeight/4-.5)>0){mask[y*width+x]=255;count++;}
  }
  if(!count)throw new Error('Aucune zone détectée : entourez plus précisément le fragment.');
  return {mask,width,height,score:data[4*MASK_PIXELS+index]};
}
