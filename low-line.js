import {least} from './body-scale.js?v=60'
// A straight traveling down from a high guard can leave the elbow below
// the shoulder throughout. In that case the first large upward motion is
// often the return. Look instead for a fast opening of one folded arm.
export function lowLine(history,i,a,b){
 if(!(a.vis>.73&&a.ev>.73&&a.q>.085&&a.q>b.q*1.5&&a.extension>.30&&
    a.reach>.90&&b.reach<.72&&a.shift<.46&&a.zf>.10&&a.elbow>.10&&
    a.speed>3.9&&a.burst>.60&&a.height>.12&&a.height<2&&a.yHead>.5&&
    a.yHead<2.7&&a.xHead<1.12&&a.fore<1.05&&!a.cover))return false
 const z=history?.at(-1),p=z?.arms[i],o=z?.arms[1-i]
 if(!(p?.deep>.34&&p.ez3>.09&&o.vis>.60&&o.ev>.60))return false
 for(const row of history){
  const dt=z.t-row.t
  if(dt<70||dt>178)continue
  const q=row.arms[i],other=row.arms[1-i],w=Math.max(row.w,z.w,least(.054,z))
  if(q.vis>.7&&q.ev>.7&&q.reach<.65&&q.ny<.64*w&&q.v>.22*w&&
     p.reach-q.reach>Math.max(.34,.00295*dt)&&p.y-q.y>.31*w&&
     (p.deep-q.deep>.08||a.height>.94&&a.extension>.40&&a.speed>7&&p.deep>.32)&&p.zf-q.zf>.065&&
     Math.hypot(o.x-other.x,o.y-other.y)<.48*w&&o.ny<.90*w&&
     (Math.hypot(p.u-q.u,p.v-q.v)>.11*w||p.deep-q.deep>.32&&p.ez3>.28))return !bendsDown(history,z)
 }
 return false
}

// During a floor reach the shoulders sink, the visible trunk shortens,
// and the face moves back relative to the shoulders. In a level change
// the hips descend with the shoulders. Use a pre-stroke average so
// turning one shoulder or moving one arm is not itself a veto.
function bendsDown(history,z,strict=false){
 const rest=history.filter(r=>z.t-r.t>210)
 if(!rest.length)return false
 const mean=(r,f)=>(f(r.arms[0])+f(r.arms[1]))*.5
 const loss=f=>rest.reduce((s,r)=>s+mean(r,f),0)/rest.length-mean(z,f)
 const w=Math.max(least(.055,z),z.w),trunk=loss(h=>h.hrough)/w
 const drop=-loss(h=>h.ny0+h.sy)/w
 // Subtract wrist depth from both terms to leave nose-to-shoulder
 // depth in arm lengths, independent of advancing the hand.
 const head=h=>h.deep-h.zf
 const face=loss(head)
 // A low wrist may accompany a real crouch, so require stronger
 // combined evidence on otherwise supported downward straights.
 if(strict)return drop>.03&&trunk>0&&face>0&&trunk+face>.14
 // With an already lowered head its depth shift can be small.
 // Require a larger shortening of the trunk in that case.
 return drop>.03&&trunk>.015&&(face>.01&&trunk+face>.085||
  trunk>.06&&mean(z,head)<.20)
}


// A second low-straight path can still accept a floor reach.
// Protect confident punches and wrists traveling across the torso.
export function reachingFloor(history,i,a){
 const z=history?.at(-1),h=z?.arms[i]
 return a.q<.28&&h?.wy>.30&&Math.abs(h.wx)<.18&&bendsDown(history,z,true)
}

// When the forearm crosses the torso, the depth landmarks can swap
// order. Use the image path and the opening elbow together to recognise
// a punch that goes inward and down from guard. Keep floor reaches out.
export function downCross(history,i,a,b){
 if(!(a.body&&!a.cover&&a.vis>.62&&a.ev>.60&&a.reach>.87&&a.speed>5.4&&
   a.burst>.61&&a.elbow>.21&&a.q>.36&&b.q<.145&&b.reach<.85&&
   a.yHead>.54&&a.yHead<1.68&&a.xHead<.55&&a.shift<.58))return false
 const z=history.at(-1),p=z.arms[i]
 if(!(p.wx<-.20&&p.wy>.32&&p.y>p.v&&p.u<.12*z.w))return false
 return history.some(r=>{
  const dt=z.t-r.t,q=r.arms[i],w=Math.max(least(.048,z),r.w,z.w)
  if(!(dt>=70&&dt<=192&&q.vis>.56&&q.ev>.53&&q.reach<.81&&q.ny<.73*w))return false
  return p.reach-q.reach>.13&&q.x-p.x>.28*w&&q.u-p.u>.14*w&&
   p.y-q.y>.32*w&&q.deep>.36&&p.depth-q.depth>.055&&Math.abs(q.ny0-p.ny0)<.26*w
 })&&!bendsDown(history,z)
}
