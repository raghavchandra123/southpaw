// Estimate only the lead of the chosen sample over peak arm extension.
// Positive values may remove a late counter bonus, never create one.
// Do not modify the sampled wrist ray, event timing or ring map.
export function counterLead(trail,i,e){
 if(!e?.sampled||!(e.visibility>=.7)||!['straight','body'].includes(e.style))return 0
 const k=trail.findLastIndex(r=>r.t===e.measuredAt)
 if(k<2)return 0
 const angle=r=>{
  const a=r.arms?.[i]
  return a?.vis>=.5&&a.reach>=0&&a.reach<=1?Math.acos(a.reach):NaN
 }
 const x=trail[k-2],b=trail[k-1],a=trail[k],next=trail[k+1]
 const speed=(p,q)=>q.t>p.t&&q.t-p.t<=110?(angle(p)-angle(q))/(q.t-p.t):NaN
 // Half-angle of elbow bend for similar upper-arm and forearm lengths.
 // Ignore stationary, closing, uncertain, or interrupted measurements.
 const now=speed(b,a),prev=speed(x,b)
 if(!(now>=.0005&&Number.isFinite(prev)))return 0
 const phase=Math.min(1,now/(.8*Math.max(.001,prev,now)))
 let fastest=.001
 for(let n=k-1;n>=0&&a.t-trail[n].t<=195;n--){
  const v=speed(trail[n],trail[n+1])
  if(!Number.isFinite(v))break
  fastest=Math.max(fastest,v)
 }
 // Approximate remaining time at the fastest observed opening rate.
 // Taper the correction if extension is slowing, and cap it at 45 ms.
 let lead=Math.min(45,angle(a)/fastest)*phase*phase
 if(next){
  // A later sample already available to the strike resolver constrains
  // a turning point. Never wait for another frame to make this estimate.
  const retreat=-speed(a,next)
  if(!Number.isFinite(retreat))return 0
  lead=Math.min(lead,(next.t-a.t)*.5)*Math.max(0,Math.min(1,1-retreat/Math.max(.001,now)))
 }
 return lead
}
export function projectedWindow(window,lead){
 if(!window||!(lead>0&&lead<=45))return window
 return {...window,elapsedMs:window.elapsedMs+lead,remainingMs:window.remainingMs-lead}
}
