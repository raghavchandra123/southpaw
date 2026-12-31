import {lowLine,reachingFloor,downCross} from './low-line.js?v=60'
import {relaunched} from './relaunch.js?v=60'
import {withShield} from './shield.js?v=60'
import {uncovered,overhead} from './uncovered.js?v=60'
import {transverse,raisedHook} from './arc.js?v=60'
import {turnStroke} from './turn.js?v=60'
import {headGuard} from './guard.js?v=60'
import {Ducks} from './duck.js?v=60'
import {Stance} from './lean.js?v=60'
import {uncertain,bodyTurn,folded,stretched,rollCover,drifting,raising} from './quiet.js?v=60'
import {lowStraight,lowFollow} from './straight.js?v=60'
import {Hands as Base} from './combo-hands.js?v=60'
import {Policy} from './combo-policy.js?v=60'
import {withCycles} from './cycle.js?v=60'
import {least} from './body-scale.js?v=60'
// The model can underrate a straight projected above the head, especially
// in a flurry when the other fist is just beginning to retract.
export class Elevated extends Policy {
 update(signal,triggers){
  const {t,arms,blocked}=signal
  if(arms){
   if(this.previous==null||t<=this.previous||t-this.previous>290)this.start=t
   this.previous=t
  }
  // A very fast apparent jump while reacquiring a small, uncertain arm
  // is frequently the tracker changing scale. Keep its brief cooldown
  // so a second unstable image cannot produce a point.
  const k=super.update(signal,triggers)
  if(k>=0&&arms[k].speed>25&&arms[k].vis<.7&&arms[k].ev<.8){
   if(signal.audit)signal.audit[k].veto='uncertain jump'
   return -1
  }
  if(k>=0||!arms||blocked||t-this.kick<this.par.kickOff)return k
  if(!signal.close)for(const i of [0,1]){
   const s=this.sides[i],op=this.sides[1-i]
   if(this.strokes?.[i]?.at!==s.last||t-s.last<this.par.same-35||op.last>s.last||s.low>.24)continue
   if(!relaunched(this.history,i,arms[i],arms[1-i],s.last))continue
   if(signal.audit)signal.audit[i].rule='second extension'
   s.last=t;s.low=arms[i].q
   return i
  }
  if(!signal.close)for(const i of [0,1]){
   const a=arms[i],s=this.sides[i],op=this.sides[1-i]
   if(t-s.last<this.par.same||t-op.last<this.par.opposite||!lowStraight(this.history,i,a,arms[1-i]))continue
   if(reachingFloor(this.history,i,a))continue
   if(signal.audit)signal.audit[i].rule='low straight'
   a.bodyHit=true
   s.lineAt=t
   s.last=t;s.low=a.q
   return i
  }
  for (const i of [0,1]){
   const a=arms[i],b=arms[1-i],s=this.sides[i],op=this.sides[1-i]
   const same=t-s.last,gap=t-op.last
   if(!blocked&&same>500&&gap>190&&a.cover&&a.zf>.18&&a.q>.70&&b.q<.12&&
      a.vis>.80&&a.ev>.8&&a.v<.18&&a.dv>.4&&a.speed>7&&a.burst>1.25&&a.reach>.72){
    if(signal.audit)signal.audit[i].rule='guard extension'
    s.last=t;s.low=a.q
    return i
   }
   if(Math.max(s.last,op.last)<this.start||Math.min(same,gap)>900||same<this.par.same||gap<62)continue
   if(![a.q,b.q,a.vis,a.ev,a.height,a.yHead,a.v,a.reach,a.dv,a.speed,a.burst].every(Number.isFinite))continue
   if(a.q<.22||a.q<b.q*1.22||a.vis<.62||a.ev<.68||a.cover)continue
   if(a.height> -1.1||a.yHead>-.5||a.v>-.25||a.reach<.89)continue
   const fastRepeat=same<=550&&a.q>.32&&a.height< -1.4&&a.reach>.90
   if(a.dv<(fastRepeat?.10:.16)||a.speed<5||a.burst<(fastRepeat?.84:1.1))continue
   if(gap<this.par.opposite&&(same>650||a.q<.43||a.dv<.35||b.q>.32))continue
   if(signal.audit)signal.audit[i].rule='high extension'
   s.last=t;s.low=a.q
   return i
  }
  return -1
 }
}
export const version='ring-4'
import {withFacing} from './facing.js?v=60'
import {withLegs} from './legs.js?v=60'
// Extend the earlier cover test. An elbow moving toward the camera can
// shorten the projected shoulder-elbow distance while the wrist stays
// over the chin. The other arm should remain quiet for a compact jab.
export function foreshortened(history,i,a,b){
 if(![a.q,b.q,a.vis,a.ev,a.shift,b.reach,a.reach,a.speed,a.elbow,a.yHead,a.v,a.fore].every(Number.isFinite))return false
 if(!history?.length||!a.cover||a.q<.5||b.q>.07||a.vis<.94||a.ev<.94||a.shift>.4||b.reach>.85||a.reach<.5||a.speed<2.4||a.elbow<.2)return false
 if(a.yHead<-.13||a.yHead>.55||a.v>.35||a.fore>1.1)return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i]
 if(![h.zf,h.ez3,h.project,h.forearm,other.u,other.v].every(Number.isFinite)||h.zf<.06||h.ez3<.16)return false
 return history.some(row=>{
   const dt=z.t-row.t
   if(dt<60||dt>230)return false
   const old=row.arms[i],rest=row.arms[1-i],w=Math.max(least(.06,z),z.w,row.w)
   if(![old.vis,old.ev,old.project,rest.u,rest.v,w].every(Number.isFinite)||old.vis<.75||old.ev<.75||old.project-h.project<.18*w)return false
   if(Math.hypot(other.u-rest.u,other.v-rest.v)>.26*w)return false
   const out=h.zf-old.zf>.04||h.ez3-old.ez3>.04
   const shorter=old.forearm-h.forearm>.13*w
   return out||shorter
 })
}

function lift(history,i,a,b,gap){
 // A small shoulder-to-wrist projection alone can be either a guard
 // or an incoming punch. Check for forward travel and an opening elbow
 // over a short history. An uppercut also needs a clear rise.
 if(![a.q,b.q,a.vis,a.ev,a.speed,a.shift,a.yHead,a.xHead,a.v,a.reach].every(Number.isFinite))return false
 if(!history?.length||a.q<.28||b.q>.15||a.vis<.74||a.ev<.76||a.speed<3||a.shift>.52)return false
 const z=history.at(-1),p=z.arms[i]
 if(p.zf<.03||p.ez3<.11||a.yHead>.97||a.yHead<-.26||a.xHead>.75||a.v>.86||a.reach<.56)return false
 const up=a.v>.42&&a.vis>.88&&a.ev>.80&&a.speed<17&&a.fore<1&&a.height<.68&&a.speed>5.8&&a.q>=.3&&a.burst>.62
 // Close to stationary trunk with both hands projecting at the same height often indicates a shove or high shell.
 const bilateral=a.shift<.10&&Math.abs(a.height-b.height)<.50&&b.zf>.30&&b.reach>.62&&b.elbow>.10
 const compact=!bilateral&&a.v<.54&&a.height<.2&&a.fore<.78&&a.q>=.36&&a.reach>.61&&a.dv>.19&&a.elbow>.23&&p.ez3>.25
 if(!up&&!compact)return false
 for(const row of history){
  const dt=z.t-row.t
  if(dt<67||dt>255)continue
  const c=row.arms[i],w=Math.max(z.w,row.w,least(.055,z))
  if(c.vis<.68||c.ev<.68)continue
  if(up&&c.y>.72*w&&c.ny>1.04*w&&c.y-p.y>.62*w&&c.v-p.v<.33*w&&p.deep-c.deep>.24&&p.zf-c.zf>.16&&p.hand>c.hand+.02*w&&p.reach<.84)return 'upper'
  if(dt<=228&&compact&&gap<740&&c.v-p.v>.19*w&&(c.project-p.project>.19*w||c.forearm-p.forearm>.19*w)&&
     ((p.ez3-c.ez3>.06||p.zf-c.zf>.06||p.reach-c.reach>.09)&&p.zf>.13))return 'compact'
 }
 return false
}

class Compact extends Elevated{
 lowFollow(history,i,a,b,gap){return lowFollow(history,i,a,b,gap)}
 update(signal,triggers){
  const k=super.update(signal,triggers)
  const {t,arms,blocked,close}=signal
  // Keep the policy's cooldown on a rejected motion, so a weak track
  // cannot immediately trigger again on the next image.
  if(k>=0){
   const veto=overhead(this.history,k,arms[k],arms[1-k])?'overhead':uncertain(this.history,k,arms[k])?'uncertain':bodyTurn(this.history)?'turn':
    folded(this.history,k,arms[k])?'folded':stretched(this.history)?'stretch':
    rollCover(this.history,k,arms[k])?'roll cover':drifting(this.history,k,arms[k])?'slow lowering':
    raising(this.history,k,arms[k],arms[1-k])?'raising guard':null
   if(veto){
    if(veto==='overhead'||veto==='folded')this.sides[k].lifted=t
    if(signal.audit)signal.audit[k].veto=veto
    return -1
   }
  }
  if(k>=0||!arms||blocked||close||t-this.kick<this.par.kickOff)return k
  for(const i of [0,1]){
   const s=this.sides[i],op=this.sides[1-i]
   if(t-s.last<300||t-op.last<150)continue
   if((lowLine(this.history,i,arms[i],arms[1-i])||downCross(this.history,i,arms[i],arms[1-i]))&&
      !bodyTurn(this.history)&&!rollCover(this.history,i,arms[i])&&!drifting(this.history,i,arms[i])){
    if(signal.audit)signal.audit[i].rule='low line'
    s.lineAt=t
    s.last=t;s.low=arms[i].q
    if(arms[i].yHead>1.28)arms[i].bodyHit=true
    return i
   }
   if(foreshortened(this.history,i,arms[i],arms[1-i])){
    if(signal.audit)signal.audit[i].rule='foreshortened'
    s.last=t;s.low=arms[i].q
    return i
   }
  }
  for(const i of [0,1]){
   const s=this.sides[i],op=this.sides[1-i]
   if(t-s.last<280||t-op.last<130)continue
   if(this.lowFollow(this.history,i,arms[i],arms[1-i],t-op.last)){
    if(signal.audit)signal.audit[i].rule='body follow'
    s.last=t;s.low=arms[i].q
    arms[i].bodyHit=true
    return i
   }
   if(uncovered(this.history,i,arms[i],arms[1-i])&&!reachingFloor(this.history,i,arms[i])){
    if(signal.audit)signal.audit[i].rule='uncovered straight'
    if(arms[i].yHead>1.18)arms[i].bodyHit=true
    s.last=t;s.low=arms[i].q
    return i
   }
   const rule=lift(this.history,i,arms[i],arms[1-i],t-op.last)
   if(rule){
    if(signal.audit)signal.audit[i].rule=rule
    if(rule==='upper')arms[i].upper=true
    s.last=t;s.low=arms[i].q
    return i
   }
  }
  for(const i of [0,1]){
   const s=this.sides[i],op=this.sides[1-i]
   // A lifted arm may turn into a hook. Only revisit this veto when
   // the very same stroke sweeps inward. No scored cooldown changes.
   const lifting=s.lifted===s.last&&t>s.last&&t-s.last<=125
   if(!lifting&&t-s.last<340||t-op.last<145)continue
   const arc=lifting?(raisedHook(this.history,i,arms[i],arms[1-i])&&'hook'):
     transverse(this.history,i,arms[i],arms[1-i])
   if(arc){
    if(signal.audit)signal.audit[i].rule=lifting?'rising hook':'side '+arc
    s.last=t;s.low=arms[i].q
    arms[i].arc=arc
    return i
   }
  }
  return -1
 }
}
const Gated=withCycles(withLegs(withFacing(withShield(Compact))))
export class Hands extends Base{
 // The latest result of KickDetector.update, or null to box without kicks.
 legs=null
 classify(frame,x){const signal=super.classify(frame,x);if(this.legs)signal.legs=this.legs;return signal}
 turnScale(frame){return turnStroke(frame,this.fx.history)}
 reset(){
  super.reset()
  this.stance=new Stance();this.struckAt=-Infinity
 }
 clear(){
  super.clear()
  this.policy=new Gated()
  this.policy.history=this.fx.history
  this.drops=new Ducks()
  this.coverSince=null
  this.lastFrame=null
 }
 update(frame){
  // The detector resets itself after a gap or a change of distance. It is
  // still the same player, so the stance outlives that.
  const stance=this.stance
  const r=super.update(frame),p=frame.p
  this.stance=stance
  // Both forearms upright and the wrists held near the face are a
  // stationary shell. Sustained coverage can outlast motion cooldown.
  const t=frame.t,w=this.base?.w
  if(this.lastFrame==null||t-this.lastFrame>145||t<this.lastFrame)this.coverSince=null
  this.lastFrame=t
  const covered=r.ready&&w&&[0,11,12,13,14,15,16].every(i=>p?.[i]?.[3]>.60)&&[0,1].every(i=>{
   const x=(p[15+i][0]-p[0][0])/w,y=(p[15+i][1]-p[0][1])/frame.aspect/w
   const low=(p[13+i][1]-p[15+i][1])/frame.aspect/w
   return Math.abs(x)<.7&&y<.30&&y>-.72&&low>.15
  })
  if(covered&&!r.events.some(e=>e.type==='strike'))this.coverSince??=t
  else this.coverSince=null
  if(this.coverSince!=null&&t-this.coverSince>=65)r.guard=[true,true]
  r.duck=this.drops.update(frame,r,this.base?.w)
  if(r.events.some(e=>e.type==='strike'))this.struckAt=t
  // Stepping sideways is not a slip. Use hip position to separate stance
  // translation from a genuine lean when the camera can see the waist.
  if(r.ready&&this.base&&[0,11,12,23,24].every(i=>p?.[i]?.[3]>.6&&Number.isFinite(p[i][0]))){
   const hip=(p[23][0]+p[24][0])*.5,mid=(p[11][0]+p[12][0])*.5
   const busy=r.duck||t-this.struckAt<=500||this.sides.some(s=>s.pending)
   r.lean=this.stance.read((hip-(mid+p[0][0])*.5)/(.4*w),t,busy)
  }
  if(r.ready&&r.valid)r.guard=r.guard.map((v,i)=>headGuard(frame,i,this.base?.w,v,this.waiting[i]?.t))
  return r
 }
}
