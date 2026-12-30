import {normalizeMaterialStyle} from '../core/materials.js';
const clamp=v=>Math.max(0,Math.min(255,v));
const lum=(r,g,b)=>.299*r+.587*g+.114*b;
const grain=(x,y)=>(((Math.imul(x+17,374761393)^Math.imul(y+31,668265263))>>>0)%255)/255-.5;
const quant=(v,steps)=>Math.round(v/255*(steps-1))*255/(steps-1);
const POP=[[26,29,53],[230,51,78],[255,196,48],[38,177,183],[247,235,208],[88,62,151]];
function nearest(r,g,b){
  let best=POP[0],distance=Infinity;
  for(const color of POP){const d=(r-color[0])**2+(g-color[1])**2+(b-color[2])**2;if(d<distance){distance=d;best=color;}}
  return best;
}
// Pure pixel kernel: preserve every alpha byte and never mutate the original.
// The compact shared neighborhood gives structure to edges, ink and grain.
export function stylePixels(input,w,h,style){
  const {mode,intensity}=normalizeMaterialStyle(style),out=new Uint8ClampedArray(input);
  if(mode==='original'||!intensity)return out;
  const n=w*h,l=new Float32Array(n),popCache=mode==='pop'?new Uint8Array(4096):null;
  for(let i=0;i<n;i++)l[i]=lum(input[i*4],input[i*4+1],input[i*4+2]);
  const index=(x,y)=>Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x));
  const cell=Math.max(2,Math.round(Math.max(w,h)/145));
  const blend=(orig,next)=>orig+(next-orig)*intensity;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,p=i*4;if(!input[p+3])continue;
    const r=input[p],g=input[p+1],b=input[p+2],gray=l[i];
    const edge=Math.abs(l[index(x+1,y)]-l[index(x-1,y)])+Math.abs(l[index(x,y+1)]-l[index(x,y-1)]);
    let rr,gg,bb;
    if(mode==='photocopy'){
      rr=clamp((gray-124)*2.8+128+grain(x,y)*37);gg=rr*.98;bb=rr*.94;
    }else if(mode==='cartoon'){
      const shade=edge>42?.28:1;let ar=0,ag=0,ab=0,count=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const j=index(x+dx,y+dy)*4;if(input[j+3]&&Math.abs(l[j/4]-gray)<55){ar+=input[j];ag+=input[j+1];ab+=input[j+2];count++;}
      }
      const c=Math.max(1,count);rr=quant(ar/c,6)*shade;gg=quant(ag/c,6)*shade;bb=quant(ab/c,6)*shade;
    }else if(mode==='pop'){
      const key=(r>>4)*256+(g>>4)*16+(b>>4);
      let colorIndex=popCache[key];
      if(!colorIndex){colorIndex=POP.indexOf(nearest((r&240)+8,(g&240)+8,(b&240)+8))+1;popCache[key]=colorIndex;}
      const color=POP[colorIndex-1],px=(x%cell)/cell-.5,py=(y%cell)/cell-.5,radius=(1-gray/255)*.45,shade=edge>75?.5:px*px+py*py<radius*radius?.76:1;
      rr=color[0]*shade;gg=color[1]*shade;bb=color[2]*shade;
    }else if(mode==='watercolor'){
      let ar=r,ag=g,ab=b,count=1;
      for(let k=0;k<4;k++){
        const j=index(x+(k===0?-2:k===1?2:0),y+(k===2?-2:k===3?2:0))*4;
        if(input[j+3]){ar+=input[j];ag+=input[j+1];ab+=input[j+2];count++;}
      }
      const texture=grain(x,y)*17-edge*.08;
      rr=quant(ar/count,9)*.74+251*.26+texture;gg=quant(ag/count,9)*.74+247*.26+texture;bb=quant(ab/count,9)*.74+233*.26+texture;
    }else{
      const hatch=((x+y)%cell<Math.max(1,cell*.24)&&gray<180)||((x-y+2*h*cell)%cell<1&&gray<85);
      rr=hatch||edge>42?38+gray*.19:222+gray*.10+grain(x,y)*12;gg=rr*.96;bb=rr*.87;
    }
    out[p]=blend(r,rr);out[p+1]=blend(g,gg);out[p+2]=blend(b,bb);
  }
  return out;
}
export function styledCanvas(source,style,maxEdge=1600){
  const scale=Math.min(1,maxEdge/Math.max(source.width,source.height)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(source.width*scale));c.height=Math.max(1,Math.round(source.height*scale));
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(source,0,0,c.width,c.height);
  const image=g.getImageData(0,0,c.width,c.height);image.data.set(stylePixels(image.data,c.width,c.height,style));g.putImageData(image,0,0);return c;
}
