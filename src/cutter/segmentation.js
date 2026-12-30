// Cut Facilitator: suppress local texture noise without crossing strong
// color/alpha boundaries. The artist's original pixels are untouched.
export function facilitate(rgba,width,height){
  const out=new Uint8ClampedArray(rgba.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const p=(y*width+x)*4;
    let r=0,g=0,b=0,a=0,sum=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue;
      const q=((y+dy)*width+x+dx)*4;
      const distance=(rgba[p]-rgba[q])**2+(rgba[p+1]-rgba[q+1])**2+(rgba[p+2]-rgba[q+2])**2+2*(rgba[p+3]-rgba[q+3])**2;
      if(distance>1800)continue;
      const weight=(dx||dy)?1:3;
      r+=rgba[q]*weight;g+=rgba[q+1]*weight;b+=rgba[q+2]*weight;a+=rgba[q+3]*weight;sum+=weight;
    }
    out[p]=r/sum;out[p+1]=g/sum;out[p+2]=b/sum;out[p+3]=a/sum;
  }
  return out;
}

// Small, deterministic SLIC-style segmentation in RGBA + spatial coordinates.
// Runs on a reduced image; the original preview raster is never modified.
export function segmentImage(rgba,width,height,{step=12,compactness=14,iterations=4}={}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||rgba.length!==width*height*4)throw new RangeError('Image invalide');
  rgba=facilitate(rgba,width,height);
  step=Math.max(2,Math.round(step));
  const n=width*height,labels=new Int32Array(n),distance=new Float32Array(n);
  const centers=[];
  for(let y=Math.min(height-1,Math.floor(step/2));y<height;y+=step){
    for(let x=Math.min(width-1,Math.floor(step/2));x<width;x+=step){
      const p=(y*width+x)*4;
      centers.push([x,y,rgba[p],rgba[p+1],rgba[p+2],rgba[p+3]]);
    }
  }
  const spatial=(compactness/step)**2;
  for(let t=0;t<iterations;t++){
    labels.fill(-1);distance.fill(Infinity);
    for(let k=0;k<centers.length;k++){
      const [cx,cy,r,g,b,a]=centers[k];
      const minX=Math.max(0,Math.floor(cx-2*step)),maxX=Math.min(width-1,Math.ceil(cx+2*step));
      const minY=Math.max(0,Math.floor(cy-2*step)),maxY=Math.min(height-1,Math.ceil(cy+2*step));
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const i=y*width+x,p=i*4;
        const d=(rgba[p]-r)**2+(rgba[p+1]-g)**2+(rgba[p+2]-b)**2+2*(rgba[p+3]-a)**2+spatial*((x-cx)**2+(y-cy)**2);
        if(d<distance[i]){distance[i]=d;labels[i]=k;}
      }
    }
    const sums=centers.map(()=>new Float64Array(7));
    for(let i=0;i<n;i++){
      // Defensive fallback for pixels skipped by moving local windows.
      if(labels[i]<0){
        let best=Infinity;
        for(let k=0;k<centers.length;k++){const [x,y]=centers[k],d=(i%width-x)**2+(Math.floor(i/width)-y)**2;if(d<best){best=d;labels[i]=k;}}
      }
      const s=sums[labels[i]],p=i*4;
      s[0]+=i%width;s[1]+=Math.floor(i/width);
      for(let c=0;c<4;c++)s[c+2]+=rgba[p+c];
      s[6]++;
    }
    for(let k=0;k<centers.length;k++)if(sums[k][6])centers[k]=Array.from(sums[k].slice(0,6),v=>v/sums[k][6]);
  }
  // Split disconnected parts of a cluster so magnetic growth follows surfaces.
  const connected=new Int32Array(n);connected.fill(-1);
  const queue=new Int32Array(n),sizes=[],sums=[];
  for(let i=0;i<n;i++){
    if(connected[i]>=0)continue;
    const label=labels[i],id=sizes.length;
    let tail=1,head=0;queue[0]=i;connected[i]=id;
    const sum=[0,0,0,0];
    const add=j=>{if(connected[j]<0&&labels[j]===label){connected[j]=id;queue[tail++]=j;}};
    while(head<tail){
      const j=queue[head++],x=j%width;
      for(let c=0;c<4;c++)sum[c]+=rgba[j*4+c];
      if(x>0)add(j-1);if(x<width-1)add(j+1);if(j>=width)add(j-width);if(j<n-width)add(j+width);
    }
    sizes.push(tail);sums.push(...sum.map(v=>v/tail));
  }
  const links=Array.from({length:sizes.length},()=>new Set());
  const link=(a,b)=>{if(a!==b){links[a].add(b);links[b].add(a);}};
  for(let i=0;i<n;i++){
    if(i%width<width-1)link(connected[i],connected[i+1]);
    if(i<n-width)link(connected[i],connected[i+width]);
  }
  return {width,height,labels:connected,sizes:Uint32Array.from(sizes),means:Float32Array.from(sums),adjacency:links.map(s=>[...s])};
}

// Points are in analysis-pixel coordinates. Connect samples to prevent holes.
export function paintStroke(mask,width,height,points,radius,value=255){
  radius=Math.max(.5,radius);
  const disk=(cx,cy)=>{
    const x0=Math.max(0,Math.floor(cx-radius)),x1=Math.min(width-1,Math.ceil(cx+radius));
    const y0=Math.max(0,Math.floor(cy-radius)),y1=Math.min(height-1,Math.ceil(cy+radius));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if((x-cx)**2+(y-cy)**2<=radius**2)mask[y*width+x]=value;
  };
  if(!points.length)return mask;
  disk(points[0].x,points[0].y);
  for(let k=1;k<points.length;k++){
    const a=points[k-1],b=points[k],length=Math.hypot(b.x-a.x,b.y-a.y);
    const count=Math.max(1,Math.ceil(length/Math.max(1,radius*.45)));
    for(let j=1;j<=count;j++)disk(a.x+(b.x-a.x)*j/count,a.y+(b.y-a.y)*j/count);
  }
  return mask;
}

function colorDistance(means,a,b){
  const i=a*4,j=b*4;
  return Math.sqrt((means[i]-means[j])**2+(means[i+1]-means[j+1])**2+(means[i+2]-means[j+2])**2+2*(means[i+3]-means[j+3])**2);
}

export function selectMask(seg,brush,magnetism=45){
  const {labels,sizes,means,adjacency}=seg;
  if(brush.length!==labels.length)throw new RangeError('Masque invalide');
  if(magnetism<=0)return brush.slice();
  const hits=new Uint32Array(sizes.length),selected=new Uint8Array(sizes.length),anchor=new Int32Array(sizes.length);
  const queue=[];
  for(let i=0;i<labels.length;i++)if(brush[i])hits[labels[i]]++;
  for(let k=0;k<hits.length;k++){
    if(hits[k]>=Math.max(1,Math.min(8,Math.ceil(sizes[k]*.10)))){
      selected[k]=1;anchor[k]=k;queue.push(k);
    }
  }
  if(!queue.length){
    let best=-1;
    for(let k=0;k<hits.length;k++)if(hits[k]&&(best<0||hits[k]>hits[best]))best=k;
    if(best>=0){selected[best]=1;anchor[best]=best;queue.push(best);}
  }
  // Seed-relative color constraint prevents a chain of small differences from
  // drifting into unrelated surfaces. Alpha is included in every comparison.
  const tolerance=5+Math.max(0,Math.min(100,magnetism))*0.65;
  for(let head=0;head<queue.length;head++){
    const current=queue[head],seed=anchor[current];
    for(const next of adjacency[current]){
      if(selected[next])continue;
      if(colorDistance(means,current,next)<=tolerance&&colorDistance(means,seed,next)<=tolerance*1.25){
        selected[next]=1;anchor[next]=seed;queue.push(next);
      }
    }
  }
  const mask=new Uint8Array(labels.length);
  for(let i=0;i<labels.length;i++)mask[i]=selected[labels[i]]||brush[i]?255:0;
  return mask;
}
