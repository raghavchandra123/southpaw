// Refine the aim of extended straights with the existing settled samples.
// All offsets are in shoulder spans. Do not use inferred depth for speed,
// force, damage, or timing. Call only after the other measurements are made.
const cap=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
const median=xs=>xs.slice().sort((a,b)=>a-b)[(xs.length-1)>>1]
const robust=xs=>{
 const m=median(xs)
 return xs.reduce((s,v)=>s+cap(v,m-.05,m+.05),0)/xs.length
}
import {guardAxis} from './guard-axis.js?v=60'
export function wristRay(trail,shot){
 const aim=ray(trail,shot)
 const result=guardAxis(trail,{...shot,aim})
 return result
}
function ray(trail,shot){
 const {aim}=shot,trigger=shot.timing?.triggerMs
 if(!aim||!shot.sampled||!Number.isFinite(trigger)||!Number.isFinite(shot.measuredAt))return aim
 const i=+(shot.hand==='right')
 const z=trail.findLast(r=>r.t===shot.measuredAt),a=z?.arms[i]
 if(!a||!['straight','body'].includes(shot.style)||!(a.vis>.72&&a.reach>.85&&a.depth>=.50&&a.depth<=1.9))return aim
 // Calibrate from guard, so a hand returning during a combination
 // and the rotation of the punching shoulder cannot set the baseline.
 const rest=trail.filter(r=>r.neutral&&trigger-r.t>=100&&r.arms.every(b=>b&&b.vis>.6&&b.reach<.70))
 if(rest.length<4||rest.at(-1).t-rest[0].t<120)return aim
 const w=median(rest.map(r=>r.w)),depth=a.depth
 const yaw=robust(rest.map(r=>r.neutral.yaw))
 const slope=robust(rest.map(r=>r.neutral.slope))
 const away=cap((z.mid.x-.5)*a.aspect,-.10,.10)
 // Cross-check shoulder yaw with the nose offset, and torso pitch
 // with the ear line. Approximate head proportions only provide a
 // bounded correction. Turn it off if the two estimates disagree.
 const faceYaw=2.8*median(rest.map(r=>(r.n.x-r.mid.x)/r.w))-away
 const orient=yaw+.65*cap(faceYaw-yaw,-.05,.05)
 const facePitch=median(rest.map(r=>-1.68*r.neutral.ears-(r.mid.y-r.n.y)*a.aspect*Math.sqrt(1-slope*slope)))
 // The nose can sit lower than the ear line even at rest. When it
 // does, keep the original height and reduce horizontal influence.
 const difference=facePitch+slope
 const trustY=cap((.09+difference)/.055)
 const tilt=cap(-slope+.5*difference*trustY,-.50,.65)
 const trustPitch=cap((.24-difference)/.095)*cap((.45+difference)/.15)
 const agreement=trustPitch*cap((.20-Math.abs(faceYaw-yaw))/.095)*cap((.36-Math.abs(yaw))/.10)
 if(!(agreement>0))return aim
 // Undo magnification and rotation, then project onto a nominal front
 // view at approximately five shoulder spans. Movement down from guard
 // counts exactly once, independent of the instantaneous shoulder line.
 const down=(z.mid.y-median(rest.map(r=>r.mid.y)))/w
 const d=cap(1-depth*w*a.aspect,.64,.98)
 const x=(z.mid.x-a.wrist.x)/w*d+depth*away
 const y=(a.wrist.y-z.mid.y)/w*d
 const cosP=Math.sqrt(1-tilt*tilt),ang=-Math.atan(orient/cosP)
 const sinY=Math.sin(ang),cosY=Math.cos(ang),toward=depth*cosP-y*tilt
 const forward=toward*cosY+x*sinY
 const f=cap(1-forward*cap(w*a.aspect,.18,.23),.62,.99)
 const targetX=(x*cosY-sinY*toward)/f
 const targetY=(y*cosP+depth*tilt)/f+.48+down
 // If the elbow is still opening, project the final downward movement
 // by at most 26 ms and 0.13 shoulder spans. No extra frame is needed.
 const prev=trail.findLast(r=>r.t<z.t),dt=z.t-prev?.t,p=prev?.arms[i]
 let advance=0
 if(p&&p.vis>.7&&dt>0&&dt<80&&a.reach-p.reach>.025&&targetY>1.05){
  const ratio=cap(Math.min(26/dt,(.972-a.reach)/(a.reach-p.reach)),0,1.5)
  advance=cap(ratio*(a.wrist.y-p.wrist.y)/w,0,.13)
 }
 if(![targetX,targetY,advance].every(Number.isFinite))return aim
 const k=agreement*cap((a.reach-.85)/.09)*cap((a.vis-.72)/.17)
 return {x:aim.x+(.45+.55*trustY)*k*cap(targetX-aim.x,-.16,.16),y:aim.y+trustY*k*cap(targetY+advance-aim.y,-.26,.26)}
}
