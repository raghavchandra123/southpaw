import {least} from './body-scale.js?v=60'
// Called only on settlement. The first visual response and punch count are
// unaffected. A highly ambiguous motion can make contact without power.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const armDist=(a,b)=>dist(a,b)+.48*dist(a.e,b.e)
export function powerLimit(trail,onset,i,shot){
 const k=trail.findLastIndex(r=>r.t===onset)
 const before=trail[k-1],row=trail[k],after=trail[k+1]
 if(!before||!row||!after||!before.arms[i]||!row.arms[i]||!after.arms[i])return null
 const w=row.w,a=before.arms[i],b=row.arms[i],c=after.arms[i]
 // Sparse video can put an entire fast jab inside three images. In that
 // case insist on a stationary arm before the spike and a near-exact return.
 const window=after.t-before.t,earlier=trail[k-2]
 const steady=earlier?.arms[i]&&before.t-earlier.t<130&&armDist(earlier.arms[i],a)<.08*w
 if(armDist(a,b)>.65*w&&armDist(c,b)>.65*w&&
    (window<170&&armDist(a,c)<.15*w||window<200&&steady&&armDist(a,c)<.07*w))return 'spike'
 // Compare joint angles through a stable stance. A turning shoulder can
 // move both elbows in the image during a legitimate combination.
 const t=trail.at(-1)
 const path=trail.filter(r=>r.t>=onset-240&&r.arms.every(Boolean))
 if(path.length<3||path.some(r=>dist(r.mid,t.mid)>.12*w||Math.abs(r.w/w-1)>.10))return null
 const still=path.every(r=>dist(r.mid,t.mid)<.05*w&&Math.abs(r.w/w-1)<.06)
 let opening=0,retraction=0,linked=false,lifted=false,extended=false,bothOut=false
 const recoil=[0,0]
 let bent=path[0]
 const pair=(a,b,fn)=>Math.min(fn(a.arms[0],b.arms[0]),fn(a.arms[1],b.arms[1]))
 for(let j=1;j<path.length;j++){
  const q=path[j],prev=path[j-1]
  const gap=q.t-prev.t
  if(gap<=0||gap>140)return null
  // Reach is the shoulder-to-wrist distance as a fraction of the two
  // arm segments. This checks elbow unfolding even head-on, independent
  // of the fist's apparent speed in the image.
  for(const side of [0,1])recoil[side]+=Math.max(0,prev.arms[side].reach-q.arms[side].reach)
  // Start at the most bent elbow. Motion back into guard before launch
  // must not make a subsequent slow extension look like a fresh jab.
  if(q.arms[i].reach<bent.arms[i].reach){bent=q;retraction=0}
  else retraction+=Math.max(0,prev.arms[i].reach-q.arms[i].reach)
  for(let u=j-1;u>=0;u--){
   const r=path[u],dt=q.t-r.t
   if(dt<50)continue
   opening=Math.max(opening,100*(q.arms[i].reach-r.arms[i].reach)/dt)
  }
  if(q.t<onset-140)continue
  if(q.arms[0].reach+q.arms[1].reach>1.68)extended=true
  if(q.arms.every(a=>a.reach>.84&&a.e.y<.40*w))bothOut=true
  for(const p of path){
   if(p.t>=Math.min(q.t,onset)-45)break
   const openingBoth=pair(q,p,(a,b)=>a.reach-b.reach)
   const risingBoth=pair(q,p,(a,b)=>b.e.y-a.e.y)/w
   if(openingBoth>.10)linked=true
   if(risingBoth>.20)lifted=true
   // For a staggered shove the trailing arm starts to extend before
   // either side retracts. Preserve fast one-twos with visible recoil.
   if(still&&openingBoth>.22&&risingBoth>.08&&Math.max(...recoil)<.045)return 'push'
  }
 }
 if(extended&&lifted&&linked||bothOut&&still)return 'push'
 // A slow, sustained, one-way extension is a reach. Do not extrapolate
 // this from a short sequence, already straight arm, hook or uppercut.
 if((shot.style==='straight'||shot.style==='body')&&shot.observations>=3&&
   shot.reach>.78&&shot.excursion<1.2&&opening<.28&&retraction<.04&&
   t.t-bent.t>=200&&t.arms[i].reach-bent.arms[i].reach>.12)return 'reach'
 return null
}

// These checks operate at settlement, so a weakly supported gesture may be
// logged as a tap without awarding damage. No additional camera frames.
export function extendedReach(trail,onset,i,shot){
 if(!trail?.length||!Number.isFinite(onset)||!(shot?.visibility>.60&&shot.observations>=3))return null
 const t=trail.at(-1)
 if(!t?.arms?.[i]||!(t.w>least(.03,t)&&t.t>onset&&t.t-onset<=180))return null
 const reliable=(q,j,path,maxGap)=>q.arms?.[i]?.vis>.6&&Number.isFinite(q.arms[i].reach)&&
   (!j||q.t>path[j-1].t&&q.t-path[j-1].t<=maxGap)
 const straight=shot.style==='straight'||shot.style==='body'
 // A sustained, straight arm then a closing elbow and a hand returning
 // toward the face looks like an uppercut on an upward-facing camera.
 if(shot.style==='uppercut'&&shot.reach<.58){
  const series=trail.filter(r=>r.t>=onset-430)
  if(series.length>=6&&series.every((q,j)=>reliable(q,j,series,115))){
   const first=series.findIndex(q=>q.arms[i].reach>.88)
   let end=first
   while(end>=0&&series[end+1]?.arms[i]?.reach>.87)end++
   if(first>=0&&series[end].t-series[first].t>=105&&t.t-series[end].t<390){
    const held=series[end].arms[i],now=t.arms[i]
    const rebound=series.slice(end+1).some((r,j)=>r.arms[i].reach-series[j+end].arms[i].reach>.055)
    if(!rebound&&held.depth-now.depth>.42&&held.y-now.y>.65*t.w&&held.reach-now.reach>.36)return 'reach'
   }
  }
 }
 if(!(straight&&shot.reach>.76&&shot.excursion<1.05))return null
 const path=trail.filter(r=>r.t>=onset-255)
 if(path.length<5||t.t-path[0].t<195)return null
 if(!path.every((q,j)=>reliable(q,j,path,90)&&Math.abs(q.w/t.w-1)<=.10&&
     Math.hypot(q.mid?.x-t.mid?.x,q.mid?.y-t.mid?.y)<=.10*t.w))return null
 // Estimate the fastest opening over 90+ ms. At high frame rates small
 // tracking errors over a single interval can look like a burst of speed.
 for(let j=0;j<path.length;j++){
  const q=path[j]
  for(let k=0;k<j;k++){
   const dt=q.t-path[k].t,dr=q.arms[i].reach-path[k].arms[i].reach
   if(dr<-.045||dt>=90&&dr*100/dt>.28)return null
  }
 }
 if(t.arms[i].reach-path[0].arms[i].reach>.28)return 'reach'
 return null
}
// A long downward reach can travel a large distance on screen. Require a
// sustained, one-way descent from guard, without any quick part of the path.
// The off hand must be quiet in the closing part of the motion. A previous
// punch may still be returning at the start of a deliberate reach.
export function slowDescent(trail,onset,i,shot){
 if(!(shot?.style==='body'&&shot.reach>.85&&shot.elbowTravel<.38&&shot.visibility>.72))return null
 const last=trail?.at(-1),w=last?.w
 if(!(w>least(.04,last)&&last.t>onset&&last.t-onset<=110))return null
 const path=trail.filter(r=>r.t>=onset-460)
 if(path.length<6||last.t-path[0].t<350)return null
 const other=last.arms?.[1-i]
 if(!other)return null
 let low=Infinity,high=-Infinity,fastest=0,returning=false,extended=false
 for(let j=0;j<path.length;j++){
  const q=path[j],a=q.arms?.[i],b=q.arms?.[1-i]
  if(!(a?.vis>.68&&b?.vis>.65&&Math.abs(q.w-w)<.12*w&&
    Math.hypot(q.mid?.x-last.mid?.x,q.mid?.y-last.mid?.y)<.18*w))return null
  if(b.reach>.84&&b.reach-other.reach>.28)extended=true
  if(Math.hypot(other.x-b.x,other.y-b.y)>=.2*w){
   if(last.t-q.t<150||!(other.reach<.65))return null
   returning=true
  }
  if(j&&!(q.t>path[j-1].t&&q.t-path[j-1].t<=95))return null
  if(high-a.y>.08*w)return null
  low=Math.min(low,a.y)
  high=Math.max(high,a.y)
  for(let k=0;k<j;k++){
   const dt=q.t-path[k].t
   if(dt>=90)fastest=Math.max(fastest,(a.y-path[k].arms[i].y)/dt)
  }
 }
 if(returning&&!extended)return null
 const span=high-low
 // Preserve strikes with a sharp burst, including those prepared slowly.
 if(!(span>w&&low<0&&fastest*1000<=4*span))return null
 // Ignore noisy start and end positions. Estimate the time taken to move
 // through the middle 80 percent by interpolating within visible samples.
 function crossing(fraction){
  const y=low+fraction*span
  for(let j=1;j<path.length;j++){
   const a=path[j-1],b=path[j],u=a.arms[i].y,v=b.arms[i].y
   if(u<y&&v>=y)return a.t+(b.t-a.t)*(y-u)/(v-u)
  }
 }
 return crossing(.9)-crossing(.1)>=(returning?235:225)?'reach':null
}
// Slow projected reaches can appear fast on individual noisy frames, and
// settlement can occur just before full extension or after a dropped frame.
// Measure central travel times at three nested distances. A cosine ramp is
// only a reference for converting distance fractions to comparable times.
export function sustained(trail,onset,i,shot){
 if(!(shot?.style==='body'&&shot.reach>.80&&shot.visibility>.78&&shot.elbowTravel<.36))return null
 const last=trail?.at(-1),w=last?.w
 if(!(w>least(.04,last)&&last.t>onset&&last.t-onset<=150))return null
 const path=trail.filter(r=>r.t>=onset-460)
 if(path.length<6||last.t-path[0].t<350||!(last.arms?.[1-i]?.reach<.63))return null
 let end=0,high=-Infinity,low=Infinity,fast=0
 for(let j=0;j<path.length;j++){
  const q=path[j],a=q.arms?.[i],b=q.arms?.[1-i]
  if(!(a?.vis>.70&&b?.vis>.65&&Math.abs(q.w-w)<.15*w&&
      Math.hypot(q.mid?.x-last.mid?.x,q.mid?.y-last.mid?.y)<.18*w))return null
  if(last.t-q.t<125&&b.reach>.7)return null
  if(j&&!(q.t>path[j-1].t&&q.t-path[j-1].t<=150))return null
  if(a.y>high){end=j;high=a.y}
  low=Math.min(low,a.y)
 }
 const peak=path[end],span=high-low
 if(!(span>w&&low<0&&end>=4&&last.t-peak.t<=150))return null
 // A missing frame during extension can hide the fastest part of a punch.
 const interval=(peak.t-path[0].t)/end
 let max=-Infinity
 for(let j=0;j<=end;j++){
  const q=path[j],y=q.arms[i].y
  if(max-y>.10*w||j&&q.t-path[j-1].t>Math.min(110,1.65*interval))return null
  max=Math.max(max,y)
  for(let k=0;k<j;k++){
   const dt=q.t-path[k].t
   if(dt>=100)fast=Math.max(fast,(y-path[k].arms[i].y)/dt)
  }
 }
 // A hand still moving down at the decision can be short of full reach.
 // Allow a small additional distance only when the elbow is still bent.
 const width=span*(1+Math.min(.10,Math.max(0,.96-peak.arms[i].reach)))
 if(fast*1000>4.25*width)return null
 function at(u){
  const y=low+u*width
  for(let j=1;j<=end;j++){
   const a=path[j-1],b=path[j],p=a.arms[i].y,q=b.arms[i].y
   if(p<y&&q>=y)return a.t+(b.t-a.t)*(y-p)/(q-p)
  }
 }
 const dur=[.10,.15,.20].map(k=>(at(1-k)-at(k))/(1-2*Math.acos(1-2*k)/Math.PI)).sort((a,b)=>a-b)
 // Give a finished, nearly straight arm more margin than a short reach.
 const full=Math.min(1,Math.max(0,(peak.arms[i].reach-.94)/.04))
 return dur[1]>=390+40*full?'reach':null
}
// Guard-height detections just after a low straight can be the return
// stroke. Require continuous visible elbow closure and no fresh advance
// after the previous near-full extension. This does not use a cooldown.
export function returnStroke(trail,onset,i,shot,previous){
 if(!(shot?.style==='uppercut'&&shot.reach<.55&&shot.visibility>.76&&
    Number.isFinite(previous)&&onset-previous>=145&&onset-previous<=370))return null
 const last=trail?.at(-1)
 if(!last||last.t<=onset||last.t-onset>115)return null
 const path=trail.filter(r=>r.t>=previous)
 if(path.length<5||path[0].t!==previous)return null
 let far=0
 for(let j=0;j<path.length;j++){
  const r=path[j],a=r.arms?.[i]
  if(!(a?.vis>.70&&Math.abs(r.w/last.w-1)<.13&&(!j||r.t>path[j-1].t&&r.t-path[j-1].t<100)))return null
  if(a.reach>path[far].arms[i].reach)far=j
 }
 const start=path[far],extended=start.arms[i],now=last.arms[i]
 if(!(start.t-previous<110&&extended.reach>.90&&extended.y>.50*last.w&&
      extended.depth-now.depth>.50&&now.reach<.56&&now.y<-.05*last.w&&
      extended.y-now.y>last.w&&onset-start.t>120))return null
 let low=extended.reach,minY=extended.y,minDepth=extended.depth
 for(let j=far+1;j<path.length;j++){
  const a=path[j].arms[i]
  if(a.reach-low>.08||a.depth-minDepth>.15||a.y-minY>.12*last.w)return null
  low=Math.min(low,a.reach)
  minY=Math.min(minY,a.y)
  minDepth=Math.min(minDepth,a.depth)
 }
 // A frame before the alleged uppercut must already show the
 // folded arm at guard, without a new rise through the guard line.
 const prior=path.findLast(r=>r.t<onset)
 if(!prior||onset-prior.t>85||prior.arms[i].reach>.56||
    prior.arms[i].y>-.10*last.w||Math.abs(now.y-prior.arms[i].y)>.15*last.w)return null
 return 'reach'
}
