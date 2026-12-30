// Bilinear resampling gives the low-resolution selection a soft, narrow edge.
export function upscaleMask(mask,sw,sh,width,height){
  if(mask.length!==sw*sh||sw<1||sh<1)throw new RangeError('Masque invalide');
  const out=new Uint8Array(width*height);
  for(let y=0;y<height;y++){
    const sy=Math.max(0,Math.min(sh-1,(y+.5)*sh/height-.5)),y0=Math.floor(sy),y1=Math.min(sh-1,y0+1),fy=sy-y0;
    for(let x=0;x<width;x++){
      const sx=Math.max(0,Math.min(sw-1,(x+.5)*sw/width-.5)),x0=Math.floor(sx),x1=Math.min(sw-1,x0+1),fx=sx-x0;
      out[y*width+x]=Math.round((mask[y0*sw+x0]*(1-fx)+mask[y0*sw+x1]*fx)*(1-fy)+(mask[y1*sw+x0]*(1-fx)+mask[y1*sw+x1]*fx)*fy);
    }
  }
  return out;
}

// Front-propagation inpainting. Only pixels under the cut mask can change.
// This is local interpolation, not a reconstruction of hidden real details.
export function inpaint(rgba,mask,width,height){
  const n=width*height,result=new Uint8ClampedArray(rgba),state=new Uint8Array(n),queue=new Int32Array(n);
  let head=0,tail=0,unknown=0;
  for(let i=0;i<n;i++)if(mask[i]){state[i]=1;unknown++;}
  const enqueue=i=>{if(state[i]===1){state[i]=2;queue[tail++]=i;}};
  for(let i=0;i<n;i++){
    if(state[i]!==1)continue;
    const x=i%width;
    if((x>0&&state[i-1]===0)||(x<width-1&&state[i+1]===0)||(i>=width&&state[i-width]===0)||(i<n-width&&state[i+width]===0))enqueue(i);
  }
  if(unknown&&!tail){result.fill(0);return {rgba:result,complete:false};}
  while(head<tail){
    const i=queue[head++],x=i%width,y=Math.floor(i/width);
    let r=0,g=0,b=0,a=0,sum=0,alphaWeight=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if((!dx&&!dy)||x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue;
      const j=i+dy*width+dx;
      if(state[j]!==0)continue;
      const weight=(dx&&dy)?0.70710678:1,p=j*4,alpha=result[p+3]/255;
      r+=result[p]*weight*alpha;g+=result[p+1]*weight*alpha;b+=result[p+2]*weight*alpha;
      a+=result[p+3]*weight;sum+=weight;alphaWeight+=weight*alpha;
    }
    const p=i*4;
    result[p]=alphaWeight?r/alphaWeight:0;result[p+1]=alphaWeight?g/alphaWeight:0;result[p+2]=alphaWeight?b/alphaWeight:0;
    result[p+3]=sum?a/sum:0;
    state[i]=0;
    if(x>0)enqueue(i-1);if(x<width-1)enqueue(i+1);if(y>0)enqueue(i-width);if(y<height-1)enqueue(i+width);
  }
  return {rgba:result,complete:true};
}

export function extractCut(rgba,width,height,smallMask,sw,sh,{reconstruct=false}={}){
  if(rgba.length!==width*height*4)throw new RangeError('Image invalide');
  const mask=upscaleMask(smallMask,sw,sh,width,height);
  let x0=width,y0=height,x1=-1,y1=-1;
  for(let i=0;i<mask.length;i++)if(mask[i]&&rgba[i*4+3]){
    const x=i%width,y=Math.floor(i/width);
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
  }
  if(x1<0)throw new Error('Aucun pixel visible sélectionné.');
  const w=x1-x0+1,h=y1-y0+1,fragment=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const src=(y+y0)*width+x+x0,p=src*4,d=(y*w+x)*4;
    fragment[d]=rgba[p];fragment[d+1]=rgba[p+1];fragment[d+2]=rgba[p+2];fragment[d+3]=Math.round(rgba[p+3]*mask[src]/255);
  }
  return {x:x0,y:y0,width:w,height:h,fragment,background:reconstruct?inpaint(rgba,mask,width,height):null};
}
