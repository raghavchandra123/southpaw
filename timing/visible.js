import {least} from '../body-scale.js?v=60'
// Review only. Signed image displacement in shoulder spans, projected
// pace in spans per second. The aligned peak is relative to triggerMs.
// Never turn a missing endpoint into an extrapolated fist location.
const finite=Number.isFinite
function center(sample){
 const {W,F,width}=sample
 if(![W?.[0],W?.[1],F?.[0],F?.[1],width].every(finite)||width<least(.04,sample)||width>1)return null
 const x=F[0]-W[0],y=F[1]-W[1]
 const k=.75*Math.min(1,.45*width/Math.max(1e-5,Math.hypot(x,y)))
 return [W[0]+k*x,W[1]+k*y]
}
function at(path,t){
 const j=path.findIndex(p=>p.t>=t)
 if(j<0)return null
 const b=path[j]
 if(b.t===t)return b.xy
 if(j===0)return null
 const a=path[j-1],k=(t-a.t)/(b.t-a.t)
 return a.xy.map((x,i)=>x+(b.xy[i]-x)*k)
}
export function visible(trail,i,triggerMs,durationMs,alignment,weights=pathCoefficients,inspect){
 if(!Array.isArray(trail)||!finite(triggerMs)||![0,1].includes(i)||
    !finite(durationMs)||durationMs<45||durationMs>600||
    !finite(alignment?.peak)||alignment.peak< -360||alignment.peak>240||
    !(trail.at(-1)?.t>=triggerMs+240))return null
 const path=[],widths=[]
 for(const row of trail){
  if(!finite(row?.t)||row.t<triggerMs-500||row.t>triggerMs+240)continue
  const arm=row.arms?.[i],s=arm?.fist
  // A sharply turned torso can briefly reduce shoulder span below the
  // normal fist sampler's minimum. On the high-visibility retry only,
  // use the arm's existing wrist/finger centroid for the missing sample.
  const narrow=!s&&arm?.vis>.75&&row.w>=least(.025,row)&&row.w<least(.04,row)&&[arm.h?.x,arm.h?.y].every(finite)
  if(!narrow&&(!s||s.t!==row.t))continue
  const xy=narrow?[arm.h.x,arm.h.y]:center(s)
  if(!xy)continue
  if(path.length&&row.t<=path.at(-1).t)return null
  const detail=[...xy,arm.el?.x,arm.el?.y,row.mid?.x,row.mid?.y,narrow?0:s.F[0]-s.W[0],narrow?0:s.F[1]-s.W[1]]
  path.push({t:row.t,xy,narrow,detail})
  if(row.t>=triggerMs-320&&row.t<=triggerMs)widths.push(narrow?row.w:s.width)
 }
 if(path.length<4||!widths.length)return null
 widths.sort((a,b)=>a-b)
 const span=Math.max(least(.04,trail.at(-1)),(widths[(widths.length-1)>>1]+widths[widths.length>>1])/2)
 const peakMs=triggerMs+alignment.peak,startMs=peakMs-durationMs
 const a=at(path,startMs),b=at(path,peakMs)
 if(!a||!b)return null
 let maxGapMs=0,samples=1
 for(let j=1;j<path.length;j++){
  if(path[j].t<=startMs||path[j-1].t>=peakMs)continue
  maxGapMs=Math.max(maxGapMs,path[j].t-path[j-1].t)
  samples++
 }
 if(maxGapMs>145)return null
 const rawDx=(b[0]-a[0])/span,rawDy=(b[1]-a[1])/span
 // Only an aligned review is calibrated. A fixed-window comparison or a
 // missing timing fit retains its original, uncorrected displacement.
 const raw=[rawDx,rawDy]
 const [dx,dy]=finite(alignment.duration)&&weights
  ?correctedPath(path,startMs,peakMs,span,raw,weights,inspect):raw
 const pace=Math.hypot(dx,dy)*1000/durationMs
 return finite(pace)?{pace,dx,dy,rawDx,rawDy,rawPace:Math.hypot(rawDx,rawDy)*1000/durationMs,span,startMs,peakMs,durationMs,samples,maxGapMs,narrowSamples:path.filter(s=>s.narrow).length}:null
}

// Linear calibration of image displacement. Fit on earlier high-confidence
// frontal references only. The same coefficients apply to both coordinates.
// Never shift the timing markers or alter the pre-impact gameplay signal.
// Standalone runtime coefficients. See eval/visible-path-fit.js for the
// offline regeneration and channel exclusions. No evaluation inputs at runtime.
export const pathCoefficients=Object.freeze([0.010683695, -0.25630159, -0.094482295, 0.137024059, -0.34294928, 0.5216769, -0.110920141, 0.082933962, -0.063256415, 0.079347334, 0.392677365, 0.354512602, -0.170497599, -0.026270421, 0.043260089])
function correctedPath(path,start,peak,span,raw,weights,inspect){
 const lo=Math.max(start-90,path[0].t)
 const hi=Math.min(peak+90,path.at(-1).t)
 const full=[]
 for(let i=0;i<path.length;i++){
  const p=path[i]
  if(i&&p.t>lo&&path[i-1].t<hi&&p.t-path[i-1].t>145)return raw
  if(!p.detail?.every(finite))return raw
  full.push({t:p.t,xy:p.detail})
 }
 const feature=[[],[]]
 for(const time of [start,peak]){
  const atTime=at(full,time)
  for(const dt of [-90,-40,40,90]){
   const other=at(full,Math.min(hi,Math.max(lo,time+dt)))
   for(let j=0;j<2;j++)feature[j].push((other[j]-atTime[j])/span)
  }
  for(let j=0;j<2;j++)feature[j].push((atTime[j]-atTime[2+j])/span,
   (atTime[j]-atTime[4+j])/span,2*atTime[6+j]/span)
 }
 for(let j=0;j<2;j++)feature[j].push(raw[j])
 inspect?.(feature)
 const delta=feature.map(v=>v.reduce((s,x,i)=>s+weights[i]*x,0))
 if(!delta.every(finite))return raw
 const distance=Math.hypot(...raw)
 let gain=Math.min(1,.10*distance/(.001+Math.hypot(...delta)))
 // Large hooks and other curved paths already have shorter endpoint
 // displacements than their arc length. Avoid compounding this effect.
 if(distance>.25&&Math.hypot(raw[0]+gain*delta[0],raw[1]+gain*delta[1])<distance){
  let prev=at(path,start),arc=0
  for(const p of path){
   if(p.t<=start||p.t>=peak)continue
   arc+=Math.hypot(p.xy[0]-prev[0],p.xy[1]-prev[1])
   prev=p.xy
  }
  const end=at(path,peak)
  arc+=Math.hypot(end[0]-prev[0],end[1]-prev[1])
  const bend=Math.max(0,Math.min(1,(arc/(span*distance)-1.1)/.1))
  gain*=1-bend*Math.min(1,(distance-.25)/.5)
 }
 // Use the calibrated magnitude only. The observed direction and both
 // review times stay unchanged, including for near-zero displacement.
 if(!(distance>0))return raw
 let scale=Math.hypot(raw[0]+gain*delta[0],raw[1]+gain*delta[1])/distance
 // An early window can clip a fast extension. Compare the same-duration
 // chords shifted 40 ms later and earlier along the observed direction.
 // Only compact shots with both windows fully sampled can use this check.
 const duration=peak-start
 if(distance>.05&&distance<1.5&&duration<200&&lo<=start-40&&hi>=peak+40){
  const unit=x=>Math.max(0,Math.min(1,x))
  const growth=feature.reduce((sum,v,j)=>sum+raw[j]*(v[9]-v[8]-v[2]+v[1]),0)/(distance*distance)
  const compact=unit((distance-.05)/.15)*unit(1.5-distance)*unit((200-duration)/40)
  scale+=(1.1-scale)*compact*unit((growth-.15)/.20)
 }
 return finite(scale)?raw.map(x=>x*scale):raw
}
