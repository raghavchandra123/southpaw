// Experimental streaming detector. Uses only the landmarks seen so far.
import {Hands as Motion} from './tracking.js'
import {Featurizer} from './livefilter/model.js'
import {release,retract} from './livefilter/trace.js'
import {Policy,evidence} from './combo-policy.js'
import {Aux} from './combo-motion.js'
const names=['left','right']

export class Hands extends Motion {
 clear(){
  super.clear()
  this.prevState=null
  this.policy=new Policy()
  this.aux=new Aux()
  this.waiting=[null,null]
  if(this.last==null||!this.fx)this.fx=new Featurizer()
 }
 classify(frame,x){return evidence(frame,x,this.fx.history)}
 update(frame){
  const {t}=frame
  if(this.prevState&&this.prevState.t===t){
   const old=this.prevState.r
   return {...old,events:[],guard:old.guard.slice()}
  }
  const pose=super.update(frame),events=[]
  const input=Number.isFinite(t)?this.fx.update(frame):null
  const triggers=[]
  for(const e of pose.events){
   const i=names.indexOf(e.hand)
   if(i<0)continue
   if(e.type==='strike'){
    triggers.push(e)
   }else if(e.type==='recover'&&this.waiting[i]?.base){
    const dt=t-this.waiting[i].t
    if(dt>85&&dt<1100)events.push(e)
    this.waiting[i]=null
   }
  }
  const extra=pose.ready?this.aux.update(this.sides,t):null
  const x=pose.ready&&input?this.classify(frame,input):{t}
  if(x.arms)for(let i=0;i<2;i++)Object.assign(x.arms[i],extra[i])
  if(x.arms){
   for(let i=0;i<2;i++){
    const pending=this.waiting[i]
    if(!pending)continue
    if(t-pending.t>960){this.waiting[i]=null;continue}
    if(pending.trace){
     const r=retract(pending.trace,this.fx.history.at(-1),i,t-pending.t)
     if(r){events.push({...r,style:pending.style});this.waiting[i]=null}
    }
   }
  }
  const before=this.policy.sides.map(s=>s.last)
  // Opt in on recorded frames. Preserve rejected candidates as well as
  // winners so a missed strike can be distinguished from missing tracking.
  if(frame.audit&&x.arms)x.audit=x.arms.map((a,i)=>({
   q:a.q,wrist:a.vis,elbow:a.ev,reach:a.reach,cover:a.cover,
   sinceMs:Number.isFinite(before[i])?t-before[i]:null,trigger:triggers.some(e=>e.hand===names[i])
  }))
  const i=this.policy.update(x,triggers)
  if(x.audit){
   if(i>=0)x.audit[i].accepted=true
   pose.candidates={blocked:!!x.blocked,close:!!x.close,winner:names[i]??null,left:x.audit[0],right:x.audit[1]}
  }
  if(i>=0){
   const s=this.policy.sides[i],a=x.arms[i],base=t-s.trigger<110
   const shape=base?s.source:{type:'strike',hand:names[i],
    style:a.short||a.upper||a.tight?'uppercut':a.bodyHit||a.low||a.body&&!a.head?'body':'straight',
    strength:Math.max(.3,Math.min(1,.14+.25*a.burst+.04*a.speed))}
   this.waiting[i]={base,style:shape.style,t,trace:base?null:release(this.fx.history,i,before[i])}
   events.push({...shape,...(a.arc?{style:a.arc,arc:true}:{}),confidence:a.q,evidence:base?'combined':'pose'})
   pose.guard[i]=false
  }
  pose.events=events
  this.prevState={t,r:pose}
  return pose
 }
}
