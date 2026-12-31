import {least} from './body-scale.js?v=60'
// A raised arm can open quickly partway through a long reach. Account
// for the whole extension and the fastest elbow opening. Keep the
// visible strike and limit damage only. No additional camera samples.
export function idleReach(trail,onset,i,shot){
 if(!trail?.length||!(shot?.style==='straight'&&shot.reach>.67&&shot.visibility>.70))return null
 const end=trail.at(-1),w=end.w,a=end.arms?.[i],b=end.arms?.[1-i]
 if(!(w>least(.045,end)&&end.t>=onset&&a&&a.y<-.09*w&&b?.e?.y>.25*w))return null
 // A high, off-centre reach with the other arm hanging by the waist
 // provides a second cue. Protect full, fast extensions near head level.
 if(b.y>.70*w&&b.e.y>.36*w&&b.reach>.75&&Math.abs(a.h.x-end.n.x)>.40*w){
  const quiet=movement(trail,onset,i,true)
  if(quiet?.span>=96&&!(a.reach>.95&&a.y>-.85*w&&quiet.span<112&&quiet.angular>5.7))return 'reach'
 }
 // With a raised or moving free hand, insist on a reliable cadence,
 // stable stance, visible resting arm and a clear rising, forward path.
 if(!(shot.observations>=4&&shot.maxGap<90&&shot.commitment<.96))return null
 const path=movement(trail,onset,i,false)
 if(!path||path.span<70)return null
 const {span,angular,progress}=path,f=a.reach
 // Long movements with missing angles are only usable if the other
 // hand is quiet. With angles, combine whole-path and burst evidence.
 if(!Number.isFinite(angular))return span>=128&&path.quiet?'reach':null
 if(!(f>.74&&path.opening>.25))return null
 return 100*f/span+angular/5+progress*f*f/20<1.93?'reach':null
}
function movement(trail,onset,i,low){
 const end=trail.at(-1),w=end.w,b=end.arms[1-i]
 const rows=trail.filter(r=>r.t>=onset-(low?385:430))
 const rest=rows.filter(r=>r.t<=onset-(low?245:275))
 if(rest.length<2)return
 let quiet=true
 for(const [j,row] of rows.entries()){
  const h=row.arms[i],o=row.arms[1-i]
  if(!(h?.vis>.65&&o?.vis>.60&&Math.abs(row.w-w)<.14*w&&
    (!j||row.t>rows[j-1].t&&row.t-rows[j-1].t<115)))return
  const diff=Math.hypot(o.x-b.x,o.y-b.y)/w
  if(!(diff<.24))quiet=false
  if(low?!(quiet&&o.y>.63*w):!(diff<.85&&Math.hypot(row.mid?.x-end.mid?.x,row.mid?.y-end.mid?.y)<.12*w))return
 }
 const coords=r=>{
  const h=r.arms[i],k=Math.max(w,r.w)
  return [h.x/k,h.y/k,h.e.x/k,h.e.y/k,.8*h.depth]
 }
 const base=Array(5).fill(0)
 for(const r of rest)coords(r).forEach((x,j)=>base[j]+=x/rest.length)
 const vector=r=>coords(r).map((x,j)=>x-base[j])
 const dir=vector(end),sq=dir.reduce((s,x)=>s+x*x,0)
 if(!(sq>.19))return
 if(!low&&!(dir[3]<-.20&&dir[4]>.20&&rest.every(r=>Math.hypot(...vector(r))<.22)))return
 const data=rows.map(r=>({t:r.t,a:Math.asin(r.arms[i].reach),p:vector(r).reduce((s,x,j)=>s+x*dir[j],0)/sq}))
 let start,span,angular=0,progress=0
 for(let j=1;j<data.length;j++){
  const a=data[j-1],b=data[j]
  const at=u=>a.t+(b.t-a.t)*(u-a.p)/(b.p-a.p)
  if(!span&&a.p<.2&&b.p>=.2)start=at(.2)
  if(!span&&start!==undefined&&a.p<.8&&b.p>=.8)span=at(.8)-start
  // For roughly equal arm segments, asin(reach) is half the opening
  // angle at the elbow. Ignore single-frame bursts shorter than 75 ms.
  for(let k=0;k<j;k++){
   const dt=b.t-data[k].t
   if(dt<75)continue
   angular=Math.max(angular,1000*(b.a-data[k].a)/dt)
   progress=Math.max(progress,1000*(b.p-data[k].p)/dt)
  }
 }
 if(span>0)return {span,quiet,angular,progress,opening:end.arms[i].reach-rest.at(-1).arms[i].reach}
}
