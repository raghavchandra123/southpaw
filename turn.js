import {sizeOf} from './body-scale.js?v=60'
// Recover scale only when a visible torso has rotated in depth. Keep
// the projected arm, shoulder and wrist coordinates unchanged.
export function turnWidth(f){
 const {p,world,aspect=1}=f
 if(!(aspect>0&&aspect<6)||![0,11,12,23,24].every(i=>p?.[i]?.[3]>.72&&p[i].slice(0,2).every(Number.isFinite)))return
 if(![11,12].every(i=>world?.[i]?.slice(0,3).every(Number.isFinite)))return
 const [dx,dy,dz]=world[11].slice(0,3).map((x,j)=>x-world[12][j])
 if(!(Math.abs(dz)>.78*Math.hypot(dx,dy,dz)))return
 const span=j=>(p[23][j]+p[24][j]-p[11][j]-p[12][j])*.5
 const height=span(1)/aspect
 if(height<.075*sizeOf(f)||height>.60||Math.abs(span(0))>.65*height)return
 return .65*height
}

// For a detector frame previously rejected as too narrow, require a
// supported opening of the arm across a recent wider stance.
export function turnStroke(f,history){
 const scale=turnWidth(f)
 if(!scale||!history?.length)return
 const {p,world,t,aspect=1}=f,height=scale/.65
 const dist=(a,b)=>Math.hypot(...world[a].slice(0,3).map((v,j)=>v-world[b][j]))
 for(const i of [0,1]){
  const s=11+i,e=13+i,h=15+i,sign=i?-1:1
  if(![h,e].every(k=>p[k]?.[3]>.88&&world[k]?.slice(0,3).every(Number.isFinite)))continue
  const reach=dist(s,h)/(dist(s,e)+dist(e,h))
  const x=(p[h][0]-p[s][0])*sign,u=(p[e][0]-p[s][0])*sign
  const y=(p[h][1]-p[0][1])/aspect
  if(!(reach>.8&&x<-.38*height&&x> -1.25*height&&u<-.21*height&&y>-.34*height&&y<.5*height))continue
  for(const r of history){
   if(t-r.t<65||t-r.t>290||r.w<.40*height)continue
   const a=r.arms[i]
   if(Math.hypot(p[0][0]-a.nx0,p[0][1]/aspect-a.ny0)>.55*height)continue
   const drive=(a.x-x)/height,elbow=(a.u-u)/height
   if(a.vis>.82&&a.ev>.82&&reach-a.reach>.12&&drive>.22&&drive<1.05&&elbow>.14&&elbow<.85)return scale
  }
 }
}

// Lower-confidence recovered movements can receive visual feedback while
// remaining ineligible for damage, even on a camera interruption or bell.
export function turnLimit(event,first,measured=first){
 if(event.arc&&!(measured.sampled&&measured.visibility>=.85&&event.confidence>=.4&&measured.commitment>=.50))return 'uncertainArc'
 if(first.turned&&!(first.sampled&&first.reach>=.82&&first.visibility>=.86))return 'uncertainTurn'
 return null
}
