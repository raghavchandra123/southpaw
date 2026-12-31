// Decode on the Mac. The game sees the same landmark format regardless of
// whether the local worker or the phone produced the sample.
import {VideoPeer} from './relay.js?v=60'
import {PoseEngine} from './pose-engine.js?v=60'
import {FrameSource} from './frame-source.js?v=60'
import {usableTilt} from './level.js?v=60'
import {EarlyVideo,FramePaths} from './early-video.js?v=60'
const valid=Number.isFinite
// Half a second of video at 24 fps. Older frames would count as late anyway.
const QUEUE=12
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
 // Where another frame of the stream falls on the same timeline.
 at(rtpTimestamp){
  return valid(rtpTimestamp)&&valid(this.last?.rtpTimestamp)?this.last.t+((rtpTimestamp-this.last.rtpTimestamp)|0)/90:null
 }
}

// Chrome's receive buffer can hold every frame for 250 ms or more, for minutes.
// That is ordinary delay: hiding those poses blinds the game. Late therefore
// means late against the best delivery of the last two seconds on the RTP
// timeline, confirmed by the capture estimate, never late in absolute terms.
const RECENT=2000,LATE=270
class Deliveries{
 constructor(){this.rows=[]}
 add(at,lag){
  this.best(at)
  while(this.rows.length&&this.rows.at(-1).lag>=lag)this.rows.pop()
  this.rows.push({at,lag})
 }
 best(at){
  while(this.rows.length&&at-this.rows[0].at>=RECENT)this.rows.shift()
  return this.rows[0]?.lag??-Infinity
 }
}
function backlogged(r,m,at){
 if(!valid(m.mediaMs))return false
 const b=r.delay,lag=at-m.mediaMs
 const reset=!b||b.source!==m.source||m.mediaMs<=b.mediaMs||at-b.at>850
 const own=reset?new Deliveries():b.own
 own.add(at,lag)
 r.delay={at,source:m.source,mediaMs:m.mediaMs,own}
 // Early frames set a much lower best. After a Wi-Fi stall that alone would
 // reject poses that Chrome's buffer goes on to show as perfectly normal.
 const usual=m.source==='early'?Math.max(own.best(at),r.buffered.best(at)):own.best(at)
 return lag-usual>LATE&&valid(m.captureMs)&&m.captureMs>0&&m.captureMs<=m.callbackMs&&
  at-m.captureMs>LATE&&m.callbackMs-m.captureMs<1500
}

// Chrome dates a remote frame by adding its latest guess of the phone's clock
// offset, and each RTCP report renews that guess. On recorded rounds a single
// date was over 33 ms wrong for one frame in five and 170 ms at worst. RTP time
// comes straight from the phone's clock, so the true difference only drifts with
// the two crystals. Its median over a minute is steady, and it dates a frame
// before Chrome has presented it.
const MINUTE=60000
export class CaptureClock{
 constructor(){this.rows=[]}
 add(rtpTimestamp,captureMs,at){
  if(!(captureMs>0&&captureMs<=at&&at-captureMs<1500))return
  if(this.rows.length&&at-this.rows.at(-1).at<90)return
  this.base??=rtpTimestamp
  this.rows.push({at,offset:captureMs-this.elapsed(rtpTimestamp)})
  while(at-this.rows[0].at>MINUTE)this.rows.shift()
  const sorted=this.rows.map(r=>r.offset).sort((a,b)=>a-b),pick=p=>sorted[Math.round((sorted.length-1)*p)]
  this.offset=pick(.5)
  this.spread=pick(.9)-pick(.1)
 }
 elapsed(rtpTimestamp){return((rtpTimestamp-this.base)|0)/90}
 at(rtpTimestamp){return this.rows.length?this.offset+this.elapsed(rtpTimestamp):null}
}

// When the browser exposes RTP timestamps on VideoFrame, process each
// decoded image immediately. The video compositor supplies timing only.
// Never assign another frame's receive time, decoder cost or frame number.
export class PresentationClock{
 constructor(video,now,capture){
  this.video=video;this.now=now;this.capture=capture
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
      const at=this.now()
      const row={at,receiveMs:valid(m.receiveTime)?m.receiveTime:null,
       decodeMs:valid(m.processingDuration)?m.processingDuration*1000:null,
       presented:m.presentedFrames}
      this.samples.set(key,row)
      if(this.samples.size>24)this.samples.delete(this.samples.keys().next().value)
      this.capture.add(key,m.captureTime,at)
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
  if(!hit||Math.abs(hit.at-m.callbackMs)>=1000)return m
  const {at,...meta}=hit
  return {...m,...meta,presentationLagMs:at-m.callbackMs}
 }
 close(){
  if(this.disabled)return
  this.disabled=true
  try{this.video.cancelVideoFrameCallback?.(this.handle)}catch{}
  this.samples.clear()
 }
}

export class PixelReceiver{
 constructor({send,onFrame,onStop=()=>{},offset=()=>null,now=clock,Relay=VideoPeer,
              Engine=PoseEngine,Source=FrameSource,Early=EarlyVideo,video=videoElement}){
  Object.assign(this,{send,onFrame,onStop,offset,now,Relay,Engine,Source,Early,video})
  this.run=null
 }
 close(reason){
  const r=this.run
  if(!r)return
  this.run=null
  clearTimeout(r.timeout);clearInterval(r.timer);clearInterval(r.loading)
  if(reason)this.send({type:'fallback',id:r.id,reason})
  r.early?.close();r.paths.close();r.presentation?.close();r.src?.close();r.engine?.close()
  if(r.video){r.video.pause();r.video.srcObject=null}
  r.peer?.close()
  if(r.count)this.onStop(r.info.streamId)
 }
 async signal(m){
  if(!m)return
  if(m.type==='offer'){
   if(!Number.isSafeInteger(m.info?.streamId)||m.info.streamId<=0||!m.id||this.run?.id===m.id)return
   this.close()
   const r=this.run={id:m.id,info:m.info,times:new VideoClock(),capture:new CaptureClock(),buffered:new Deliveries(),count:0,sourceCount:0,seen:0,
    window:this.now(),preview:-Infinity,last:this.now(),feedback:0}
   const fail=reason=>{if(this.run===r)this.close(reason||'Mac tracking unavailable')}
   r.fail=fail
   r.paths=new FramePaths({turned:()=>!!r.src?.turned,feed:(image,m)=>{
    const t=r.times.sample(m)
    if(t==null){r.clockDropped=(r.clockDropped||0)+1;image.close();return}
    ++r.sourceCount
    r.engine.submit(image,{...m,mediaMs:t})
   }})
   try{
    const p=r.peer=new this.Relay({role:'host',send:x=>this.run===r&&this.send(x),
     onState:(s,why)=>{if(s==='failed')fail(why)},
     onTrack:(track,_,receiver)=>{
      // Before the first packet, or the opening key frame is missed.
      r.early=new this.Early({receiver,now:this.now,onTrouble:reason=>{r.paths.trouble=reason},
       onFrame:(image,m)=>this.run===r?r.paths.early(image,m):image.close()})
      this.track(r,track).catch(()=>fail('Mac video unavailable'))
     }})
    r.engine=new this.Engine({waiting:QUEUE,onResult:o=>this.result(r,o),onError:()=>fail('Mac pose worker unavailable')})
    // The first load is a 15 MB download. The engine has its own limit for it,
    // and the phone waits as long as it keeps hearing that the Mac is loading.
    const loading=()=>this.send({type:'loading',id:r.id})
    r.loading=setInterval(loading,2000);loading()
    r.boot=r.engine.start().then(()=>{
     clearInterval(r.loading)
     if(this.run===r)r.timeout=setTimeout(()=>fail('Waiting for first Mac pose'),8500)
    },()=>{fail('Mac pose model unavailable')})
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
   r.presentation=new PresentationClock(video,this.now,r.capture)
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
    if(m.source!=='processor'){
     r.presentation?.close()
     if(Number.isInteger(m.rtpTimestamp))r.capture.add(m.rtpTimestamp>>>0,m.captureMs,m.callbackMs)
    }
    const media=r.times.at(m.rtpTimestamp)
    if(media!==null)r.buffered.add(m.callbackMs,m.callbackMs-media)
    r.paths.normal(image,m)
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
 dated(r,m){
  if(!['early','processor'].includes(m.source)||!Number.isInteger(m.rtpTimestamp))return m
  const captureMs=r.capture.at(m.rtpTimestamp>>>0)
  if(!valid(captureMs)||captureMs>m.callbackMs||m.callbackMs-captureMs>1000)return m
  return {...m,captureMs,captureBasis:'steady-rtp'}
 }
 result(r,o){
  if(this.run!==r)return
  const at=this.now(),m=this.dated(r,r.presentation?.merge(o.meta)??o.meta),off=this.offset(),info=r.info
  // Keep the startup timeout armed through GPU warmup and do not refresh the
  // running watchdog on stale results. A fresh pending frame may already exist.
  const queued=backlogged(r,m,at)
  if(at-m.callbackMs>LATE||queued){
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
   pipeline:'webrtc-mac',lens:info.lens,rate:r.live?.camera?.fps??info.rate,zoom:info.zoom??null,recording:r.live?.recording??info.recording,
   recordError:r.live?.recordError||'',recordStartMs:info.recordStartMs,
   tilt:[r.live?.tilt,info.tilt].find(usableTilt)??null,
   mediaMs:m.mediaMs,presented:m.presented,w:m.w,h:m.h,aspect:m.w/m.h,
   captureMs:captured?pixelTime(m.captureMs):null,captureKind:captured?'remote-estimate':'unavailable',
   macCaptureMs:captured?m.captureMs:null,macCallbackMs:m.callbackMs,
   captureBasis:captured?(m.captureBasis||'video-callback'):null,captureSpreadMs:r.capture.spread,
   presentationLagMs:m.presentationLagMs,
   t:pixelTime(m.callbackMs)??m.callbackMs, sent:pixelTime(at)??at,
   ms:o.ms,p:o.p,world:o.world,search:o.search??null,delegate:o.delegate,light:r.live?.light??null,
   workerMs:o.turnaroundMs,queueMs:o.queueMs,dropped:o.dropped,sourceDropped:r.src?.dropped||0,staleDropped:r.stale||0,
   clockDropped:r.clockDropped||0,
   rtpTimestamp:m.rtpTimestamp,frameSource:m.source,decodeMs:m.decodeMs,
   videoPath:m.source==='early'?'early':'normal',videoPathReason:r.paths.reason,
   videoSwitches:r.paths.switches,earlyLeadMs:r.paths.leadMs,
   // The next early pose may keep the game waiting this much longer than usual
   // and still be no later than the buffered path would have shown it.
   graceMs:m.source==='early'?Math.min(300,Math.max(0,r.paths.leadMs||0)):0,
   receiveToCallbackMs:valid(m.receiveMs)?m.callbackMs-m.receiveMs:null,
   captureToReceiveMs:captured&&valid(m.receiveMs)?m.receiveMs-m.captureMs:null,
   sourceFps:r.live?.fps??null,receiverFps:r.inputRate??null,trackedFps:r.tracked??null}
  if(r.count===1&&info.camera)pkt.camera=info.camera
  if(at-r.window>=1000){
   r.tracked=1000*(r.count-1-r.seen)/(at-r.window)
   r.inputRate=1000*r.sourceCount/(at-r.window)
   r.seen=r.count-1;r.sourceCount=0;r.window=at
   pkt.rtcStats=r.stats;pkt.senderStats=r.live?.stats
   if(r.live?.camera)pkt.camera=r.live.camera
   pkt.earlyVideo={...r.early?.counts,missed:r.paths.missed}
  }
  this.onFrame(pkt,at)
  if(at-r.preview>=100){
   r.preview=at
   this.send({type:'tracked',id:r.id,seq:pkt.seq,fps:r.tracked,ms:o.ms,delegate:o.delegate,
    p:o.p?.map((a,i)=>[0,11,12,13,14,15,16,23,24].includes(i)?a:null)??null})
  }
 }
}
