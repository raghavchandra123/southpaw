// Minimum lengths were chosen for a player whose trunk is about .24 of the
// picture's shorter side. Shrink them for a smaller, more distant body. Down
// to a trunk of .18, which covers bending at that distance, they stay as chosen.
export function sizeOf(f){
 const p=f?.p,k=f?.aspect??1
 if(!(k>0)||![11,12,23,24].every(i=>Number.isFinite(p?.[i]?.[0])&&Number.isFinite(p[i][1])))return 1
 const trunk=Math.hypot(p[11][0]+p[12][0]-p[23][0]-p[24][0],(p[11][1]+p[12][1]-p[23][1]-p[24][1])/k)/2*Math.max(1,k)
 return Math.min(1,Math.max(.1,trunk/.24,(trunk-.06)/.12))
}
export const least=(length,row)=>length*(row.size??1)
