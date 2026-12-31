import {kicking,cover,probability} from './livefilter/timed.js?v=60'
import {movement} from './livefilter/model.js?v=60'
import {sizeOf,least} from './body-scale.js?v=60'

export function evidence(frame,features,history,score=probability) {
 const {t,p}=frame
 const z=history.at(-1)
 const arms=features.map((x,i)=>{
  const a=z.arms[i]
  const fore=Math.hypot(x[0]-x[2],x[1]-x[3])
  let short=false,body=false
  for(let j=history.length-2;j>=0;j--){
   const dt=t-history[j].t
   if(dt>210)break
   if(dt<50)continue
   const b=history[j].arms[i],w=Math.max(least(.03,z),z.w,history[j].w)
   const inward=(b.x-a.x)/w,drive=(b.u-a.u)/w,rise=(b.y-a.y)/w
   if(rise>.24&&x[5]<.93&&x[1]<.35&&x[3]>.62&&x[3]<1.3&&x[6]<.75&&x[10]>.86&&x[4]<.40&&
      x[0]<-.16&&x[2]<.16&&b.ny>.8*w&&drive>.02&&Math.abs(a.nx-b.nx)<.26*w)short=true
   if(inward>.15&&rise<-.16&&x[3]<1.15&&x[5]>.90&&x[1]>.48&&x[6]>.62&&x[10]>.87&&
      fore<.58&&b.forearm>.56*w&&drive>.12)body=true
  }
  return {...movement(x),q:score(x,i),cover:cover(frame,i),vis:a.vis,ev:a.ev,
    fore,short,low:body,grip:a.grip,zf:a.zf,jaw:a.wr_to_nose,
    knee:a.knee,yHead:x[5],xHead:x[4],height:x[1],x:x[0],sh:x[15],reach:x[6],extension:x[18]}
 })
 return {t,arms,blocked:kicking(p,sizeOf(frame)),close:p[23]?.[1]>1.15&&p[24]?.[1]>1.15}
}
// Fixed gate constants selected on the v1 development recordings.
export const defaults=Object.freeze({
 "same": 267,
 "opposite": 134,
 "unlock": 0.26,
 "release": 0.64,
 "reset": 332,
 "ratio": 1.31,
 "soft": 0.54,
 "solo": 0.62,
 "turn": 0.58,
 "combo": 0.43,
 "follow": 739,
 "turnMin": 0.45,
 "drive": 0.46,
 "guard": 0.86,
 "guardFollow": 0.88,
 "kick": 0.79,
 "kickOff": 260,
 "speed": 4.2,
 "elbow": 0.27,
 "dominance": 1.34,
 "low": 0.42,
 "highWrist": 1.1,
 "weak": 0.63,
 "deep": 0.65,
 "deepSpeed": 6.93,
 "repeat": 0.8,
 "amplitude": 0.06,
 "coverHigh": 0.59,
 "center": 0.28,
 "guardMax": -0.09,
 "highLoad": 0.65,
 "apart": 0.78,
 "stiff": 0.76,
 "lowCut": 0.49,
 "tight": 0,
 "upper": 0.41,
 "jab": 0.27,
 "cross": 0.64,
 "bodyHit": 0.2,
 "act": 889,
 "refresh": 337,
 "fist": 0.6,
 "kickPunch": 0.69,
 "driveLow": 0.18,
 "guardPulse": 6.39
})
export class Policy {
 constructor(par=defaults){
  this.par=par
  this.sides=[0,1].map(()=>({last:-Infinity,trigger:-Infinity,low:1}))
  this.kick=-Infinity
 }
 update({t,arms,blocked,close,audit},strikes){
  const P=this.par
  for(const s of strikes){
   const k=this.sides[+(s.hand==='right')]
   k.trigger=t;k.source=s
  }
  if(!arms)return -1
  if(blocked)this.kick=t
  let found=-1
  for(const i of arms[0].q>arms[1].q?[0,1]:[1,0]){
   const s=this.sides[i],op=this.sides[1-i],a=arms[i],b=arms[1-i]
   const q=a.q,elapsed=t-s.last,gap=t-op.last,support=t-s.trigger<110
   const onRise=q-s.low>P.amplitude
   s.low=Math.min(s.low,q)
   const log=audit?.[i]
   if(found!==-1||elapsed<P.same||gap<P.opposite||q<b.q*P.ratio){
    if(log)log.gate=found!==-1?'other hand':elapsed<P.same?'same hand cooldown':gap<P.opposite?'opposite cooldown':'weak relative evidence'
    continue
   }
   if(elapsed<P.reset&&s.low>P.unlock&&!(q>P.release&&onRise)){if(log)log.gate='held';continue}
   if(t-this.kick<P.kickOff&&(blocked||q<P.kick)&&!(a.y>.3&&a.y<1.35&&q>P.kickPunch&&a.reach>.8)){if(log)log.gate='unrelated movement';continue}
   const follow=gap<P.follow
   const active=Math.min(elapsed,gap)<P.act
   const rescue=active&&elapsed>P.refresh&&!blocked&&(a.tight&&q>=P.tight||a.upper&&q>P.upper||a.jab&&q>P.jab||
    a.lateral&&q>P.cross||a.bodyHit&&q>P.bodyHit)
   const centered=a.v>P.center&&a.yHead>P.guardMax&&a.speed>P.guardPulse
   if(!rescue&&a.cover&&q<(centered?P.coverHigh:follow?P.guardFollow:P.guard)){if(log)log.gate='guard';continue}
   if(!rescue&&a.fore<P.highLoad&&a.xHead>P.apart&&a.yHead>.1&&a.x>0&&a.shift>.31){if(log)log.gate='wide turn';continue}
   if(!rescue&&a.yHead<-.05&&a.fore>P.stiff&&a.v>P.lowCut&&a.xHead<.64&&q<.83){if(log)log.gate='high guard';continue}
   const thrust=a.speed>P.speed&&a.elbow>P.elbow&&a.y<P.highWrist
   const lower=(a.short||a.low)&&q>P.low
   const dominant=a.dominance>P.dominance
   const inside=support&&s.source.confidence>.85&&dominant&&a.speed>P.deepSpeed
   const combo=follow&&a.elbow>.15&&a.dominance>P.drive
   const threshold=a.shift>P.turnMin?P.turn:inside?P.weak:support?P.soft:combo?P.combo:P.solo
   if(log)log.threshold=threshold
   const trusted=support||thrust||q>P.repeat
   const lowSupport=active&&support&&s.source.style==='body'&&a.yHead>.86&&a.vis>.73&&q>P.driveLow
   // A downwards straight can snap back through guard fast enough
   // to look like a fresh rising punch. Require a new extension.
   const returning=s.lineAt===s.last&&elapsed<410&&(a.cover||a.height<.1)&&a.reach<.58&&a.extension<.14
   if(returning){if(log)log.gate='return to guard';continue}
   const followThrough=active&&elapsed<500&&onRise&&a.dv>.12&&q>P.fist&&a.cover
   if(!rescue&&!lower&&!lowSupport&&!followThrough&&(!trusted||q<threshold)){if(log)log.gate='insufficient evidence';continue}
   s.last=t;s.low=q
   if(log)log.rule=rescue?'combination':lower?'low':lowSupport?'body':followThrough?'rising':'standard'
   found=i
  }
  return found
 }
}
