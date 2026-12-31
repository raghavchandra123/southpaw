// Review-only correction for strokes with a long visible extension.
// The wider context is trained on resampled development poses, with the
// original high-confidence labels weighted ten times each warped sample.
// Its wait is identical to the underlying review and cannot delay a hit.
import {wide} from './stretch-params.js?v=60'
const finite=Number.isFinite
const span=i=>Math.max(0,Math.min(i,21))
export function sequence(trail,hand,triggerMs){
 if(![0,1].includes(hand)||!finite(triggerMs)||!Array.isArray(trail)||!(trail.at(-1)?.t>=triggerMs+240))return null
 const f=trail.filter(x=>x.t<=triggerMs+240&&x.t>=triggerMs-1200)
 if(f.length<5||f[0].t>triggerMs-180||f.at(-1).t<triggerMs+95)return null
 const w=f.map(s=>s.w).sort((a,b)=>a-b)[f.length>>1]
 if(!(finite(w)&&w>0))return null
 const sign=hand===1?-1:1
 const p=[]
 let last=-Infinity
 for(const s of f){
  if(s.t<=last)return null
  const a=s.arms?.[hand]
  if(!s.mid||!a?.h||!a?.el)return null
  const v=[(a.h.x-s.mid.x)*sign/w,(a.h.y-s.mid.y)/w,(a.el.x-s.mid.x)*sign/w,(a.el.y-s.mid.y)/w,a.depth,a.reach,a.vis]
  if(!v.every(finite))return null
  p.push(v);last=s.t
 }
 return Array.from({length:22},(_,i)=>{
  const t=triggerMs-600+i*40
  const j=f.findIndex(r=>r.t>=t)
  if(j===-1)return p.at(-1)
  if(j===0)return p[0]
  const k=(t-f[j-1].t)/(f[j].t-f[j-1].t)
  return p[j].map((v,c)=>p[j-1][c]*(1-k)+v*k)
 })
}
function normalize(d){
 const s=.05+Math.max(...d.map(Math.abs))
 return d.map(y=>y/s)
}
export function features(x){
 if(x?.length!==22||x.some(p=>p.length<7||!p.slice(0,7).every(finite)))return null
 const y=x.map(()=>[])
 const d=n=>x.map((p,i)=>p.slice(0,6).map((q,j)=>x[span(i+n)][j]-q))
 const d1=d(1),d2=d(2)
 const push=v=>v.forEach((z,i)=>y[i].push(z))
 for(const [l,r] of [[0,2],[2,4],[4,6],[0,6]]){
  const v=d1.map(row=>Math.hypot(...row.slice(l,r)))
  push(v);push(normalize(v));push(normalize(d2.map(row=>Math.hypot(...row.slice(l,r)))))
 }
 for(let j=0;j<7;j++)push(x.map(p=>Math.max(-2,Math.min(2,p[j]))))
 for(const delta of [d1,d2])for(let j=0;j<6;j++)push(normalize(delta.map(row=>row[j])))
 return y.map((v,i)=>{
  const a=(i-12)/6
  return [...y[span(i-2)],...y[span(i-1)],...v,...y[span(i+1)],a,a*a]
 })
}
function meanTime(x,beta,priorMs,widthMs){
 if(beta?.length!==126)return NaN
 const score=x.map((p,i)=>p.reduce((s,t,j)=>s+t*beta[j],0)-.5*((40*i-600-priorMs)/widthMs)**2)
 const shift=Math.max(...score)
 let sum=0,weight=0
 for(let j=0;j<22;j++){
  const p=Math.exp(score[j]-shift)
  sum+=p*(40*j-600)
  weight+=p
 }
 return sum/weight
}
export function longDuration(trail,hand,triggerMs,params=wide){
 const f=features(sequence(trail,hand,triggerMs))
 if(!f)return null
 const ms=meanTime(f,params[1],35,60)-meanTime(f,params[0],-155,120)
 return finite(ms)&&ms>=45&&ms<=600?ms:null
}
export function stretchEstimate(trail,hand,triggerMs,blendedMs,profileMs,alignedMs){
 if(!finite(blendedMs)||blendedMs<45||blendedMs>600)return null
 const ms=longDuration(trail,hand,triggerMs)
 // A fast strike after another jab can contain a second extension
 // in the wide window. Only trust a longer stroke when the shorter
 // window independently supports a medium or longer duration.
 const support=Math.max(0,Math.min(1,(blendedMs-150)/30))
 const corrected=ms==null?blendedMs:blendedMs+support*Math.max(0,ms-205)
 return elevated(trail,hand,triggerMs,corrected<=600?corrected:blendedMs,profileMs,alignedMs,ms)
}
// A sustained high hand can make a fast image-plane profile even when the
// endpoint models see a longer stroke. Use only their common excess over
// the profile. A spurious long-window estimate alone cannot add time.
export function elevated(trail,hand,triggerMs,currentMs,profileMs,alignedMs,wideMs){
 if(![currentMs,profileMs,alignedMs,wideMs].every(Number.isFinite))return currentMs
 const delta=Math.min(30,.5*(Math.min(alignedMs,wideMs)-profileMs))
 if(delta<=0)return currentMs
 let count=0,up=0
 for(const r of trail){
  if(r.t<triggerMs-550||r.t>triggerMs+240||!(r.w>0)||!r.arms?.[hand]?.h||!r.mid)continue
  const y=(r.mid.y-r.arms[hand].h.y)/r.w
  if(!Number.isFinite(y))continue
  up+=y; count++
 }
 if(!count)return currentMs
 return Math.min(600,currentMs+delta*Math.max(0,Math.min(1,4*(up/count-.5))))
}
