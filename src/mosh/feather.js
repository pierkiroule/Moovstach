// Alpha-only periphery work: the original RGB and alpha remain untouched.
// A two-pass chamfer gives a cheap distance field on a small mask.
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const DIAG=Math.SQRT2;

function chamfer(seed,width,height){
  const d=Float32Array.from(seed);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x;
    if(x)d[i]=Math.min(d[i],d[i-1]+1);
    if(y){d[i]=Math.min(d[i],d[i-width]+1);
      if(x)d[i]=Math.min(d[i],d[i-width-1]+DIAG);
      if(x+1<width)d[i]=Math.min(d[i],d[i-width+1]+DIAG);
    }
  }
  for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){
    const i=y*width+x;
    if(x+1<width)d[i]=Math.min(d[i],d[i+1]+1);
    if(y+1<height){d[i]=Math.min(d[i],d[i+width]+1);
      if(x)d[i]=Math.min(d[i],d[i+width-1]+DIAG);
      if(x+1<width)d[i]=Math.min(d[i],d[i+width+1]+DIAG);
    }
  }
  return d;
}

export function featherMask(alpha,width,height,{outer=.14,inner=.055}={}){
  if(alpha.length!==width*height||width<1||height<1)throw new RangeError('Masque invalide.');
  const seed=new Float32Array(alpha.length);
  for(let i=0;i<alpha.length;i++)seed[i]=alpha[i]<16?0:1e6;
  const d=chamfer(seed,width,height);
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

// Two-sided field around the same alpha: R holds the inward depth, G the
// outward reach of the surrounding photograph. The shader turns them into an
// irregular porous border and a particulate halo, so an approximate cut still
// dissolves organically instead of showing a uniform blur.
export function matterField(alpha,width,height,{inner=.055,outer=.14,band=.1}={}){
  if(alpha.length!==width*height||width<1||height<1)throw new RangeError('Masque invalide.');
  const n=alpha.length,insideSeed=new Float32Array(n),outsideSeed=new Float32Array(n);
  for(let i=0;i<n;i++){
    const opaque=alpha[i]>=16;
    insideSeed[i]=opaque?1e6:0;
    outsideSeed[i]=opaque?0:1e6;
  }
  const insideRaw=chamfer(insideSeed,width,height),outsideRaw=chamfer(outsideSeed,width,height);
  const short=Math.min(width,height);
  const innerRadius=Math.max(.5,short*inner),borderRadius=Math.max(.5,short*outer),bandRadius=Math.max(.5,short*band);
  const inside=new Uint8Array(n),outside=new Uint8Array(n);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,edge=Math.min(x+.5,y+.5,width-x-.5,height-y-.5);
    inside[i]=Math.round(255*Math.min(1,insideRaw[i]/innerRadius,edge/borderRadius));
    outside[i]=Math.round(255*Math.min(1,outsideRaw[i]/bandRadius));
  }
  return {inside,outside,width,height};
}
