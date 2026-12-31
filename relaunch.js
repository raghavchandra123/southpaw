import {least} from './body-scale.js?v=60'
// Double jab with the fist travelling outward in the image. A small elbow
// displacement on a second extension can hide a large wrist excursion.
// Require a visible first extension, an inward fold, and a new extension.
export function relaunched(history,i,a,b,last){
 const end=history?.at(-1)
 if(!end||end.t-last>520||a.cover||b.q>.18||a.q<.30||a.vis<.8||a.ev<.7||
   a.reach<.86||a.speed<7||a.burst<.7||a.x<.75||a.v>.25||a.height>.25||a.fore<.35||a.shift>.8)return false
 if(![last,end.t,a.q,b.q,a.reach,a.speed,a.burst,a.x,a.v,a.height,a.fore,a.shift,a.vis,a.ev].every(Number.isFinite))return false
 const valid=p=>p&&[p.vis,p.ev,p.reach,p.x,p.span,p.forearm].every(Number.isFinite)
 const arm=end.arms[i]
 if(!valid(arm))return false
 for(const r of history){
  const gap=end.t-r.t,back=r.arms[i]
  if(gap<60||gap>220||!valid(back)||back.vis<.8||back.ev<.7||arm.reach-back.reach<.06)continue
  for(const p of history){
   if(p.t<last||p.t>last+165||r.t-p.t<60)continue
   const first=p.arms[i],w=Math.max(least(.055,end),end.w,r.w,p.w)
   if(!valid(first)||first.vis<.8||first.ev<.7||first.reach<.86||first.reach-back.reach<.06)continue
   if(Math.min(first.x,arm.x)>.75*w&&Math.min(first.x,arm.x)-back.x>.38*w&&
     Math.min(first.span,arm.span)-back.span>.25*w&&Math.min(first.forearm,arm.forearm)-back.forearm>.08*w)return true
  }
 }
 return false
}
