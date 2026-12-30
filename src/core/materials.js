export const MATERIAL_STYLES=Object.freeze(['original','photocopy','cartoon','pop','watercolor','engraving']);
export const DEFAULT_MATERIAL_STYLE=Object.freeze({mode:'original',intensity:1});
export function normalizeMaterialStyle(style){
  return {mode:MATERIAL_STYLES.includes(style?.mode)?style.mode:'original',intensity:Number.isFinite(style?.intensity)?Math.max(0,Math.min(1,style.intensity)):1};
}
// Original silhouettes, normalized to a 100 × 100 viewBox; every subpath is closed.
export const SYMBOLS=Object.freeze([
 {id:'circle',name:'Cercle',path:'M50 4 A46 46 0 1 1 50 96 A46 46 0 1 1 50 4 Z'},
 {id:'square',name:'Carré',path:'M5 5 H95 V95 H5 Z'},
 {id:'heart',name:'Cœur',path:'M50 91 C42 82 5 59 5 30 C5 5 35 1 50 25 C65 1 95 5 95 30 C95 59 58 82 50 91 Z'},
 {id:'bird',name:'Oiseau',path:'M5 60 Q30 16 52 49 Q66 8 96 24 L76 39 Q75 65 51 75 L26 90 L30 72 Z'},
 {id:'leaf',name:'Feuille',path:'M9 91 C4 40 22 7 92 6 C95 60 65 100 19 82 L9 91 Z'},
 {id:'person',name:'Silhouette',path:'M50 3 A13 13 0 1 1 50 29 A13 13 0 1 1 50 3 Z M34 32 H66 L80 60 L69 66 L61 49 L66 96 H54 L50 65 L46 96 H34 L39 49 L31 66 L20 60 Z'},
 {id:'key',name:'Clé',path:'M28 10 A24 24 0 0 1 48 47 L92 91 L83 99 L72 88 L64 96 L55 87 L64 80 L39 55 A24 24 0 1 1 28 10 Z M28 22 A12 12 0 1 0 28 46 A12 12 0 1 0 28 22 Z'},
 {id:'eye',name:'Œil',path:'M3 50 Q50 2 97 50 Q50 98 3 50 Z M50 30 A20 20 0 1 0 50 70 A20 20 0 1 0 50 30 Z'},
 {id:'cloud',name:'Nuage',path:'M26 80 C-3 80 -2 41 22 40 C19 8 57 3 69 29 C97 18 108 57 87 69 Q83 80 66 80 Z'},
 {id:'door',name:'Porte',path:'M17 96 V16 Q17 4 29 4 H71 Q83 4 83 16 V96 Z M69 50 A4 4 0 1 0 69 58 A4 4 0 1 0 69 50 Z'},
 {id:'moon',name:'Lune',path:'M72 4 A46 46 0 1 0 92 78 A42 42 0 0 1 72 4 Z'},
 {id:'star',name:'Étoile',path:'M50 3 L64 34 L98 38 L73 62 L79 96 L50 79 L21 96 L27 62 L2 38 L36 34 Z'},
]);
export const symbolOf=id=>SYMBOLS.find(s=>s.id===id);
export const DEFAULT_SYMBOLS=Object.freeze(SYMBOLS.map(s=>s.id));
export function normalizeSymbols(ids){
  return Array.isArray(ids)?[...new Set(ids.filter(id=>symbolOf(id)))]:[...DEFAULT_SYMBOLS];
}
