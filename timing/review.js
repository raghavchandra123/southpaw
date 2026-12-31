import {visible} from './visible.js?v=60'
import {alignedTiming} from './alignment.js?v=60'
import {stretchEstimate} from './stretch.js?v=60'
import {durationMs} from './estimate.js?v=60'

// Extension duration is a distinct measurement from image-plane speed.
// This readout has no access to damage, hit geometry or opponent state.
const finite=Number.isFinite
const median=x=>x.length?x.slice().sort((a,b)=>a-b)[x.length>>1]:null
export function timingEstimate(trail,i,onset,stage){
 const ms=durationMs(trail,i,onset,stage)
 if(!finite(ms)||ms<45||ms>600)return null
 return ms
}

export function inspect(trail,entry,short=false){
 const {triggerMs,hand}=entry
 const i=Number(hand==='right')
 const data=trail.filter(r=>r.t>=triggerMs-350&&r.t<=triggerMs+240&&r.arms[i]?.vis>=.35)
 const steps=data.slice(1).map((r,k)=>r.t-data[k].t)
 const maxGap=steps.length?Math.max(...steps):null
 const sampleMs=median(steps)
 const estimate=timingEstimate(trail,i,triggerMs,'review')
 const reason=!finite(estimate)?'no estimate':!finite(maxGap)||maxGap>145?'gap':data.length<6?'sparse':null
 // Preserve the original and each intermediate estimate for replay. A
 // missed alignment must never turn into a default extension duration.
 const originalOutMs=reason?null:estimate
 const alignment=reason?null:alignedTiming(trail,i,triggerMs)
 const alignedOutMs=alignment?.duration??null
 const blendedOutMs=finite(alignedOutMs)?167+.5*(alignedOutMs-167)+.25*(originalOutMs-190):null
 // The 600 ms wide profile can include a previous punch. On rotated
 // footage require an isolated stroke before applying its correction.
 const compact=finite(blendedOutMs)&&blendedOutMs>=45&&blendedOutMs<=600?blendedOutMs:null
 const corrected=short?compact:stretchEstimate(trail,i,triggerMs,blendedOutMs,originalOutMs,alignedOutMs)
 const estimatedOutMs=corrected??originalOutMs
 const estimator=reason?null:corrected===null?'profile':'alignment-wide'
 const path=visible(trail,i,triggerMs,estimatedOutMs,alignment)
 return {...entry,visible:path,estimatedOutMs,originalOutMs,alignedOutMs,blendedOutMs,estimator,reason,observations:data.length,
  sampleMs,maxGapMs:maxGap,reviewWaitMs:trail.at(-1).t-triggerMs}
}
// A straight toward the lens can have little lateral movement. Require
// the arm to open and return, with agreement in relative depth and
// elbow extension. Depth is a cross-check, never a speed measurement.
function forwardReview(trail,q,i,instant,short){
 if(!finite(instant)||!trail?.length)return
 const dt=r=>r.t-q.triggerMs
 const path=trail.filter(r=>dt(r)>=-300&&dt(r)<=140)
 if(path.some(r=>!(r.arms[i]?.vis>=.82)))return
 const apex=path.find(r=>r.turned&&dt(r)===0)?.arms[i]
 if(!(apex?.reach>=.85&&apex.depth>1))return
 const back=(r,gap)=>Math.min(apex.reach-r.arms[i].reach,apex.depth-r.arms[i].depth)>gap
 // Find a bracketed minimum in elbow extension immediately before the
 // drive. Reject clips starting halfway through a movement.
 const start=path.filter(r=>dt(r)<-90).reduce((best,r)=>
  !best||r.arms[i].reach<=best.arms[i].reach?r:best,null)
 if(!start||start===path[0]||!back(start,.15)||!path.some(r=>dt(r)>0&&back(r,.05)))return
 const result=inspect(trail,q,short)
 const times=[-dt(start),instant,result.originalOutMs,result.alignedOutMs,result.estimatedOutMs]
 // The observed extension and all estimates must agree to within one
 // capture interval. No extra or inserted frames are eligible.
 if(result.reason||result.maxGapMs>100||!times.every(finite)||
    Math.max(...times)-Math.min(...times)>result.sampleMs)return
 return result
}
export class SpeedReview{
 constructor(){this.pending=[];this.extra=[];this.turnExtra=[]}
 observe(row,target=this.extra){
  if(!finite(row?.t))return
  target.push(row)
  while(target.length>96||row.t-target[0].t>1200)target.shift()
 }
 add(e){
  if(!finite(e.timing?.triggerMs))return
  const entry={triggerMs:e.timing.triggerMs,hand:e.hand,style:e.style,number:e.number,...(e.timing.reviewStyle?{reviewStyle:e.timing.reviewStyle}:{})}
  const i=Number(e.hand==='right')
  const triggerMs=entry.triggerMs
  const turned=!!e.timing.turned
  // Head-on motion with a foreshortened arm can register a punch and
  // aim, while providing too little profile to infer a reliable duration.
  const support=turned?this.turnTrail?.some(r=>{
   const a=r.arms[i]
   return r.turned&&Math.abs(triggerMs-r.t)<=100&&a?.vis>=.82&&
    Math.min(a.x*(i?1:-1),a.e.x*(i?1:-1))>.40*r.w
  }):e.reach>=.86
  const since=triggerMs-this.last
  this.last=triggerMs
  const instant=turned&&!support&&e.style==='straight'&&e.sampled&&e.confidence>=.65?e.timing.initialMs:null
  this.pending.push({entry,triggerMs,turned,support,instant,short:since>0&&since<600})
 }
 retry(trail,context,q,short=false){
  const first=inspect(trail,q,short)
  if(!first.reason||!context.length)return first
  const i=Number(q.hand==='right')
  const extra=context.filter(x=>x.t>=q.triggerMs-500&&x.t<=q.triggerMs+240&&x.arms?.[i]?.vis>.75)
  if(!extra.length)return first
  const merged=[...trail,...extra].sort((a,b)=>a.t-b.t)
  const retry=inspect(merged,q,short)
  if(retry.reason||!finite(retry.alignedOutMs))return first
  return {...retry,estimator:'extended-context',additionalSamples:extra.length,
   profileWithContextMs:retry.originalOutMs,originalOutMs:first.originalOutMs,initialReason:first.reason}
 }
 drain(trail){
  const visible=trail.at(-1)?.t??-Infinity
  const ready=Math.max(visible,this.turnTrail?.at(-1)?.t??-Infinity)
  const tail=this.turnExtra.at(-1)
  const now=Math.max(ready,tail?.t??-Infinity)
  const rows=[]
  while(this.pending.length&&this.pending[0].triggerMs+240<=now){
   const {entry:q,turned,support:early,short,instant}=this.pending[0]
   const i=Number(q.hand==='right'),sign=i?1:-1
   // A straight can finish in rotation after the instant contact sample.
   // Require two visible extensions before using that late evidence.
   const support=early||!turned&&this.turnTrail?.filter(r=>{
    const a=r.arms[i]
    return r.turned&&r.t>q.triggerMs&&r.t<=q.triggerMs+180&&a?.vis>.90&&a.reach>.88&&
     a.x*sign>r.w&&a.e.x*sign>.45*r.w
   }).length>=2
   const lag=now-q.triggerMs
   // Camera frames can outlive the detector's shoulder-width cutoff.
   // A still-visible rotated arm can close an otherwise stale review.
   // Wait for the original estimate first. Post-240ms landmarks never
   // enter the estimator, and cannot contribute to a score.
   const delayed=ready<q.triggerMs+240
   const closing=delayed&&support&&tail?.arms?.[i]?.vis>.75
   if(delayed&&(!closing||lag<325)&&lag<420)break
   if(!delayed&&ready<now&&lag<375)break
   if(!turned&&visible<q.triggerMs+240&&lag<(support?305:420))break
   this.pending.shift()
   if(lag>420){rows.push({...q,estimatedOutMs:null,reason:'interrupted'});continue}
   // A turn-only estimate never displaces a valid ordinary reading.
   const first=!turned&&visible>=q.triggerMs+240?this.retry(trail,this.extra,q):{...q,reason:'turn'}
   if(first.reason&&support&&this.turnTrail?.length){
    const context=closing?[...this.turnTrail,tail]:this.turnTrail
    const full=this.retry(context,this.turnExtra,q,short)
    if(!full.reason){
     rows.push({...full,estimator:'turn-context',initialReason:first.reason,shortContext:short,
      reviewWaitMs:lag,...(closing?{closingMs:tail.t}:{})})
     continue
    }
   }
   const forward=turned&&!support&&!delayed&&forwardReview(this.turnTrail,q,i,instant,short)
   if(forward){
    rows.push({...forward,estimator:'turn-context',initialReason:first.reason,shortContext:short,
     reviewWaitMs:lag,forwardSupport:true})
    continue
   }
   rows.push(first)
  }
  return rows
 }
}
