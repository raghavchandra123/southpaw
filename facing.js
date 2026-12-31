import {least} from './body-scale.js?v=60'
// Restrict only low-hand movement during a loss of facing. A hook or
// cross may temporarily reverse shoulder order while still boxing.
export function offTask(history,i){
 const z=history.at(-1)
 if(!z)return false
 const a=z.arms[i],b=z.arms[1-i]
 const w=Math.max(least(.04,z),z.w)
 const turned=a.sx+b.sx<0&&Math.max(a.deep,b.deep)<0
 const outside=a.nx0<0||a.nx0>1
 if((turned||outside)&&Math.min(a.y,b.y)>.30*w&&
    history.some(h=>z.t-h.t>=80&&z.t-h.t<=300&&h.arms.every(r=>r.y>.72*Math.max(w,h.w)&&r.v>.40*Math.max(w,h.w))))return true
 // Strong retreat toward both shoulders and wrist now near the face.
 // The depth change alone is too noisy to use as a hard reject.
 if(a.zf>=0||a.jawlen>.45*w)return false
 const prev=history.at(-2)
 if(!prev||z.t-prev.t>120)return false
 const c=prev.arms[i],d=prev.arms[1-i]
 return c.zf>.30&&c.deep-a.deep>.35&&d.deep>b.deep+.08
}

// Rejected gestures must not put that hand on cooldown. This sits inside
// the cycle check so a rejected gesture does not start a cycle either.
export const withFacing=Policy=>class extends Policy {
 update(signal,triggers){
  const left=this.sides[0].last,right=this.sides[1].last
  const i=super.update(signal,triggers)
  if(i<0||!this.history||!offTask(this.history,i))return i
  if(signal.audit)signal.audit[i].veto='facing'
  this.sides[i].last=i?right:left
  this.sides[i].low=0
  return -1
 }
}
