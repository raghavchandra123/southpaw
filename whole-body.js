import {Hands} from './current.js?v=60'
import {KickDetector} from './kicks.js?v=60'
const LOOK=250,GONE=900,LONG=1500,SOON=100,SETTLE=250,ARMS=500,UNSURE=400,LENT=1500,LEAN=.6,UPRIGHT=.3,STEADY=700,NEAR=.6
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))

// Every step lifts a foot, so until a kick is known only the guard is helped. A kick
// leans and dips the whole body. While it lasts, the lean from before it stands in,
// and the lean and the dip it leaves behind are not his until he has been upright.
// footUp is how long ago a foot left the floor, until he stands again, and kicking
// the same for a kick, while it is in the air.
export class Steady{
 constructor(){this.clear()}
 clear(){this.past=[];this.foot=null;this.kept=null;this.lent=null;this.out={lean:null,duck:null};this.seen=[-Infinity,-Infinity]}
 hold(pose,legs,t){
  const foot=this.step(legs,t),up=foot&&foot.down===null,kicking=up&&foot.kicked
  const got={...(up||foot&&this.coming(foot,pose,t)?{footUp:t-foot.since}:{}),...(kicking?{kicking:t-foot.since}:{})}
  if(!pose.ready)return {...pose,...got}
  this.out.lean=Math.abs(pose.lean)<LEAN?null:this.out.lean??t
  this.out.duck=pose.duck?this.out.duck??t:null
  const before=foot&&(this.past.findLast(r=>r.t<=foot.since-LOOK)??this.past[0])
  if(kicking&&!this.kept&&!foot.free)this.kept={lean:clamp(before?.lean??0,-UPRIGHT,UPRIGHT),duck:false}
  if(this.kept&&(!up||t-foot.since>LONG)){
   const his=k=>this.out[k]===null||!up&&this.out[k]>=foot.down+SOON
   for(const k of ['lean','duck'])if(his(k))delete this.kept[k]
   if(!Object.keys(this.kept).length){this.kept=null;foot.free=true}
  }
  const steady={...pose,...this.kept,...got,guard:this.arms(pose.guard,foot,t)}
  if(up)steady.framing=undefined
  if(kicking)steady.valid=true
  const {lean,guard}=steady
  this.past.push({t,lean,guard})
  while(t-this.past[0].t>1000)this.past.shift()
  return steady
 }
 step({ready,events,chamber,landedAt},t){
  const kick=events.find(e=>e.type==='kick'),since=chamber?.since??kick?.liftedAt
  if(since!=null){
   if(this.foot?.since!==since)this.foot={since,kicked:false,down:null}
   this.foot.up=t;this.foot.kicked||=!!(kick||chamber?.kicked)
  }else if(this.foot?.down===null){
   if(landedAt>=this.foot.since)this.foot.down=landedAt
   else if(ready)this.foot.down=t
   else if(t-this.foot.up>GONE)this.foot.down=this.foot.up
  }
  return this.foot
 }
 // He comes back to his stance, sometimes from having turned round.
 coming(foot,pose,t){
  const since=t-foot.down
  foot.home||=since>=SETTLE&&pose.ready&&Math.abs(pose.lean)<LEAN&&!pose.duck||since>GONE
  return !foot.home
 }
 // His arms swing during a kick. A hand that was up is taken to be up still, but only
 // for as long as a kick lasts after it was last seen there.
 arms(guard,foot,t){
  guard.forEach((g,i)=>{if(g)this.seen[i]=t})
  const swinging=foot&&(foot.down===null?foot.kicked||t-foot.since<=UNSURE:foot.kicked&&t-foot.down<ARMS)
  if(!swinging){this.lent=null;return guard}
  this.lent??=[0,1].map(i=>this.past.some(r=>r.t>=foot.since-LOOK&&r.guard[i]))
  this.lent=this.lent.map((v,i)=>guard[i]||v&&t-this.seen[i]<=LENT)
  return [...this.lent]
 }
}
// Nobody is asked to kick with his feet at the edge of the true picture, or
// with the camera within reach of his foot. How near he is does not depend on the
// lens, so his height is measured in the detector's own view.
export function roomToKick({p,edges:[left,right,top,bottom]=[0,1,0,1]}){
 if(![0,23,24,27,28,31,32].every(i=>Number.isFinite(p?.[i]?.[1])))return false
 const x=v=>(v-left)/(right-left),y=v=>(v-top)/(bottom-top),hip=x((p[23][0]+p[24][0])/2)
 const tall=Math.max(p[27][1],p[28][1])-p[0][1]
 return [27,28].every(i=>p[i][3]>=.5)&&Math.max(y(p[31][1]),y(p[32][1]))<=.96&&y(p[0][1])>=.05&&hip>=.15&&hip<=.85&&tall<=NEAR
}
export class WholeBody extends Hands{
 constructor(...args){
  super(...args)
  this.kicks=new KickDetector();this.steady=new Steady();this.kicking=false;this.asked=false;this.roomFrom=null
 }
 watchLegs(on){
  this.kicking=on;this.legs=null
  this.kicks.reset();this.steady.clear();this.roomFrom=null
 }
 update(frame){
  if(!this.kicking)return super.update(frame)
  // The hand detector starts afresh for reasons of its own, some of them in the
  // middle of a kick. The legs start afresh only with a new picture.
  if(frame.streamId!==this.stream||frame.t<this.at)this.watchLegs(true)
  this.stream=frame.streamId;this.at=frame.t
  const legs=this.legs=this.kicks.update(frame,{expected:this.asked}),{t}=frame
  const pose=this.steady.hold(super.update(frame),legs,t)
  if(!legs.chamber)this.roomFrom=legs.ready&&roomToKick(frame)?this.roomFrom??t:null
  return {...pose,legs:{...legs,expected:this.asked,room:this.roomFrom!=null&&t-this.roomFrom>=STEADY}}
 }
}
