// Display-only inward feather: the original RGB and alpha remain untouched.
// Distances use a two-pass chamfer approximation in a small alpha map.
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function featherMask(alpha,width,height,{outer=.14,inner=.055}={}){
  if(alpha.length!==width*height||width<1||height<1)throw new RangeError('Masque invalide.');
  const d=new Float32Array(alpha.length),diag=Math.SQRT2;
  for(let i=0;i<d.length;i++)d[i]=alpha[i]<16?0:1e6;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x;
    if(x)d[i]=Math.min(d[i],d[i-1]+1);
    if(y){d[i]=Math.min(d[i],d[i-width]+1);
      if(x)d[i]=Math.min(d[i],d[i-width-1]+diag);
      if(x+1<width)d[i]=Math.min(d[i],d[i-width+1]+diag);
    }
  }
  for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){
    const i=y*width+x;
    if(x+1<width)d[i]=Math.min(d[i],d[i+1]+1);
    if(y+1<height){d[i]=Math.min(d[i],d[i+width]+1);
      if(x)d[i]=Math.min(d[i],d[i+width-1]+diag);
      if(x+1<width)d[i]=Math.min(d[i],d[i+width+1]+diag);
    }
  }
  const short=Math.min(width,height),a=Math.max(.5,short*outer),b=Math.max(.5,short*inner);
  const out=new Uint8Array(d.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,edge=Math.min(x+.5,y+.5,width-x-.5,height-y-.5);
    // Keep fine fragments visible: a restrained interior contour fade
    // and a wider rectangular border on photos.
    out[i]=Math.round(255*Math.min(smooth(edge/a),smooth(d[i]/b)));
  }
  return out;
}
