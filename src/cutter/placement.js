import {localMatrix,transformPoint} from '../core/index.js';

// Match the fragment to the source pixel-for-pixel before any manipulation.
export function cutPlacement(clip,asset,crop,first){
  const sx=asset.width/asset.source.width,sy=asset.height/asset.source.height;
  const center={x:(crop.x+crop.width/2)*sx-asset.width/2,y:(crop.y+crop.height/2)*sy-asset.height/2};
  const sourcePoint={x:(first.x-.5)*asset.width,y:(first.y-.5)*asset.height};
  const position=transformPoint(localMatrix(clip.transform,clip.pivot),sourcePoint);
  return {width:crop.width*sx,height:crop.height*sy,
    pivot:{x:sourcePoint.x-center.x,y:sourcePoint.y-center.y},
    transform:{...clip.transform,...position}};
}
