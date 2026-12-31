// How big a landed hit should look and sound. It is a place among the
// player's own recent hits with that limb, never a measured force.
const size=30,first=6,share=.2,agree=.4,span=330,faint=.35

const place=(value,values)=>values.reduce((n,x)=>n+(x<value?1:x===value?.5:0),0)/values.length
const middle=list=>list.toSorted((a,b)=>a-b)[list.length>>1]
const average=list=>list.reduce((a,b)=>a+b,0)/list.length

// Arm travel is measured between medians of three camera frames. One bad
// frame anywhere in the path cannot stretch it.
export function punchReadings(e,trail){
 const i=+(e.hand==='right'),path=trail.filter(r=>r.t<=e.measuredAt&&r.t>e.measuredAt-span&&r.arms[i])
 if(e.limit||!(e.visibility>=.5)||path.length<4||path.some((r,k)=>k&&r.t-path[k-1].t>180))return null
 const width=middle(path.map(r=>r.w))
 const travel=point=>{
  const steps=path.slice(2).map((_,k)=>{
   const three=path.slice(k,k+3).map(r=>point(r.arms[i]))
   return {x:middle(three.map(p=>p.x)),y:middle(three.map(p=>p.y))}
  })
  const end=steps.at(-1)
  return Math.max(...steps.map(p=>Math.hypot(end.x-p.x,end.y-p.y)))/width
 }
 const body=e.drive?.motion
 return {wrist:travel(a=>a),elbow:travel(a=>a.e),...(Number.isFinite(body)?{body}:{})}
}

// The guard or a braced opponent takes the shock out of a hit. A hit that
// went towards the drill or did damage never feels like nothing, however
// little of it the camera saw.
export function landing(force,e){
 if(e.damage>0&&e.damage>=e.decision?.opponentHealth)return {level:'huge',power:1}
 if(force.level==='touch'&&(e.drill||e.damage>0))return {level:'solid',power:.5}
 return force.level==='huge'&&(e.blocked||e.braced||e.missed)?{level:'solid',power:.7}:force
}

export class Impacts{
 constructor(){this.recent={}}
 places(readings,rows){
  return Object.keys(readings).flatMap(key=>{
   const known=rows.map(r=>r[key]).filter(Number.isFinite)
   return known.length>=first?[place(readings[key],known)]:[]
  })
 }
 land(limb,e,readings){
  const idle=!e.drill&&!(e.damage>0)
  return landing(this.rate(limb,readings,{light:idle||e.decision.intensity<faint}),e)
 }
 rate(limb,readings,{light=false}={}){
  const rows=this.recent[limb]??=[]
  const places=readings?this.places(readings,rows):[]
  const standing=places.length?average(places):.5
  // Every reading has to agree, so a single tracking jump is never enough.
  const agreed=places.length>1&&places.every(p=>p>=agree)
  const better=agreed?rows.filter(r=>average(this.places(r,rows))>=standing).length:Infinity
  const huge=!light&&better<Math.floor(share*(rows.length+1))
  if(readings){
   rows.push(readings)
   if(rows.length>size)rows.shift()
  }
  if(light)return {level:'touch',power:.1}
  return huge?{level:'huge',power:1}:{level:'solid',power:.5+.3*standing}
 }
}
