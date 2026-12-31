// The Pixel's video reaches the Mac twice: decoded on arrival, and again after
// Chrome's receive buffer. EarlyVideo delivers the first copy. FramePaths lets
// exactly one of the two feed the game.
const newer=(a,b)=>((a-b)|0)>0
const spawn=()=>new Worker(new URL('./early-worker.js?v=60',import.meta.url),{type:'module',name:'Southpaw video'})

export class EarlyVideo{
 constructor({receiver,onFrame,onTrouble,now=()=>performance.now(),origin=performance.timeOrigin,
              startMs=3000,spawn:create=spawn,...options}){
  Object.assign(this,{receiver,onFrame,onTrouble,now})
  this.off=false
  this.counts=null
  const Transform='Transform' in options?options.Transform:globalThis.RTCRtpScriptTransform
  if(typeof Transform!=='function'||!receiver){this.stop('Not supported here');return}
  try{
   const worker=this.worker=create()
   worker.onmessage=({data:m})=>{
    if(this.worker!==worker){m.frame?.close();return}
    if(m.counts)this.counts=m.counts
    if(m.type==='ready')clearTimeout(this.timer)
    else if(m.type==='report'){this.off||=!!m.off;onTrouble(m.restMs?m.reason+', next try in '+m.restMs/1000+' s':m.reason)}
    else if(m.type==='frame'){
     const receiveMs=m.receiveMs-origin
     onFrame(m.frame,{source:'early',rtpTimestamp:m.rtpTimestamp,mediaMs:m.rtpTimestamp/90,callbackMs:now(),
      receiveMs:Number.isFinite(receiveMs)?receiveMs:null,decodeMs:m.decodeMs,captureMs:null,presented:null,
      w:m.frame.displayWidth,h:m.frame.displayHeight})
    }
   }
   worker.onerror=e=>{e.preventDefault?.();if(this.worker===worker)this.stop('Video worker crashed')}
   receiver.transform=new Transform(worker,{})
   // The normal path runs through this worker too, so never leave it waiting.
   this.timer=setTimeout(()=>this.stop('Video worker did not start'),startMs)
  }catch{this.stop('Could not start')}
 }
 stop(reason){
  if(this.worker)try{this.receiver.transform=null}catch{}
  this.off=true
  this.close()
  this.onTrouble(reason)
 }
 close(){
  clearTimeout(this.timer)
  const worker=this.worker
  this.worker=null
  worker?.terminate()
 }
}

const AHEAD=12,STEADY=240,BURST=30
export class FramePaths{
 constructor({feed,turned=()=>false,need=8}){
  Object.assign(this,{feed,turned,need})
  this.path='normal';this.reason='Starting';this.trouble=''
  this.seen=new Map()
  this.last=null;this.held=[];this.ahead=[]
  this.matched=this.failures=this.switches=this.missed=this.steady=0
  this.leads=[];this.leadMs=null
 }
 early(image,m){
  const key=m.rtpTimestamp>>>0
  this.earlyAt=m.callbackMs
  this.seen.set(key,m)
  if(this.seen.size>90)this.seen.delete(this.seen.keys().next().value)
  if(this.path!=='early'){this.keep(key,image,m);return}
  while(this.held.length&&!newer(this.held[0].key,key)){
   const h=this.held.shift()
   if(h.key!==key)this.missed++
   h.image.close()
  }
  if(this.last!==null&&!newer(key,this.last)){image.close();return}
  this.trouble=''
  this.last=key
  if(++this.steady>STEADY)this.failures=0
  this.feed(image,m)
 }
 due(){return this.need*Math.min(60,4**this.failures)}
 // At the takeover the early path is several pictures ahead. Without them the
 // game would see a hole as long as Chrome's buffer.
 keep(key,image,m){
  if(this.due()-this.matched>AHEAD||this.last!==null&&!newer(key,this.last)){image.close();return}
  this.ahead.push({key,image,m})
  if(this.ahead.length>AHEAD)this.ahead.shift().image.close()
 }
 catchUp(at){
  while(this.ahead.length&&!newer(this.ahead[0].key,this.last))this.ahead.shift().image.close()
  if(this.path!=='early')return
  for(const {key,image,m} of this.ahead.splice(0)){this.last=key;this.feed(image,{...m,callbackMs:at})}
 }
 normal(image,m){
  const key=Number.isInteger(m.rtpTimestamp)?m.rtpTimestamp>>>0:null
  const twin=key===null?null:this.seen.get(key)
  if(twin){
   this.leads.push(m.callbackMs-twin.callbackMs)
   if(this.leads.length>25)this.leads.shift()
   this.leadMs=[...this.leads].sort((a,b)=>a-b)[this.leads.length>>1]
  }
  if(this.path==='early'){
   if(this.turned())this.leave('Turned video')
   else if(key===null?m.callbackMs-this.earlyAt<=300:!newer(key,this.last)){
    if(key!==null&&!twin)this.missed++
    image.close();return
   }else if(key!==null&&(!this.held.length||m.callbackMs-this.held[0].m.callbackMs<BURST)){
    // The two paths can tie, and after a stall both release many pictures at
    // once. Only a newer one some time after that means the early path has
    // stopped, and none is lost by waiting.
    this.held.push({key,image,m});return
   }else this.leave(this.trouble||'Early frames stopped')
  }else this.compare(twin,m)
  if(key!==null)this.last=key
  this.feed(image,m)
  if(key!==null)this.catchUp(m.callbackMs)
 }
 compare(twin,m){
  const same=twin&&twin.w===m.w&&twin.h===m.h&&!this.turned()
  if(this.turned()||twin&&(twin.w>twin.h)!==(m.w>m.h))this.reason='Turned video'
  else if(this.trouble)this.reason=this.trouble
  this.matched=same?this.matched+1:0
  if(this.matched<this.due())return
  this.path='early';this.reason=this.trouble='';this.switches++
 }
 leave(reason){
  this.path='normal';this.reason=reason
  this.matched=this.steady=0;this.failures++;this.switches++
  for(const {key,image,m} of this.held.splice(0)){this.last=key;this.feed(image,m)}
 }
 close(){
  for(const {image} of [...this.held.splice(0),...this.ahead.splice(0)])image.close()
  this.seen.clear();this.path='normal'
 }
}
