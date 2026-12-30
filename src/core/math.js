// Canvas-compatible affine matrices: [a,b,c,d,e,f].
export const identity = () => [1, 0, 0, 1, 0, 0];
export const wrap = (value, period = 1) => ((value % period) + period) % period;

export function multiply([a,b,c,d,e,f], [g,h,i,j,k,l]) {
  return [a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*l+e, b*k+d*l+f];
}

export function transformPoint([a,b,c,d,e,f], {x,y}) {
  return {x:a*x+c*y+e, y:b*x+d*y+f};
}

export function localMatrix({x,y,rotation,scaleX,scaleY}, pivot) {
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const a = cos*scaleX, b = sin*scaleX, c = -sin*scaleY, d = cos*scaleY;
  return [a,b,c,d,x-a*pivot.x-c*pivot.y,y-b*pivot.x-d*pivot.y];
}

// Affine inverse; throws on degenerate matrices so a mask can never be
// projected into a flat space.
export function invertMatrix([a,b,c,d,e,f]) {
  const det = a*d - b*c;
  if (!det || !Number.isFinite(det)) throw new RangeError('Singular matrix');
  const k = 1/det;
  return [d*k, -b*k, -c*k, a*k, (c*f - d*e)*k, (b*e - a*f)*k];
}
