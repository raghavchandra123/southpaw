// Decode on the Mac. The game sees the same landmark format regardless of
// whether the local worker or the phone produced the sample.
import {VideoPeer} from './relay.js'
import {PoseEngine} from './pose-engine.js'
import {FrameSource} from './frame-source.js'
const valid=Number.isFinite
const clock=()=>performance.now()
function videoElement(track){
 const v=document.createElement('video')
 v.muted=v.playsInline=v.autoplay=true
 v.srcObject=new MediaStream([track])
 return v
}

// The sender timestamps video at 90 kHz. Unwrap the 32-bit RTP time instead of
// measuring a punch by the arrival spacing of network packets.
export class VideoClock{
 constructor(){this.last=null}
 sample(m){
  const prev=this.last
  let delta=prev?m.mediaMs-prev.mediaMs:0
  if(valid(m.rtpTimestamp)&&valid(prev?.rtpTimestamp)){
   const rtp=(m.rtpTimestamp-prev.rtpTimestamp)|0
   if(!rtp)return null
   if(rtp>0&&rtp<900000)delta=rtp/90
   else if(rtp<0&&rtp>-90000)return null
  }
  if(prev&&!(delta>0))return null
  const t=prev?prev.t+delta:m.mediaMs
  this.last={mediaMs:m.mediaMs,rtpTimestamp:m.rtpTimestamp,t}
  return t
 }
}

// A burst can arrive late over Wi-Fi even though its decode, callback and
// worker times are all short. A browser's remote capture estimate alone can
// be wrong. Require an independent increase in the age of the RTP timeline
// relative to the fastest delivery seen on this path before rejecting it.
function backlogged(r,m,at){
 if(!Number.isInteger(m.rtpTimestamp)||!valid(m.mediaMs)){
  r.delay=null
  return false
 }
 const b=r.delay, lag=at-m.mediaMs
 const reset=!b||b.source!==m.source||m.mediaMs<=b.mediaMs||at-b.at>850
 // Allow gradual clock drift, without counting a growing queue as normal.
 const base=reset?lag:Math.min(lag,b.base+(at-b.at)*.001)
 r.delay={at,source:m.source,mediaMs:m.mediaMs,base}
 return lag-base>270&&valid(m.captureMs)&&m.captureMs>0&&m.captureMs<=m.callbackMs&&
  at-m.captureMs>270&&m.callbackMs-m.captureMs<1500
}

// When the browser exposes RTP timestamps on VideoFrame, process each
// decoded image immediately. The video compositor supplies timing only.
// Never assign another frame's receive time, decoder cost or frame number.
export class PresentationClock{
 constructor(video,now){
  this.video=video;this.now=now
  this.samples=new Map()
  this.disabled=false
 }
 start(){
  const next=()=>{
   if(this.disabled)return
   try{
    this.handle=this.video.requestVideoFrameCallback((_,m)=>{
     if(this.disabled)return
     if(Number.isInteger(m.rtpTimestamp)){
      const key=m.rtpTimestamp>>>0
      const row={at:this.now(),captureMs:valid(m.captureTime)?m.captureTime:null,
       receiveMs:valid(m.receiveTime)?m.receiveTime:null,
       decodeMs:valid(m.processingDuration)?m.processingDuration*1000:null,
       presented:m.presentedFrames}
      this.samples.set(key,row)
      if(this.samples.size>24)this.samples.delete(this.samples.keys().next().value)
      if(valid(row.captureMs)&&row.captureMs<=row.at&&row.at-row.captureMs<1500)this.anchor={key,...row}
     }
     next()
    })
   }catch{this.close()}
  }
  next()
 }
 merge(m){
  if(m.source!=='processor'||!Number.isInteger(m.rtpTimestamp))return m
  const key=m.rtpTimestamp>>>0,hit=this.samples.get(key)
  if(hit&&Math.abs(hit.at-m.callbackMs)<1000){
   const {at,...meta}=hit
   return {...m,...meta,captureBasis:'matching-rtp',presentationLagMs:at-m.callbackMs}
  }
  const a=this.anchor
  if(!a||Math.abs(m.callbackMs-a.at)>200)return m
  const dt=((key-a.key)|0)/90
  if(Math.abs(dt)>125)return m
  const captureMs=a.captureMs+dt
  if(captureMs>m.callbackMs||m.callbackMs-captureMs>1000)return m
  return {...m,captureMs,captureBasis:'adjacent-rtp',anchorDistanceMs:dt}
 }
 close(){
  if(this.disabled)return
  this.disabled=true
  try{this.video.cancelVideoFrameCallback?.(this.handle)}catch{}
  this.samples.clear()
  this.anchor=null
 }
}

export class PixelReceiver{
 constructor({send,onFrame,onStop=()=>{},offset=()=>null,now=clock,Relay=VideoPeer,
              Engine=PoseEngine,Source=FrameSource,video=videoElement}){
  Object.assign(this,{send,onFrame,onStop,offset,now,Relay,Engine,Source,video})
  this.run=null
 }
 close(reason){
  const r=this.run
  if(!r)return
  this.run=null
  clearTimeout(r.timeout);clearInterval(r.timer)
  if(reason)this.send({type:'fallback',id:r.id,reason})
  r.presentation?.close();r.src?.close();r.engine?.close()
  if(r.video){r.video.pause();r.video.srcObject=null}
  r.peer?.close()
  if(r.count)this.onStop(r.info.streamId)
 }
 async signal(m){
  if(!m)return
  if(m.type==='offer'){
   if(!Number.isSafeInteger(m.info?.streamId)||m.info.streamId<=0||!m.id||this.run?.id===m.id)return
   this.close()
   const r=this.run={id:m.id,info:m.info,times:new VideoClock(),count:0,sourceCount:0,seen:0,
    window:this.now(),preview:-Infinity,last:this.now(),feedback:0}
   const fail=reason=>{if(this.run===r)this.close(reason||'Mac tracking unavailable')}
   r.fail=fail
   try{
    const p=r.peer=new this.Relay({role:'host',send:x=>this.run===r&&this.send(x),
     onState:(s,why)=>{if(s==='failed')fail(why)},
     onTrack:track=>this.track(r,track).catch(()=>fail('Mac video unavailable'))})
    r.engine=new this.Engine({onResult:o=>this.result(r,o),onError:()=>fail('Mac pose worker unavailable')})
    r.boot=r.engine.start().catch(()=>{fail('Mac pose model unavailable')})
    r.timeout=setTimeout(()=>fail('Waiting for first Mac pose'),8500)
    const ok=await p.receive(m)
    if(!ok)fail('No direct video connection')
   }catch{fail('WebRTC unavailable')}
   return
  }
  const r=this.run
  if(!r||r.id!==m.id)return
  if(m.type==='cancel'){this.close();return}
  if(m.type==='info'){r.live=m.live;return}
  await r.peer.receive(m)
 }
 async track(r,track){
  if(this.run!==r)return
  const video=r.video=this.video(track)
  track.onended=()=>r.fail('Camera stream ended')
  await Promise.all([video.play(),r.boot])
  if(this.run!==r)return
  r.window=r.last=this.now()
  const canRead=typeof MediaStreamTrackProcessor==='function'
  if(canRead&&video.requestVideoFrameCallback){
   r.presentation=new PresentationClock(video,this.now)
   r.presentation.start()
  }
  r.src=new this.Source({track,video,preferProcessor:canRead,onError:()=>r.fail('Camera stream stalled'),
   onFrame:(image,m)=>{
    if(this.run!==r){image.close();return}
    if(m.source==='processor'&&r.presentation&&!Number.isInteger(m.rtpTimestamp)){
     // Without a join key, use the video frame callback path so latency
     // and recording timestamps still refer to the actual decoded frame.
     image.close()
     r.presentation.close()
     r.src.useVideo()
     return
    }
    if(m.source!=='processor')r.presentation?.close()
    const t=r.times.sample(m)
    if(t==null){r.clockDropped=(r.clockDropped||0)+1;image.close();return}
    ++r.sourceCount
    r.engine.submit(image,{...m,mediaMs:t})
   }})
  r.src.start()
  if(this.run!==r)return
  r.timer=setInterval(()=>{
   if(this.run!==r)return
   if(r.count&&this.now()-r.last>1750){r.fail('Mac inference stalled');return}
   this.refreshStats(r)
  },900)
 }
 async refreshStats(r){
  if(r.statsBusy)return
  r.statsBusy=true
  try{r.stats=await r.peer.stats()}catch{}finally{r.statsBusy=false}
 }
 result(r,o){
  if(this.run!==r)return
  const at=this.now(),m=r.presentation?.merge(o.meta)??o.meta,off=this.offset(),info=r.info
  // receiveTime and callbackMs are both on the Mac clock. The callback can
  // be prompt even when the decoded frame has sat in a blocked compositor.
  // Keep the startup timeout armed through GPU warmup and do not refresh the
  // running watchdog on stale results. A fresh pending frame may already exist.
  if(at-m.callbackMs>270||(valid(m.receiveMs)&&at-m.receiveMs>270)||backlogged(r,m,at)){
   r.stale=(r.stale||0)+1
   return
  }
  if(!r.count){clearTimeout(r.timeout);r.window=at;r.sourceCount=0;r.seen=0}
  r.last=at
  const age=m.callbackMs-m.captureMs
  const captured=valid(m.captureMs)&&age>=0&&age<1500
  const shift=valid(off)?off:null
  const pixelTime=t=>shift===null||!valid(t)?null:t+shift
  const pkt={
   type:'frame',version:3,source:'pixel',streamId:info.streamId,seq:r.count++,pathId:r.id,
   pipeline:'webrtc-mac',lens:info.lens,rate:info.rate,recording:r.live?.recording??info.recording,
   recordError:r.live?.recordError||'',recordStartMs:info.recordStartMs,
   mediaMs:m.mediaMs,presented:m.presented,w:m.w,h:m.h,aspect:m.w/m.h,
   captureMs:captured?pixelTime(m.captureMs):null,captureKind:captured?'remote-estimate':'unavailable',
   macCaptureMs:captured?m.captureMs:null,macCallbackMs:m.callbackMs,
   captureBasis:captured?(m.captureBasis||'video-callback'):null,anchorDistanceMs:m.anchorDistanceMs,
   presentationLagMs:m.presentationLagMs,
   t:pixelTime(m.callbackMs)??m.callbackMs, sent:pixelTime(at)??at,
   ms:o.ms,p:o.p,world:o.world,delegate:o.delegate,light:0,
   workerMs:o.turnaroundMs,queueMs:o.queueMs,dropped:o.dropped,sourceDropped:r.src?.dropped||0,staleDropped:r.stale||0,
   clockDropped:r.clockDropped||0,
   rtpTimestamp:m.rtpTimestamp,frameSource:m.source,decodeMs:m.decodeMs,
   receiveToCallbackMs:valid(m.receiveMs)?m.callbackMs-m.receiveMs:null,
   captureToReceiveMs:captured&&valid(m.receiveMs)?m.receiveMs-m.captureMs:null,
   sourceFps:r.live?.fps??null,receiverFps:r.inputRate??null,trackedFps:r.tracked??null}
  if(at-r.window>=1000){
   r.tracked=1000*(r.count-1-r.seen)/(at-r.window)
   r.inputRate=1000*r.sourceCount/(at-r.window)
   r.seen=r.count-1;r.sourceCount=0;r.window=at
   pkt.rtcStats=r.stats;pkt.senderStats=r.live?.stats
  }
  this.onFrame(pkt,at)
  if(at-r.preview>=100){
   r.preview=at
   this.send({type:'tracked',id:r.id,seq:pkt.seq,fps:r.tracked,ms:o.ms,delegate:o.delegate,
    p:o.p?.map((a,i)=>[0,11,12,13,14,15,16,23,24].includes(i)?a:null)??null})
  }
 }
}
