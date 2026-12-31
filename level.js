// How far the phone's camera looks up, from gravity. Android reports +z when
// the screen faces up. The front camera looks out along +z, the rear along -z.
const gravity=9.81,span=900,moved=.026
const quantile=(v,p)=>v[Math.floor((v.length-1)*p)]
export class Level{
 constructor({target=globalThis,front=true,now=()=>performance.now(),onChange=()=>{}}={}){
  Object.assign(this,{target,now,onChange,sign:front?1:-1,tilt:null,samples:[]})
  this.read=e=>this.add(e.accelerationIncludingGravity)
 }
 start(){this.target.addEventListener('devicemotion',this.read)}
 stop(){this.target.removeEventListener('devicemotion',this.read)}
 add(g){
  if(![g?.x,g?.y,g?.z].every(Number.isFinite))return
  const t=this.now(),list=this.samples
  list.push({t,angle:Math.atan2(this.sign*g.z,Math.hypot(g.x,g.y)),force:Math.hypot(g.x,g.y,g.z)})
  while(t-list[0].t>span+200)list.shift()
  if(list.length<12||t-list[0].t<span)return
  const angles=list.map(s=>s.angle).sort((a,b)=>a-b),forces=list.map(s=>s.force).sort((a,b)=>a-b)
  if(quantile(angles,.9)-quantile(angles,.1)>.035||Math.abs(quantile(forces,.5)-gravity)>.7)return
  const next=Math.round(quantile(angles,.5)*1e4)/1e4
  if(this.tilt!==null&&Math.abs(next-this.tilt)<moved)return
  this.tilt=next
  this.onChange(next)
 }
}
export const usableTilt=v=>Number.isFinite(v)&&Math.abs(v)<1.5
// Measured focal length of the Pixel stream, as a share of its long side.
const focal=.695
export function steepness(tilt,row,aspect){
 const elevation=tilt+Math.atan((.5-row)/(focal*Math.max(1,aspect)))
 return Math.max(0,Math.min(1,1.65*Math.sin(elevation)))
}
