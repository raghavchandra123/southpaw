// One owner of the video stream. Signaling uses the paired data
// channel. Phone inference is a fallback when there is no receiving worker.
import {VideoPeer} from './relay.js?v=60'
// Only retry in response to a live Mac invitation. Failed negotiations leave
// Pixel tracking running until a replacement actually produces a pose.
const retryAfter=[1500,5000,20000,60000]
export class Uplink{
 constructor({send,onLocal,onPreview,now=()=>performance.now(),Peer=VideoPeer,enabled=true}){
  Object.assign(this,{send,onLocal,onPreview,now,Peer,enabled})
  this.running=false;this.loadingAt=-Infinity
 }
 // The Mac repeats this every two seconds while its tracker loads.
 get loading(){return this.now()-this.loadingAt<2600}
 start(stream,info){
  this.close()
  this.running=true
  this.stream=stream
  this.info=info
  this.startAt=this.now()
  this.feedback=null;this.fallback=false;this.recoverAt=null
  this.retryAt=0;this.failures=0
  this.timer=setInterval(()=>this.tick(),400)
  if(!this.enabled)this.local('On-device mode')
  else this.send({type:'hello',streamId:info.streamId})
 }
 reconnected(){
  if(!this.running||!this.enabled)return
  // Losing the authenticated socket also tears down the Mac receiver.
  // WebRTC can still report connected for several seconds afterwards.
  if(this.peer&&this.feedback==null)this.backoff()
  this.disconnect()
  this.feedback=null
  this.recoverAt=this.now()+850
 }
 tick(){
  if(!this.running)return
  const t=this.now()
  if(this.recoverAt!=null&&t>=this.recoverAt)this.startLocal('Restoring Mac tracking')
  if(!this.peer&&!this.fallback&&t-this.startAt>1250)this.local('No Mac video receiver')
  if(this.peer&&(this.feedback==null?t-this.attemptAt>9500:t-this.feedback>2300))this.local('Mac video link stalled')
 }
 invite(host){
  // Never switch an ongoing fight between multiple Mac tabs on the LAN.
  if(!this.running||!this.enabled||!host||this.peer||this.now()<this.retryAt)return
  this.host=host
  const tag=++this.generation
  this.attemptAt=this.now()
  this.feedback=null
  try{
   const p=this.peer=new this.Peer({role:'phone',send:m=>{
    if(tag!==this.generation)return false
    if(m.type==='offer')this.offerId=m.id
    return this.send(m,this.host)
   },
    onState:(s,reason)=>{if(tag===this.generation&&s==='failed')this.local(reason)}})
   p.offer(this.stream,this.info).then(ok=>{if(!ok&&this.peer===p)this.local('Mac video setup failed')})
     .catch(()=>{if(this.peer===p)this.local('WebRTC unavailable')})
  }catch{this.local('WebRTC unavailable')}
 }
 async signal(host,m){
  const peer=this.peer
  if(!peer?.call||this.host!==host||!m||m.id!==peer.call.id)return
  if(m.type==='fallback')return this.local(m.reason)
  if(m.type==='loading'){
   if(this.feedback==null)this.attemptAt=this.loadingAt=this.now()
   return
  }
  if(m.type==='tracked'){
   const t=this.now()
   if(this.feedback==null)this.first=t
   // A single frame followed by another immediate failure is still a
   // failing link. Reward sustained feedback instead of resetting each time.
   if(t-this.first>=3000)this.failures=0
   this.feedback=t;this.fallback=false;this.recoverAt=null
   this.onPreview(m)
   return
  }
  try{await peer.receive(m)}catch{if(this.peer===peer)this.local('Mac connection failed')}
 }
 async report(live){
  if(this.info&&live.tilt!=null)this.info={...this.info,tilt:live.tilt}
  const p=this.peer
  if(!p?.call||this.reporting===p)return
  this.reporting=p
  try{
   const stats=await p.stats()
   if(p===this.peer&&p.call)this.send({type:'info',id:p.call.id,live:{...live,stats}},this.host)
  }catch{}finally{if(this.reporting===p)this.reporting=null}
 }
 disconnect(){
  this.generation=(this.generation||0)+1
  const p=this.peer,id=p?.call?.id??this.offerId
  this.peer=null
  this.offerId=null;this.reporting=null;this.loadingAt=-Infinity
  if(id)try{this.send({type:'cancel',id},this.host)}catch{}
  p?.close()
  this.host=null
 }
 backoff(){
  this.retryAt=this.now()+retryAfter[Math.min(this.failures++,retryAfter.length-1)]
 }
 local(reason){
  if(this.host)this.backoff()
  this.disconnect()
  this.startLocal(reason)
 }
 startLocal(reason){
  this.recoverAt=null
  if(this.running&&!this.fallback){this.fallback=true;this.onLocal(reason)}
 }
 close(){
  this.running=false
  clearInterval(this.timer)
  this.disconnect()
  this.stream=null
 }
}
