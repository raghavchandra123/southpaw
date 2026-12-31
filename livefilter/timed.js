// Integrate by calling withClassifier(Hands) once, using the existing Hands
// implementation for guard, head, gesture geometry and clean timing metrics.
import {release,retract} from './trace.js?v=60'
import forest from './weights.js?v=60'
import nets from './mlp-weights.js?v=60'
import {Featurizer,predict,movement} from './model.js?v=60'
import {sizeOf} from '../body-scale.js?v=60'
const sides=['left','right']
function network(x,[mu,scale,W,V,b,bias]){
 const h=b.slice()
 for(let j=0;j<x.length;j++){
  const v=Math.min(3.5,Math.max(-3.5,(x[j]-mu[j])/scale[j]))
  for(let k=0;k<h.length;k++)h[k]+=v*W[j][k]
 }
 let z=bias[0]
 for(let k=0;k<h.length;k++)if(h[k]>0)z+=h[k]*V[k][0]
 return 1/(1+Math.exp(-z))
}
export function probability(x){
 let v=0
 for(const net of nets)v+=network(x,net)
 return .5*v/nets.length+.5*predict(forest,x)
}
export function cover(f,i) {
 const {p,world,aspect=1}=f
 const dist=(a,b)=>Math.hypot((p[a][0]-p[b][0])*aspect,p[a][1]-p[b][1])
 const w=Math.max(.08*sizeOf(f),dist(11,12))
 const wrist=dist(0,15+i)/w,other=dist(0,16-i)/w
 // One arm pointing out while the other glove braces against the cheek.
 if(other>1.8 && wrist<.65)return true
 if(![0,11+i,13+i,15+i,19+i].every(k=>world?.[k]?.length>=3))return false
 const metric=(a,b)=>Math.hypot(...world[a].slice(0,3).map((v,k)=>v-world[b][k]))
 const arm=metric(11+i,13+i)+metric(13+i,15+i)
 // A hand sweeping across the face is often mistaken for a thrown hook.
 return wrist<.62 && metric(0,15+i)<.50*arm && metric(0,19+i)<.58*arm
}
export function kicking(p,size=1){
 if(!p?.[24]||!p[23])return false
 const height=Math.max(.04*size,(p[23][1]+p[24][1]-p[11][1]-p[12][1])*.5)
 return [0,1].some(i=>p[25+i]?.[3]>.4 && p[25+i][1]-p[23+i][1]<.32*height)
}
export class PunchFilter{
 constructor(){
  this.fx=new Featurizer()
  this.sides=sides.map(()=>({last:-Infinity,trigger:-Infinity,locked:false,pending:false,source:null}))
  this.last=null
 }
 update(frame,pose,raw){
  const {t,p}=frame
  if(!Number.isFinite(t))return []
  if(t===this.last)return []
  if(this.last!==null&&(t<this.last||t-this.last>290))Object.assign(this,new PunchFilter())
  this.last=t
  if(!Number.isFinite(frame.aspect??1)||(frame.aspect??1)<=0)return []
  const x=this.fx.update(frame)
  const events=[]
  for(const e of pose.events){
   const s=this.sides[sides.indexOf(e.hand)]
   if(!s)continue
   if(e.type==='strike'){
    s.trigger=t
    s.source=e
    if(s.pending && t-s.last>145)s.pending=false
    if(s.pending)s.trace=null
   }else if(s.pending && t-s.last<1100 && (e.type==='recover'||e.type==='reject') && t-s.last>=90){
    events.push(e)
    s.pending=false
    s.trace=null
   }
  }
  if(!x||!pose.ready)return events
  for(const [i,s] of this.sides.entries()){
   if(!s.pending)continue
   if(t-s.last>960){s.pending=false;continue}
   if(!s.trace)continue
   const r=retract(s.trace,this.fx.history.at(-1),i,t-s.last)
   if(r){events.push({...r,style:s.style});s.trace=null;s.pending=false}
  }
  const q=raw??x.map(probability)
  const blocked=kicking(p,sizeOf(frame))
  // With both hips far below the crop, wrist and elbow depth drift.
  // Defer to the existing short-range tracker in that framing.
  const close=p[23]?.[1]>1.15 && p[24]?.[1]>1.15
  for(const i of q[0]>=q[1]?[0,1]:[1,0]){
   const s=this.sides[i],op=this.sides[1-i]
   if(q[i]<.16)s.locked=false
   if(blocked||cover(frame,i)||s.locked||t-s.last<255||t-op.last<135||!close&&q[i]<q[1-i]*.85)continue
   const supported=t-s.trigger<=95
   const m=movement(x[i])
   const pulse=m.speed>4.2&&m.elbow>.2&&m.y<.8
   // Prefer the fast tracker for clear isolated movement. Demand stronger
   // learned support during a head turn or body slip.
   const isolated=supported&&s.source.confidence>.85&&m.speed>6&&m.dominance>.9
   const following=t-op.last<480 && m.elbow>.2 && m.dominance>.65
   const threshold=m.shift>=.2 ? .50 : isolated ? .05 : following ? .20 : .40
   if(!(supported&&(q[i]>=threshold||close) || !close&&q[i]>=(following?.50:.6)&&pulse))continue
   const shape=supported?s.source:{type:'strike',hand:sides[i],style:m.body&&!m.head?'body':'straight',
     strength:Math.max(.3,Math.min(1,.14+.25*m.burst+.04*m.speed))}
   events.push({...shape,confidence:q[i],evidence:supported?'combined':'pose'})
   s.trace=supported?null:release(this.fx.history,i,s.last)
   s.style=shape.style
   s.locked=s.pending=true
   s.last=t
   pose.guard[i]=false
  }
  return events
 }
}
export function withClassifier(Hands){
 return class LearnedHands extends Hands {
  clear(){
   super.clear()
   this.prevState=null
   const prior=this.punchFilter
   this.punchFilter=new PunchFilter()
   // Recentring the guard should not erase the recent motion measurements.
   if(prior&&this.last!=null)this.punchFilter.fx=prior.fx
  }
  update(frame){
   if(this.prevState&&this.prevState.t===frame.t){
    return {...this.prevState.pose,guard:this.prevState.pose.guard.slice(),events:[]}
   }
   const pose=super.update(frame)
   pose.events=this.punchFilter.update(frame,pose)
   this.prevState={t:frame.t,pose}
   return pose
  }
 }
}
