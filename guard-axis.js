import {least} from './body-scale.js?v=60'
// Estimate a front-facing basis from the resting guard. An arm that
// crosses the player's centre line should not push the centre with it.
const unit=x=>Math.max(0,Math.min(1,x))
const at=(xs,f)=>xs.map(f).sort((a,b)=>a-b)[(xs.length-1)>>1]
const both=(w,k)=>[0,1,2].map(j=>(w[k][j]+w[k+1][j])*.5)
const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const axis=(w,k)=>diff(w[k],w[k+1])
const yaw=a=>Math.atan2(a[2],a[0])
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const cap=(v,m)=>Math.max(-m,Math.min(m,v))
export function guardFrame({p,world:w,aspect=1}){
 if(![0,7,8,11,12,23,24].every(j=>p?.[j]?.[3]>.65&&w?.[j]?.slice(0,3).every(Number.isFinite)&&w[j].length>=3))return
 const face=axis(w,7),body=axis(w,11),hips=axis(w,23),width=Math.hypot(...body)
 if(!(width>.12&&face[0]>.18*width&&face[0]<.75*width&&hips[0]>.1*width))return
 const root=both(w,23),center=both(w,11),origin=diff(center,root)
 const nose=diff(w[0],root),mid=both(w,7).map((x,j)=>.5*x+.5*w[0][j])
 const right=cross(origin,diff(mid,center))
 const palm=j=>[0,1,2].map(i=>w[j][i]+.6*((w[j+2][i]+w[j+4][i])*.5-w[j][i])-root[i])
 return {face:yaw(face),nose:nose,head:yaw(right),roll:Math.atan2(right[1],right[0]),shoulder:yaw(body),hip:yaw(hips),
    level:(p[23][1]+p[24][1])/(2*aspect),span:Math.hypot(p[11][0]-p[12][0],(p[11][1]-p[12][1])/aspect,p[11][2]-p[12][2]),
    width,origin,wrist:[15,16].map(j=>w[j]&&(w[j+2]&&w[j+4]&&p[j+2]?.[3]>.70&&p[j+4]?.[3]>.70?palm(j):diff(w[j],root)))}
}
export function guardAxis(trail,shot){
 const {aim}=shot
 if(!aim||!shot.sampled||!['straight','body'].includes(shot.style)||!Number.isFinite(shot.timing?.triggerMs))return aim
 const z=trail.findLast(r=>r.t===shot.measuredAt),i=+(shot.hand==='right'),a=z?.arms[i]
 const wrist=z?.guardAxis?.wrist[i]
 if(!(wrist&&a?.vis>.72&&a.reach>.74&&a.depth>.25))return aim
 const rows=trail.filter(r=>r.neutral&&r.guardAxis&&shot.timing.triggerMs-r.t>=160&&
  r.arms.every(b=>b&&b.vis>.6&&b.reach<.7))
 if(rows.length<6||rows.at(-1).t-rows[0].t<150)return aim
 const rest=rows.map(r=>r.guardAxis)
 const ear=at(rest,r=>r.face),head=at(rest,r=>r.head),face=.72*ear+.28*head
 const shoulder=at(rest,r=>r.shoulder),hip=at(rest,r=>r.hip),blade=shoulder-face
 const sign=Math.sign(blade),arm=i?1:-1
 if(!(Math.abs(face)<.43&&Math.abs(ear-head)<.29&&at(rest,r=>Math.abs(r.face-ear))<.135))return aim
 const stance=unit((Math.abs(blade)-.09)/.09)*unit(((hip-face)*sign-.04)/.085)*unit(((shoulder-hip)*sign-.016)/.039)
 // Both the hips and the punching shoulder advance in a committed turn.
 const turn=unit(((z.guardAxis.shoulder-shoulder)*arm-.104)/.10)*unit(((z.guardAxis.hip-hip)*arm-.028)/.065)
 const swing=(z.guardAxis.shoulder-shoulder)*arm
 const pivot=(z.guardAxis.hip-hip)*arm
 const movement=unit((swing-.042)/.074)
 const aligned=unit((swing-.08)/.06)*unit((pivot+.01)/.036)
 // A momentary depth jump in one shoulder must not redirect a punch.
 const past=trail.filter(r=>r.guardAxis&&z.t-r.t>=0&&z.t-r.t<=115)
 const rotation=at(past,r=>(r.guardAxis.shoulder-shoulder)*arm)
 const stable=Math.max(unit((rotation-.05)/.06),unit((swing-.19)/.11))
 const k=stable*Math.max(stance*movement,turn,aligned*unit((Math.abs(blade)-.09)/.11))
 if(!(k>0))return aim
 const width=at(rest,r=>r.width),roll=at(rest,r=>r.roll)
 const [x,y,d]=wrist.map((v,j)=>(v-at(rest,r=>r.origin[j]))/width)
 const lateral=-(x*Math.cos(roll)+y*Math.sin(roll))*Math.cos(face)-d*Math.sin(face)
 if(!Number.isFinite(lateral))return aim
 const result={x:aim.x+k*cap(lateral-aim.x,.47),y:aim.y}
 // Resolve the wrist relative to the upright nose, accounting for
 // camera pitch and the actual drop in the hip line during a low shot.
 const span=at(rest,r=>r.span)
 if(!(span>least(.045,z)&&span<.42&&a.reach>.82))return result
 const dip=cap((z.guardAxis.level-at(rest,r=>r.level))/span,.44)
 const tilt=cap(at(rest,r=>-r.origin[2]/Math.hypot(...r.origin))-.055,.40)
 const [u,v,t]=wrist.map((value,j)=>(value-at(rest,r=>r.nose[j]))/width)
 const vertical=(v*Math.cos(roll)-u*Math.sin(roll))*Math.sqrt(1-tilt*tilt)+t*tilt+dip
 if(Number.isFinite(vertical))result.y+=k*unit((a.reach-.82)/.10)*cap(vertical-aim.y,.40)
 return result
}
