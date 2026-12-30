// Diagnostic only. Measure the temporal spread of forward elbow motion in ms.
// It is NOT the full duration of a punch and does not measure physical speed.
// Only compare similar strikes from the same camera at a similar sample cadence.
// Pass Shots.trail at settlement. No future samples and no caller mutation.
export function elbowSpread(trail,i,onset,settledAt){
 if(![0,1].includes(i)||!Number.isFinite(onset)||!Number.isFinite(settledAt)||settledAt<onset)return null
 const path=[]
 for(const f of trail){
  if(!Number.isFinite(f?.t)||f.t<onset-315||f.t>settledAt)continue
  const a=f.arms?.[i]
  if(!(a?.vis>=.36)||!(f.w>0))return null
  const x=a?.el?.x-f.mid?.x,y=a?.el?.y-f.mid?.y
  if(!Number.isFinite(x)||!Number.isFinite(y))return null
  const dt=f.t-(path.at(-1)?.absolute??-Infinity)
  if(path.length&&(!(dt>0)||dt>125))return null
  path.push({x,y,absolute:f.t,t:f.t-onset,w:f.w})
 }
 if(path.length<3||path.at(-1).absolute!==settledAt||path[0].t> -110)return null
 let best=0,dx=0,dy=0
 // Estimate the strongest motion direction around initial recognition.
 for(let j=0;j<path.length;j++){
  const a=path[j]
  if(a.t>=100)break
  for(let k=j+1;k<path.length;k++){
   const b=path[k]
   if(b.t< -40)continue
   const score=Math.hypot(b.x-a.x,b.y-a.y)/Math.max(80,b.t-a.t)
   if(score>best){best=score;dx=b.x-a.x;dy=b.y-a.y}
  }
 }
 if(!(Math.hypot(dx,dy)>.12*path.at(-1).w))return null
 // Estimate temporal width via velocity-weighted variance. Include within-
 // interval variance so a single-spanning forward sample is not called instant.
 let weight=0,first=0,second=0
 for(let k=1;k<path.length;k++){
  const a=path[k-1],b=path[k],dt=b.t-a.t
  const v=Math.max(0,((b.x-a.x)*dx+(b.y-a.y)*dy)/dt)
  const mass=v**4*dt,mid=(b.t+a.t)*.5
  first+=mid*mass;second+=(mid**2+dt**2/12)*mass
  weight+=mass
 }
 if(!(weight>0))return null
 const sd=Math.sqrt(Math.max(0,second/weight-(first/weight)**2))
 return Number.isFinite(sd)?sd:null
}
