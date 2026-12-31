import {sizeOf,least} from './body-scale.js?v=60'
// Visible body support. No conversion from a camera trace to physical force.
// Compare the moving shoulder to the trunk. Keep the arm-only estimate
// when the view is cropped or the history cannot establish a baseline.
const unit=x=>Math.min(1,Math.max(0,x))
export function bodyFrame(f){
 const {p,aspect:k}=f
 if(![11,12,23,24].every(i=>p?.[i]?.[3]>.72&&p[i][1]<1.035&&p[i].slice(0,2).every(Number.isFinite)))return
 const x=(p[23][0]+p[24][0])*.5,y=(p[23][1]+p[24][1])*.5/k
 const h=y-(p[11][1]+p[12][1])*.5/k
 if(!(h>.06*sizeOf(f)&&h<.65))return
 const w=f.world,l=w?.[11],r=w?.[12]
 const depth=l&&r?(r[2]-l[2])/Math.hypot(r[0]-l[0],r[2]-l[2]):NaN
 const yaw=Number.isFinite(depth)?depth:0
 const head=p[0]?.[3]>.7?y-p[0][1]/k:0
 const span=Math.abs(p[11][0]-p[12][0]),hips=Math.abs(p[23][0]-p[24][0])
 return {h,x,y,yaw,head,span,hips,s:[11,12].map(i=>({x:p[i][0],y:p[i][1]/k}))}
}
export function bodyDrive(trail,i,shot){
 const t=shot.timing?.triggerMs
 if(!shot.sampled||!Number.isFinite(t)||shot.visibility<.65||shot.earlyResolution||shot.limit)return null
 const path=trail.filter(s=>s.t>=t-260&&s.t<=t+105)
 if(path.length<3||path.some((r,j)=>!r.body||j&&r.t-path[j-1].t>114))return null
 const a=path.filter(s=>s.t<=t-70),b=path.filter(s=>s.t>=t-35)
 if(a.length<2||!b.length)return null
 const avg=(g,f)=>g.reduce((s,z)=>s+f(z.body),0)/g.length
 const h=avg(path,r=>r.h)
 if(path.some(s=>Math.abs(s.body.h-h)>.21*h))return null
 const delta=f=>(avg(b,f)-avg(a,f))/h
 const tilt=delta(r=>r.s[1-i].y-r.s[i].y)
 const rise=-delta(r=>r.s[i].y)
 const dx=delta(r=>r.s[i].x)
 const motion=Math.hypot(rise,dx)
 const sign=i?-1:1,turn=sign*(avg(b,r=>r.yaw)-avg(a,r=>r.yaw))
 // A hip sway can move the trunk reference under stationary shoulders.
 // Credit the shift only with a matching shoulder move, level change
 // or substantial turn. A forward step still has its own evidence.
 const mid=r=>(r.s[0].x+r.s[1].x)*.5
 const relative=delta(r=>mid(r)-r.x)
 const level=Math.min(Math.abs(.5*tilt-rise),Math.abs(delta(r=>r.y)))
 const direction=Math.sign(relative)
 const advance=direction*delta(mid)+Math.min(0,direction*dx)
 const carry=Math.max(0,2*advance,level-.05,Math.abs(turn)-.12)
 // A camera translation alone leaves the shoulder line unchanged.
 const twist=1.5*Math.hypot(tilt,turn,delta(r=>r.span))
 const shift=Math.min(Math.abs(relative),carry,twist)
 // The opposite shoulder moving back can displace the midpoint.
 // Require the throwing shoulder to travel as well.
 const own=Math.min(Math.abs(dx),Math.abs(delta(r=>r.s[i].x-mid(r))))
 const horizontal=Math.min(Math.abs(delta(r=>r.s[i].x-r.x)),shift+own)
 const shoulder=Math.hypot(horizontal,delta(r=>r.s[i].y-r.y))
 const rotation=unit((turn-.07)/.22)
 const growth=k=>avg(b,r=>r[k])/avg(a,r=>r[k])-1
 const step=path.every(r=>r.body.head>least(.06,r)&&r.body.hips>least(.03,r)&&r.body.span>least(.04,r))?
  unit((Math.min(growth('head'),growth('hips'),growth('span'))-.010)/.031):0
 const through=Math.min(shoulder*1.45,motion*1.65,shift*1.28)
 const coupled=Math.min(shoulder,Math.max(0,rise,tilt))
 const lift=.52*coupled+.24*shoulder+.24*Math.max(0,rise)
 const support=Math.max(through,Math.min(lift,.016+1.52*horizontal+shift*.65))
 const score=Math.max(unit((support-.024)/.043),rotation,step)
 return {support,score,shoulder,tilt,rise,shift,rawShift:Math.abs(relative),motion,horizontal,turn,step}
}
