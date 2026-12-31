// Experimental timing model. Predicts onset and peak separately using a
// distribution over time. The cue is relative to the preview timestamp.
// This is a review-only diagnostic with a 240 ms look-ahead.
import {model} from './alignment-params.js?v=60'
const finite=Number.isFinite
const span=i=>Math.max(0,Math.min(i,15))
export function sequence(trail,hand,triggerMs){
 if(![0,1].includes(hand)||!finite(triggerMs)||!Array.isArray(trail)||!(trail.at(-1)?.t>=triggerMs+240))return null
 const f=trail.filter(x=>x.t<=triggerMs+240&&x.t>=triggerMs-440)
 if(f.length<5||f[0].t>triggerMs-180||f.at(-1).t<triggerMs+95)return null
 const w=f.map(s=>s.w).sort((a,b)=>a-b)[f.length>>1]
 if(!(finite(w)&&w>0))return null
 const sign=hand===1?-1:1
 const p=[]
 let last=-Infinity
 for(const s of f){
  if(s.t<=last||p.length&&s.t-last>180)return null
  const a=s.arms?.[hand]
  if(!s.mid||!a?.h||!a?.el)return null
  const v=[(a.h.x-s.mid.x)*sign/w,(a.h.y-s.mid.y)/w,(a.el.x-s.mid.x)*sign/w,(a.el.y-s.mid.y)/w,a.depth,a.reach,a.vis]
  if(!v.every(finite))return null
  p.push(v);last=s.t
 }
 return Array.from({length:16},(_,i)=>{
  const t=triggerMs-360+i*40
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
 if(x?.length!==16||x.some(p=>p.length<7||!p.slice(0,7).every(finite)))return null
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
  const a=(i-6)/6
  return [...y[span(i-2)],...y[span(i-1)],...v,...y[span(i+1)],a,a*a]
 })
}
function meanTime(x,beta,priorMs){
 if(beta?.length!==126)return NaN
 const score=x.map((p,i)=>p.reduce((s,t,j)=>s+t*beta[j],0)-.5*((40*i-360-priorMs)/60)**2)
 const shift=Math.max(...score)
 let sum=0,weight=0
 for(let j=0;j<16;j++){
  const p=Math.exp(score[j]-shift)
  sum+=p*(40*j-360)
  weight+=p
 }
 return sum/weight
}
export function timingFromSequence(sequence,params=model){
 const f=features(sequence)
 if(!f)return null
 const onset=meanTime(f,params.on,-130),peak=meanTime(f,params.off,35)
 const duration=peak-onset
 if(!finite(duration)||duration<45||duration>600)return null
 return {onset,peak,duration}
}
export function alignedTiming(trail,hand,triggerMs,params=model){
 return timingFromSequence(sequence(trail,hand,triggerMs),params)
}
