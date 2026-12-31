import {least} from './body-scale.js?v=60'
// A hand travelling into a rolled guard can look like a punch as the
// shoulder rotates. Test the wrist, elbow and offhand together. No new
// camera frame, or signal computed after the decision, enters the check.
export function shielding(history,i,a,last=[]){
 const z=history?.at(-1)
 if(!z)return false
 const p=z.arms[i],o=z.arms[1-i]
 const path=history.filter(r=>z.t-r.t>=55&&z.t-r.t<=245)
 if(path.length<2)return false
 const w=Math.max(least(.055,z),z.w,...path.map(r=>r.w))
 const same=z.t-last[i],gap=z.t-last[1-i]
 if(p.vis>.55&&p.ev>.6&&o.vis>.6){
  const tilt=(o.sy-p.sy)/w
  // After a hook, a high shoulder and folded arm returning to the
  // same temple can retrigger. Require the tilt and the prior attack.
  if(same<680&&same<gap&&tilt>.32&&p.jawlen<.50*w&&p.v-p.y>.25*w&&o.ny>.45*w&&p.ny>-.25*w&&a.q<.75)return true
  // On the far side a roll carries the wrist across the face with no
  // forward travel, while both hands draw close and the elbow stays bent.
  if(gap<550&&gap<same&&tilt<-.15&&p.nx<-.5*w&&o.jawlen<.5*w&&
     p.depth<0&&p.v-p.y>.40*w&&path.every(r=>p.deep<r.arms[i].deep+.03))return true
  // During a kick the offhand drops to the waist as the other arm
  // sweeps inward for balance. Require little head movement and the
  // inward sweep to persist relative to the whole preceding arc.
  if(gap<500&&o.ny>.55*o.hrough&&p.knee>0&&p.knee<.60&&
     (p.nx<-.10*w||(p.vis<.65&&p.ny>.7*p.hrough))&&
     path.some(r=>p.depth-r.arms[i].depth>.25)&&
     path.every(r=>r.arms[i].nx-p.nx>.20*w&&
       Math.hypot(p.nx0-r.arms[i].nx0,p.ny0-r.arms[i].ny0)<.30*w))return true
 }
 if(!(p.jawlen<.6*w&&p.vis>.6&&o.vis>.60&&p.ev>.60))return false
 const high=(p.v-p.y)/w,sep=Math.hypot(p.nx+o.nx,p.ny-o.ny)/w
 // The high far hand jumps behind the forehead when inside a shell.
 if(p.ny<0&&o.ny<0&&sep<.65&&p.zf<-.25&&o.zf>.2&&p.ez3<.02)return true
 const max=fn=>Math.max(...path.map(r=>fn(r.arms[i])))
 const forward=max(q=>p.deep-q.deep),short=max(q=>q.forearm-p.forearm)/w
 // A straight can briefly cross the face mid-combination. Keep it
 // when its elbow rises and advances while the opposite hand returns
 // toward the midline. In a roll the two wrists travel together.
 if(p.ez3>.28&&p.ny>0&&(forward>-.10||max(q=>p.nx-q.nx)>-.15*w)&&path.some(r=>{
  const q=r.arms[i],b=r.arms[1-i]
  return q.vis>.65&&q.ev>.65&&b.vis>.6&&q.nx-p.nx>.20*w&&
   q.ny-p.ny>.14*w&&q.v-p.v>.14*w&&p.ez3-q.ez3>.045&&b.nx-o.nx>.10*w
 }))return false
 // A high hook can cross the nose with a bent arm. The elbow
 // rises above shoulder level, the forearm turns across the body
 // and the other elbow stays down instead of joining a cover.
 if(a.q>.45&&p.v<-.08*w&&p.u>.10*w&&p.u-p.x>.48*w&&Math.abs(high)<.40&&o.v>.08*w&&
    path.some(r=>{
     const q=r.arms[i],b=r.arms[1-i]
     return q.ev>.65&&q.vis>.65&&b.ev>.60&&q.v-p.v>.55*w&&q.nx-p.nx>.20*w&&
      p.reach-q.reach>.10&&Math.abs(b.v-o.v)<.18*w
    }))return false
 // Both wrists tucked around the face. Preserve a fist that moved
 // forward and a forearm which is still visibly straightening.
 if(p.jawlen<.38*w&&o.jawlen<.46*w&&sep<.55&&o.ny<.30*w&&forward<.15&&
    p.forearm<.8*w&&short>-.10&&short<.2)return true
 if(!(a.dv<.26&&high>.50))return false
 // A bent elbow below the face is also the early part of a short
 // straight. Only call this a low cover when both hands rise together.
 if(p.ny>.21*w){
  const together=path.some(r=>{
   const palm=r.arms[i].ny-p.ny,other=r.arms[1-i].ny-o.ny
   return other>.25*w&&palm>0&&other>=palm
  })
  if(!together&&forward>-.25)return false
 }
 // Forearm stays upright, the wrist has no clear upward burst and
 // the offhand is close. This includes a low cover during a roll.
 if(high*w>.75*p.forearm&&sep<.68&&forward<.1&&max(q=>q.y-p.y)<.3*w)return true
 // Wrist lifted toward the temple without shortening the forearm
 // or committing the striking shoulder to a turn.
 return high>.65&&p.jawlen<.52*w&&max(q=>p.jawlen-q.jawlen)<-.12*w&&short<.1&&
  max(q=>p.depth-q.depth)<.15&&o.deep>.60
}
// An overlapping pair of tracked wrists can switch hands while the
// rear hand is still bent. Avoid reserving the other hand's cooldown
// until the motion can be assigned to an arm again.
function ambiguous(history,i,a,gap){
 const z=history?.at(-1)
 if(!z||!a)return
 const p=z.arms[i],o=z.arms[1-i]
 const w=Math.max(least(.055,z),z.w,...history.filter(r=>z.t-r.t<230).map(r=>r.w))
 if(a.cover&&p.reach<.80&&o.reach<.70&&p.deep<.20&&p.zf<.15&&o.deep>.35&&o.zf>.20&&
    Math.hypot(p.nx+o.nx,p.ny-o.ny)<.17*w)return 'overlap'
 // On a fast combination both wrists can streak across the screen
 // while one shoulder is still hidden. A tucked, retreating rear arm
 // gets a chance to start a fresh stroke on the following image.
 if(gap<320&&z.w<.75*w&&!a.can&&p.reach<.60&&p.depth<-.20&&p.deep<-.15)return 'retracting'
}
export const withShield=Policy=>class extends Policy{
 update(signal,triggers){
  const left=this.sides?.[0]?.last,right=this.sides?.[1]?.last
  const lowL=this.sides?.[0]?.low,lowR=this.sides?.[1]?.low
  const i=super.update(signal,triggers)
  if(i>=0&&this.sides){
   const reject=ambiguous(this.history,i,signal.arms[i],signal.t-(i?left:right))
   if(reject){
    this.sides[i].last=i?right:left
    this.sides[i].low=Math.min(i?lowR:lowL,signal.arms[i].q)
    if(signal.audit)signal.audit[i].veto=reject
    return -1
   }
  }
  if(i<0||!shielding(this.history,i,signal.arms[i],[left,right]))return i
  if(signal.audit)signal.audit[i].veto='shield'
  return -1
 }
}
