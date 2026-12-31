// The shield on the belly of the man with the pads. When he asks for a kick he drops
// it below them and in front, where they cannot hide it. Only a foot can hit it.
const WORN=634,LOW=726
export function shieldAt(down,s,cy,[dx,dy]){
 const k=Math.max(0,Math.min(1,+down||0)),mix=(a,b)=>a+(b-a)*k
 return {id:'shield',x:s*dx*(1-k),y:cy+s*mix(WORN+dy,LOW),rx:s*mix(122,132),ry:s*mix(74,86),down:k}
}
