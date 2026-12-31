// Kicks from the pose stream. Lengths are in leg lengths: hip line to the
// planted ankle. A foot counts as lifted only if it is above its own resting
// place and also above the other foot, so stepping in, jumping and a back foot
// that already sits higher in the picture stay quiet.
// The tracker mixes up the legs for a few frames near the top of many kicks, so
// the kicking foot has landed only when it came down while the other foot was low
// and has stayed down for DOWN ms.
const names=['left','right'],SEEN=.3,DOWN=80
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const middle=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]}
// Nothing asked: only a clear lift counts. In a drill a raised knee or a fast low
// sweep of the foot counts as well.
export const strict=Object.freeze({foot:.3,knee:.2,total:.7,bent:Infinity,swing:Infinity,whip:Infinity,speed:1.5})
export const eager=Object.freeze({foot:.16,knee:.1,total:.5,bent:.42,swing:.4,whip:4.5,speed:1})
// Shares of standing height: hips are near .5, shoulders near .82.
export const bands=Object.freeze({low:.48,head:.77})

// How far the higher of foot and knee is above the hips in the 3D landmarks. The
// picture alone calls every kick high when the camera lies on the floor.
function upright(world){
 if(![23,24,25,26,27,28].every(i=>Number.isFinite(world?.[i]?.[1])))return null
 const hip=(world[23][1]+world[24][1])/2
 return {leg:Math.max(world[27][1],world[28][1])-hip,top:hip-Math.min(...[25,26,27,28].map(i=>world[i][1]))}
}
function read({t,p,world,aspect=1,edges:[,,top,bottom]=[0,1,0,1]}){
 if(!Number.isFinite(t)||!(aspect>0&&aspect<6)||!Array.isArray(p))return null
 if(![11,12,23,24,25,26,27,28].every(i=>Number.isFinite(p[i]?.[0])&&Number.isFinite(p[i][1])))return null
 const at=i=>({x:p[i][0],y:p[i][1]/aspect,v:p[i][3]??1})
 if([11,12,23,24].some(i=>at(i).v<.4))return null
 const mid=(a,b)=>({x:(at(a).x+at(b).x)/2,y:(at(a).y+at(b).y)/2})
 const hip=mid(23,24),chest=mid(11,12),legs=[0,1].map(i=>({ankle:at(27+i),knee:at(25+i)}))
 const floor=Math.max(legs[0].ankle.y,legs[1].ankle.y),length=floor-hip.y
 if(!(length>.02))return null
 return {t,hip,legs,floor,length,real:upright(world),torso:hip.y-chest.y,
  shoulders:Math.hypot(at(11).x-at(12).x,at(11).y-at(12).y),
  seen:legs.map((l,i)=>l.ankle.v>=SEEN&&l.knee.v>=SEEN&&(p[27+i][1]-top)/(bottom-top)<1.1)}
}

export class KickDetector{
 constructor(options={}){this.strict={...strict,...options.strict};this.eager={...eager,...options.eager};this.bands={...bands,...options.bands};this.reset()}
 reset(){this.sizes=[];this.count=0;this.clear()}
 clear(){this.rest=[[],[]];this.trail=[];this.lift=null;this.last=null;this.firedAt=-Infinity;this.landedAt=null}
 update(frame,{expected=false}={}){
  const out={ready:false,events:[],chamber:null,landedAt:this.landedAt},{t}=frame
  if(!Number.isFinite(t)||t===this.last)return out
  if(this.last!=null&&t<this.last)this.clear()
  if(this.last!=null&&t-this.last>400){this.settle(out);this.trail=[];this.lift=null}
  this.last=t
  const f=read(frame)
  if(!f){if(this.lift)Object.assign(this.lift,{path:[],homeAt:null});return out}
  this.measure(f)
  if(this.sizes.length<6)return out
  out.ready=f.known&&(f.seen[0]||f.seen[1])
  const before=this.trail.at(-1)
  if(before&&Math.hypot(f.hip.x-before.hip.x,f.hip.y-before.hip.y)/f.size>.006*(t-before.t)){this.settle(out);this.trail=[f];this.lift=null;return out}
  const past=this.trail.findLast(r=>t-r.t>=45)??before
  f.speed=f.legs.map((l,i)=>past?Math.hypot(l.ankle.x-past.legs[i].ankle.x,l.ankle.y-past.legs[i].ankle.y)/f.size/((t-past.t)/1000):0)
  this.trail.push(f)
  while(t-this.trail[0].t>1500)this.trail.shift()
  if(f.known)this.follow(f,expected,out)
  const k=f.known&&this.lift
  if(k?.shown)out.chamber={leg:names[k.side],since:k.start.t,kicked:!!k.event,foot:k.foot,knee:k.knee}
  out.landedAt=this.landedAt
  return out
 }
 // Body size and resting feet come from standing frames only, so a leg in the
 // air never becomes the new normal.
 measure(f){
  const {t,legs,hip,floor,length}=f
  const standing=Math.abs(legs[0].ankle.y-legs[1].ankle.y)<.16*length&&Math.min(legs[0].knee.y,legs[1].knee.y)-hip.y>.32*length
  if(standing&&f.seen[0]&&f.seen[1]&&f.torso>.25*length)this.sizes.push({t,length,shoulders:f.shoulders,leg:f.real?.leg})
  while(this.sizes.length>6&&t-this.sizes[0].t>4000)this.sizes.shift()
  f.size=this.sizes.length?middle(this.sizes.map(s=>s.length)):length
  const gap=legs.map(l=>(floor-l.ankle.y)/f.size),settled=this.rest.map(r=>r.filter(s=>t-s.t>150))
  f.known=settled.every(r=>r.length>2)
  if(f.known){
   f.above=[0,0];f.foot=[0,0];f.knee=[0,0];f.home=[0,0]
   for(const i of [0,1]){
    const usual=k=>middle(settled[i].map(s=>s[k])),{ankle,knee}=legs[i]
    f.above[i]=gap[i]-Math.min(.35,usual('gap'))
    f.foot[i]=Math.min(f.above[i],(usual('ankle')-ankle.y)/f.size)
    f.knee[i]=Math.min(usual('knee')-knee.y,usual('drop')-(knee.y-hip.y))/f.size
    f.home[i]=usual('hip')
   }
  }
  if(Math.max(...gap)<.4&&f.seen[0]&&f.seen[1])for(const i of [0,1])
   this.rest[i].push({t,ankle:legs[i].ankle.y,knee:legs[i].knee.y,drop:legs[i].knee.y-hip.y,gap:gap[i],hip:hip.x})
  for(const r of this.rest)while(r.length&&t-r[0].t>1700)r.shift()
 }
 follow(f,expected,out){
  const {t}=f,i=f.foot[1]>f.foot[0]?1:0,foot=f.foot[i],knee=f.knee[i],above=f.above[i]
  const steady=f.seen[i]&&f.torso>.2*f.size&&f.length>.5*f.size&&f.length<1.5*f.size
  if(!this.lift){
   if(!(Math.max(foot,.7*above,.6*knee)>=.15&&steady&&t-this.firedAt>220))return
   const start=this.trail.findLast(r=>r.known&&Math.max(...r.foot)<.08)??this.trail[0]
   this.lift={start,votes:[0,0],path:[],dip:null,homeAt:null,seen:0,over:0,fast:0,swing:0,peak:-1,high:null,side:i}
  }
  const k=this.lift
  // The leg that left the floor first owns the kick, whatever the tracker does later.
  k.votes[i]+=k.seen?k.seen<4?2:.4:3
  k.side=k.votes[1]>k.votes[0]?1:0
  k.seen++;k.foot=foot;k.knee=knee
  k.fast=Math.max(k.fast,Math.min(14,f.speed[i]))
  k.swing=Math.max(k.swing,Math.abs(f.legs[i].ankle.x-k.start.legs[k.side].ankle.x)/f.size)
  k.shown||=foot>.3||foot>.2&&knee>.1
  if(f.real)k.high=Math.max(k.high??-1,f.real.top)
  const height=Math.max(foot,Math.min(1,knee))
  if(height>k.peak){k.peak=height;k.top={t,foot,knee,ankle:f.legs[i].ankle,home:f.home[i]};k.path=[]}
  // The path is the latest stretch spent within .35 of its lowest point.
  k.path.splice(0,k.path.findLastIndex(p=>p.height>height+.35)+1)
  const low=Math.min(...k.path.map(p=>p.height))
  if(height>low+.35){if(low<.5*k.peak&&t-k.path[0].t>=DOWN)k.dip=low;k.path=[]}
  k.path.push({t,height})
  if(!k.event&&steady){
   const want=expected?this.eager:this.strict
   const lifted=foot>=want.foot&&knee>=want.knee&&foot+Math.min(knee,.8)>=want.total
   if(lifted||knee>=want.bent||above>=.2&&knee>=-.05&&k.swing>=want.swing&&k.fast>=want.whip){k.over++;k.overAt??=t}
   if(k.over>1&&t-k.overAt>=25&&k.fast>=want.speed&&t-k.start.t<=1500){
    this.firedAt=t
    k.event={type:'kick',id:++this.count,leg:names[k.side],at:t,measuredAt:t,liftedAt:k.start.t,expected:!!expected}
    out.events.push({...k.event,...this.shape(k),settled:false})
   }
  }
  if(k.event&&!k.settled&&(t-k.event.at>=280||t>k.top.t&&height<.85*k.peak))this.settle(out)
  const home=k.event&&f.foot[k.side]<.12&&f.knee[k.side]<.2
  k.homeAt=home?k.homeAt??(height<.4?t:null):null
  const again=k.event&&t-k.event.at>380&&k.dip!=null&&height>k.dip+.5
  const landed=k.event?t-k.event.at>200&&k.homeAt!=null&&t-k.homeAt>=DOWN:foot<.12&&above<.16&&knee<.2
  if(again||landed){
   this.settle(out)
   if(k.event)this.landedAt=k.homeAt??t
   this.lift=null
  }
 }
 settle(out){
  const k=this.lift
  if(!k?.event||k.settled)return
  k.settled=true
  out.events.push({...k.event,...this.shape(k),type:'settled',leg:names[k.side],at:this.last,peakAt:k.top.t,settled:true})
 }
 shape(k){
  const {foot,knee,ankle,home}=k.top,{low,head}=this.bands,rising=!k.settled
  const width=middle(this.sizes.map(s=>s.shoulders)),legs=this.sizes.map(s=>s.leg).filter(v=>v>0)
  const sure=(k.seen>4?1:.7)*clamp(ankle.v,0,1),value=k.high==null||!legs.length?null:.505+.465*k.high/middle(legs)
  const edge=value==null?0:Math.min(Math.abs(value-low),Math.abs(value-head))
  return {legConfidence:Math.max(...k.votes)/(k.votes[0]+k.votes[1]),
   height:{band:value==null?null:value<low?'low':value<head?'body':'head',value,confidence:value==null?0:clamp(.45+3*edge,0,rising?.35:.9)*sure},
   aim:{x:(home-ankle.x)/Math.max(.02,width),confidence:sure*(rising?.5:1)},
   strength:clamp(.1+.055*k.fast+.3*Math.max(0,foot,Math.min(1,knee)),0,1),speed:k.fast,lift:{foot,knee},observations:k.seen}
 }
}
