// A model-only strike may lack a return observation from the base tracker.
// Reconstruct only when the same arm has a continuous visible path.
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)+.65*Math.hypot(a.u-b.u,a.v-b.v)}
function good(a){return a?.vis>.36&&a?.ev>.36}
export function release(history,i,after){
 const last=history.at(-1),end=last.arms[i]
 if(!good(end))return
 let start,reach=0
 for(let j=history.length-2;j>=0;j--){
  const {t,arms,w}=history[j],arm=arms[i]
  if(!good(arm)||t<after+80||last.t-t>250||history[j+1].t-t>145)break
  const travel=distance(arm,end)
  if(travel>reach&&travel>.42*w){reach=travel;start=j}
 }
 if(start==null)return
 const path=history.slice(start).map(r=>({t:r.t,...r.arms[i]}))
 return {path,peak:reach}
}
export function retract(trace,frame,i,elapsed){
 const {path}=trace,arm=frame.arms[i],first=path[0]
 if(!good(arm)||frame.t-path.at(-1).t>145){trace.lost=true;return}
 if(trace.lost||frame.t<=path.at(-1).t)return
 path.push({t:frame.t,...arm})
 const dist=distance(arm,first)
 trace.peak=Math.max(trace.peak,dist)
 if(elapsed<110||dist>trace.peak*.56)return
 const wrist=path.map(a=>Math.hypot(a.x-first.x,a.y-first.y))
 const lift=path.map(a=>Math.max(0,first.v-a.v))
 const primary=Math.max(...wrist)>.5*Math.max(...lift)
 const points=primary?wrist:lift,peak=Math.max(...points)
 if(peak<=.0001)return
 function crossing(r){
  const target=r*peak
  const j=points.findIndex(n=>n>=target)
  const k=j-1
  return {t:path[k].t+(path[j].t-path[k].t)*(target-points[k])/(points[j]-points[k]),j}
 }
 const lo=crossing(.1),hi=crossing(.9)
 const span=path.slice(lo.j-1,hi.j+1)
 return {type:'recover',hand:i?'right':'left',outMs:Math.round(hi.t-lo.t),returnMs:Math.round(frame.t-hi.t),
  samples:span.length,gapMs:Math.round(Math.max(...span.slice(1).map((f,k)=>f.t-span[k].t))),
  timingSource:primary?'wrist':'elbow',speedMps:null}
}
