// WebRTC video only. The caller carries these small signaling messages over
// the already authenticated pairing socket. No public ICE or media services.
const tag=()=>globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))
const valid=x=>typeof x==='string'&&x.length>0&&x.length<128
const noop=()=>{}
const config={iceServers:[],bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'}

function transmitter(pc,track,stream){
 const options={direction:'sendonly',streams:[stream]}
 // No simulcast or fixed frame rate. Let congestion control reduce
 // resolution before sacrificing temporal detail.
 const transceiver=pc.addTransceiver(track,options)
 try{
  const codecs=globalThis.RTCRtpSender?.getCapabilities?.('video')?.codecs
  const h264=c=>c.mimeType?.toLowerCase()==='video/h264'
  if(codecs?.some(h264)){
   transceiver.setCodecPreferences?.([...codecs.filter(h264),...codecs.filter(c=>!h264(c))])
  }
 }catch{} // Default negotiation is preferable to breaking incompatible peers.
 return transceiver.sender
}
async function tune(sender){
 if(!sender?.setParameters||!sender.getParameters)return
 for(const optional of [true,false]){
  try{
   const params=sender.getParameters()
   if(!params.encodings?.length)return
   for(const layer of params.encodings){
    layer.maxBitrate=6_000_000
    if(optional)layer.priority='high'
   }
   if(optional)params.degradationPreference='maintain-framerate'
   await sender.setParameters(params)
   return
  }catch{} // Optional RTP knobs vary by browser.
 }
}
function minimizeDelay(receiver){
 if(!receiver)return
 for(const key of ['jitterBufferTarget','playoutDelayHint']){
  if(!(key in receiver))continue
  try{receiver[key]=0;return}catch{}
 }
}

export class VideoPeer {
 constructor({role,send,onTrack=noop,onState=noop,Peer=globalThis.RTCPeerConnection}){
  if(!['phone','host'].includes(role)||typeof send!=='function')throw Error('Invalid camera relay configuration')
  this.role=role
  this.send=send
  this.onTrack=onTrack
  this.onState=onState
  this.Peer=Peer
  this.peer=tag()
  this.order=0
  this.closed=false
  this.seen=new Map()
  this.call=null
 }
 _dispose(){
  const c=this.call
  if(!c)return
  this.call=null
  clearTimeout(c.timeout)
  const pc=c.pc
  pc.onicecandidate=pc.ontrack=pc.oniceconnectionstatechange=pc.onconnectionstatechange=null
  try{pc.close()}catch{}
  // The camera stream is owned by the caller and may still be recording.
  if(c.track&&c.hint!==undefined)try{c.track.contentHint=c.hint}catch{}
 }
 close(){
  if(this.closed)return
  this.closed=true
  this._dispose()
  this.seen.clear()
  this.onState('closed','')
 }
 _failed(c,reason){
  if(!this.closed&&this.call===c){
   this._dispose()
   this.onState('failed',reason)
  }
  return false
 }
 _begin(id,info,remote){
  this._dispose()
  let pc
  try{pc=new this.Peer(config)}
  catch{this._failed(null,'Video link unavailable');return null}
  const c=this.call={id,pc,info,remote,state:'connecting',queue:[],outbox:[],local:false,ready:false}
  const timeout=ms=>{
   clearTimeout(c.timeout)
   c.timeout=setTimeout(()=>this._failed(c,'Video link timed out'),ms)
   c.timeout?.unref?.()
  }
  timeout(6500)
  pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{
   if(this.call!==c)return
   const state=pc.connectionState||pc.iceConnectionState
   if(state==='failed'||state==='closed')return this._failed(c,'Video connection lost')
   const next=state==='completed'?'connected':state
   if(c.state===next||!['disconnected','connected'].includes(next))return
   c.state=next
   if(next==='connected')clearTimeout(c.timeout)
   else timeout(2500)
   this.onState(next,'')
  }
  pc.onicecandidate=e=>{
   if(this.call!==c||!e.candidate?.candidate)return
   const candidate=e.candidate.toJSON?.()??e.candidate
   if(!c.local)c.outbox.push(candidate)
   else this._signal(c,{type:'ice',candidate})
  }
  if(this.role==='host')pc.ontrack=e=>{
   if(this.call!==c||c.delivered||e.track?.kind!=='video')return
   c.delivered=true
   minimizeDelay(e.receiver)
   this.onTrack(e.track,c.info,e.receiver)
  }
  this.onState('connecting','')
  return this.call===c?c:null
 }
 _signal(c,fields){
  if(this.call!==c)return false
  try{
   if(this.send({id:c.id,peer:this.peer,...fields})!==false)return true
  }catch{}
  return this._failed(c,'Camera signaling unavailable')
 }
 async _publish(c,description,extra={}){
  if(this.call!==c)return false
  await c.pc.setLocalDescription(description)
  if(this.call!==c)return false
  const {type,sdp}=c.pc.localDescription||description
  // Always announce the description before the first trickled candidate.
  if(!this._signal(c,{type,description:{type,sdp},...extra}))return false
  c.local=true
  for(const candidate of c.outbox)if(!this._signal(c,{type:'ice',candidate}))return false
  c.outbox.length=0
  return true
 }
 async offer(stream,info){
  if(this.closed||this.role!=='phone')return false
  const track=stream?.getVideoTracks?.()[0]
  if(!track||track.readyState==='ended'||!info?.streamId)return this._failed(this.call,'No live video track')
  const order=++this.order
  const c=this._begin(tag(),info,null)
  if(!c)return false
  try{
   c.track=track
   if('contentHint' in track)try{c.hint=track.contentHint;track.contentHint='motion'}catch{}
   c.sender=transmitter(c.pc,track,stream)
   return await this._publish(c,await c.pc.createOffer(),{info,order})
  }catch{return this._failed(c,'Could not start video link')}
 }
 async _ice(c,peer,candidate){
  if(this.call!==c||c.remote!==peer)return false
  try{await c.pc.addIceCandidate(candidate);return this.call===c}
  catch{return false} // A single unusable interface does not end the attempt.
 }
 async receive(m){
  if(this.closed||!valid(m?.id)||!valid(m.peer)||m.peer===this.peer)return false
  let c=this.call
  if(m.type==='ice'){
   if(!c||c.id!==m.id||!m.candidate?.candidate||c.remote&&c.remote!==m.peer)return false
   if(c.ready)return this._ice(c,m.peer,m.candidate)
   // Candidates can arrive while setRemoteDescription is awaiting the browser.
   if(c.queue.length>=48)return false
   c.queue.push([m.peer,m.candidate])
   return true
  }
  if(!m.description||m.description.type!==m.type||typeof m.description.sdp!=='string'||!m.description.sdp)return false
  if(m.type==='offer'&&this.role==='host'){
   if(!m.info?.streamId||!Number.isSafeInteger(m.order)||m.order<1||m.id===c?.id)return false
   if(m.order<=(this.seen.get(m.peer)??0))return false
   this.seen.set(m.peer,m.order)
   if(this.seen.size>32)this.seen.delete(this.seen.keys().next().value)
   c=this._begin(m.id,m.info,m.peer)
   if(!c)return false
  }else if(m.type==='answer'&&this.role==='phone'){
   // One answer per negotiation, even when several tabs see an offer.
   if(!c||c.id!==m.id||c.remote)return false
   c.remote=m.peer
  }else return false
  try{
   await c.pc.setRemoteDescription(m.description)
   if(this.call!==c)return false
   c.ready=true
   for(const [peer,candidate] of c.queue)void this._ice(c,peer,candidate)
   c.queue.length=0
   if(this.role==='host')return await this._publish(c,await c.pc.createAnswer())
   void tune(c.sender)
   return true
  }catch{return this._failed(c,'Video negotiation failed')}
 }
 async stats(){
  const c=this.call
  if(!c)return {}
  try{
   const report=await c.pc.getStats()
   if(this.call!==c)return {}
   const inbound=this.role==='host'
   const rows=[...report.values()]
   const v=rows.find(r=>r.type===(inbound?'inbound-rtp':'outbound-rtp')&&(r.kind??r.mediaType)==='video')
   if(!v)return {}
   const prior=c.last
   if(prior&&prior.timestamp>=v.timestamp&&prior.id===v.id)return c.summary||{}
   const baseline=prior?.id===v.id?prior:null
   const result=videoStats(report,rows,v,baseline,inbound)
   c.last=v
   c.summary=result
   return result
  }catch{return {}}
 }
}

function videoStats(report,rows,v,before,inbound){
 const out={}
 const put=(name,value)=>{
  if(Number.isFinite(value)&&value>=0)out[name]=Math.round(value*100)/100
 }
 const delta=key=>Number.isFinite(v[key])&&(!before||Number.isFinite(before[key]))?
  v[key]-(before?before[key]:0):NaN
 const avg=(name,time,count)=>{
  if(delta(count)>0)put(name,1000*delta(time)/delta(count))
 }
 const frames=inbound?'framesDecoded':'framesEncoded'
 const dt=delta('timestamp')
 put('fps',v.framesPerSecond)
 if(before&&dt>0){
  put('kbps',8*delta(inbound?'bytesReceived':'bytesSent')/dt)
  if(out.fps===undefined)put('fps',1000*delta(frames)/dt)
 }
 put('width',v.frameWidth)
 put('height',v.frameHeight)
 put('frames',v[frames])
 put('dropped',v.framesDropped)
 put('lost',v.packetsLost)
 if(Number.isFinite(v.jitter))put('jitterMs',1000*v.jitter)
 avg('decodeMs','totalDecodeTime','framesDecoded')
 avg('encodeMs','totalEncodeTime','framesEncoded')
 avg('bufferMs','jitterBufferDelay','jitterBufferEmittedCount')
 const transport=report.get(v.transportId)
 const pair=report.get(transport?.selectedCandidatePairId)||
  rows.find(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded')
 const rtt=pair?.currentRoundTripTime??report.get(v.remoteId)?.roundTripTime
 if(Number.isFinite(rtt))put('rttMs',1000*rtt)
 const codec=report.get(v.codecId)?.mimeType
 if(codec)out.codec=codec.split('/').pop()
 if(v.qualityLimitationReason)out.limited=v.qualityLimitationReason
 return out
}
