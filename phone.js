import {phoneLink} from './pair-phone.js'
import {Uplink} from './uplink.js'
import {PoseEngine} from './pose-engine.js'
import {FrameSource} from './frame-source.js'
const $=q=>document.querySelector(q),v=$('video'),c=$('canvas'),ctx=c.getContext('2d')
const now=()=>performance.now(),status=s=>$('#status').textContent=s
let ws,seq=0,front=true,stream,lock,active=false,ready=false,closing=false,gen=0
let streamId=0,rec=null,local=null,link=null,previewAt=0,remote=false,sourceRate=null
let reportTimer,monitorRequest
let remoteRate=null,visible=false,fallbackReason='',opticalUntil=0
function send(x){
 if(ws?.readyState!==1||ws.bufferedAmount>65536)return false
 ws.send(JSON.stringify(x));return true
}
function connect(){
 if(closing||ws?.readyState===0||ws?.readyState===1)return
 const s=ws=phoneLink()
 s.onopen=()=>send({type:'auth'})
 s.onmessage=e=>{
  if(ws!==s)return
  const t=now(),m=JSON.parse(e.data)
  if(m.type==='ready'){
   ready=true;$('#start').disabled=false;status(active?'Tracking':'Mac connected')
   if(active){link?.reconnected();send({type:'info',rtc:{type:'hello',streamId}})}
  }
  if(m.type!=='ping')return
  if(m.optical)opticalUntil=t+1800
  if(Number.isFinite(m.a))send({type:'sync',id:m.id,a:m.a,b:t,c:now()})
  if(m.acceptVideo)link?.invite(m.id)
  if(m.rtc)void link?.signal(m.id,m.rtc)
 }
 s.onclose=e=>{
  if(ws!==s)return
  ready=false;$('#start').disabled=!stream
  stop();status('Pair again with a fresh code from your Mac.')
 }
}
function describe(){
 const settings=stream.getVideoTracks()[0].getSettings()
 return {streamId,rate:settings.frameRate||0,lens:settings.facingMode||(front?'user':'environment'),
  recordStartMs:rec?.startedMs??null,recording:rec?.status||'Off'}
}
function posePreview(p){
 visible=!!p
 const t=now()
 if(t-previewAt<65)return
 previewAt=t
 const w=c.width,h=c.height
 ctx.clearRect(0,0,w,h)
 if(!p)return
 ctx.lineWidth=w/160;ctx.strokeStyle='#d2ff58';ctx.fillStyle='#d2ff58'
 for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24]]){
  if(!p[a]||!p[b]||p[a][3]<.48||p[b][3]<.48)continue
  ctx.beginPath();ctx.moveTo(p[a][0]*w,p[a][1]*h);ctx.lineTo(p[b][0]*w,p[b][1]*h);ctx.stroke()
 }
 for(const a of [0,15,16])if(p[a]?.[3]>.48){
  ctx.beginPath();ctx.arc(p[a][0]*w,p[a][1]*h,w/68,0,7);ctx.fill()
 }
}
function showRates(){
 if(!active||!stream)return
 const w=v.videoWidth,h=v.videoHeight
 if(w&&h&&(c.width!==w||c.height!==h)){
  c.width=w;c.height=h;$('#view').style.aspectRatio=w+'/'+h
 }
 const rate=remote?remoteRate:local?.rate
 const fps=n=>Number.isFinite(n)?n.toFixed(1):'…'
 const step=remote?'Mac via WebRTC':local?.model?'Pixel compatibility':local?.engine?'Pixel worker':'Connecting'
 $('#rates').textContent=w+' × '+h+'  /  '+fps(sourceRate)+' preview fps  /  '+fps(rate)+' tracked fps  /  '+step
 status(!ready?'Reconnecting…':!rate?remote?'Tracking on Mac…':local?'Starting Pixel tracking…':'Connecting video to Mac…':visible?'Pose visible':'Step into view')
}
function monitor(id){
 // Report recording state and Mac feedback independently of the preview.
 // A stalled compositor should not hide camera errors or stale tracking.
 let base=null,lastSample=now()
 const schedule=()=>{
  try{monitorRequest=v.requestVideoFrameCallback?.(sample)}catch{}
 }
 const sample=(_,m)=>{
  if(id!==gen||!active)return
  if(!base||m.mediaTime<base.mediaTime||m.presentedFrames<base.presentedFrames)base=m
  const dt=m.mediaTime-base.mediaTime
  if(dt>=.75){
   const observed=(m.presentedFrames-base.presentedFrames)/dt
   sourceRate=Number.isFinite(observed)?observed:null
   base=m
   lastSample=now()
  }
  schedule()
 }
 schedule()
 reportTimer=setInterval(()=>{
  if(id!==gen||!active)return
  if(now()-lastSample>1500){sourceRate=null;base=null}
  showRates()
  void link?.report({fps:sourceRate,recording:rec.status,recordError:rec.error||''})
 },900)
}
function localStop(){
 const r=local;local=null
 if(!r)return
 r.source?.close();r.engine?.close()
 try{r.model?.close()}catch{}
 if(r.cb!=null)v.cancelVideoFrameCallback?.(r.cb)
 if(r.raf!=null)cancelAnimationFrame(r.raf)
}
const probe=document.createElement('canvas')
probe.width=probe.height=8
const px=probe.getContext('2d',{willReadFrequently:true})
function brightness(t){
 if(t>=opticalUntil)return 0
 px.drawImage(v,v.videoWidth*.4625,v.videoHeight*.4625,v.videoWidth*.075,v.videoHeight*.075,0,0,8,8)
 const data=px.getImageData(0,0,8,8).data
 let l=0;for(let i=1;i<data.length;i+=4)l+=data[i]/64
 return l
}
// These are Pixel-local timestamps. Never compare a remote WebRTC capture
// estimate against the Pixel clock or apply this check to a Mac preview.
function tooOld(r,callbackMs,captureMs){
 const capture=Number.isFinite(captureMs)&&captureMs>0&&captureMs<=callbackMs
 if(now()-(capture?captureMs:callbackMs)<=270)return false
 r.stale=(r.stale||0)+1
 return true
}
function publish(r,o){
 if(local!==r||remote||!active)return
 const {meta:m,p,world,ms,delegate}=o,t=m.callbackMs
 if(tooOld(r,t,m.captureMs))return
 r.frames++
 if(now()-r.at>=950){r.rate=r.frames*1000/(now()-r.at);r.frames=0;r.at=now();showRates()}
 posePreview(p)
 send({type:'frame',seq:seq++,version:3,...r.info,pathId:r.id,
  pipeline:r.model?'pixel-inline':'pixel-worker',fallbackReason,recording:rec.status,recordError:rec.error||'',
  mediaMs:m.mediaMs,presented:m.presented,captureMs:m.captureMs??null,world,t,aspect:m.w/m.h,ms,
  light:brightness(t),p,w:m.w,h:m.h,delegate,sent:now(),sourceFps:sourceRate,trackedFps:r.rate,
  frameSource:m.source,workerMs:o.turnaroundMs,queueMs:o.queueMs,dropped:o.dropped,sourceDropped:r.source?.dropped,staleDropped:r.stale||0})
}
async function inline(r){
 if(local!==r||r.compat)return
 r.compat=true;r.source?.close();r.engine?.close();r.engine=null
 // Fallback can change the timestamp origin. Keep the recording ID and
 // bridge to a fresh path so a lower clock does not freeze the host.
 r.id=crypto.randomUUID();r.frames=0;r.at=now();r.rate=null
 try{
  const {FilesetResolver,PoseLandmarker}=await import('./vendor/vision_bundle.js')
  const wasm=await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',import.meta.url).href)
  for(const delegate of ['GPU','CPU']){
   if(local!==r)return
   try{
    const model=await PoseLandmarker.createFromOptions(wasm,{baseOptions:{modelAssetPath:new URL('./vendor/pose.task',import.meta.url).href,delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.55,minTrackingConfidence:.55,minPosePresenceConfidence:.55})
    if(local!==r){model.close();return}
    r.model=model;r.delegate=delegate;break
   }catch(e){if(delegate==='CPU')throw e}
  }
  const tick=(_,m={mediaTime:v.currentTime})=>{
   if(local!==r)return
   if(v.requestVideoFrameCallback)r.cb=v.requestVideoFrameCallback(tick)
   else r.raf=requestAnimationFrame(tick)
   if(!v.videoWidth||v.readyState<2||m.mediaTime===r.last)return
   r.last=m.mediaTime
   try{
    const t=now()
    if(tooOld(r,t,m.captureTime))return
    const pose=r.model.detectForVideo(v,t),ms=now()-t,round=x=>Math.round(x*1e4)/1e4
    const p=pose.landmarks[0]?.map(a=>[a.x,a.y,a.z,a.visibility??1].map(round))||null
    const world=pose.worldLandmarks[0]?.map(a=>[a.x,a.y,a.z].map(round))||null
    publish(r,{meta:{mediaMs:m.mediaTime*1e3,callbackMs:t,captureMs:m.captureTime,presented:m.presentedFrames,w:v.videoWidth,h:v.videoHeight,source:'inline'},p,world,ms,delegate:r.delegate})
    r.errors=0
   }catch{if(++r.errors>3){stop();status('Tracking interrupted. Restart camera.')}}
  }
  tick()
 }catch(e){if(local===r){stop();status('Pose tracking unavailable. '+e.message.slice(0,85))}}
}
async function localStart(id,reason){
 if(id!==gen||!active||local)return
 remote=false;fallbackReason=reason||'Local tracking selected'
 const r=local={id:crypto.randomUUID(),at:now(),frames:0,errors:0,info:describe()}
 const fallback=()=>void inline(r)
 try{
  r.engine=new PoseEngine({onError:fallback,onResult:o=>publish(r,o)})
  await r.engine.start()
  if(local!==r)return
  r.source=new FrameSource({track:stream.getVideoTracks()[0],video:v,preferProcessor:false,
   onFrame:(image,m)=>{
    if(local!==r||r.compat||tooOld(r,m.callbackMs,m.captureMs)){image.close();return}
    r.engine.submit(image,m)
   },onError:fallback})
  r.source.start()
 }catch{fallback()}
}
async function start(){
 const id=++gen;$('#start').disabled=true;$('#flip').disabled=true
 try{
  if(!isSecureContext||!navigator.mediaDevices)throw Error('Open the QR link using HTTPS.')
  status('Allow camera access on the Pixel')
  const video={facingMode:{exact:front?'user':'environment'},frameRate:{ideal:60},width:{ideal:1280},height:{ideal:720}}
  const acquired=await navigator.mediaDevices.getUserMedia({audio:false,video})
  if(id!==gen||document.hidden){acquired.getTracks().forEach(t=>t.stop());return}
  stream=acquired;streamId=Date.now()
  const track=stream.getVideoTracks()[0]
  track.onended=()=>{if(id===gen){stop();status('Camera stopped. Tap start again.')}}
  track.contentHint='motion'
  rec={status:'Off',error:''}
  $('#start').textContent='Stop camera';$('#start').disabled=false
  v.srcObject=stream;await v.play();if(id!==gen)return
  v.style.transform=c.style.transform=front?'scaleX(-1)':''
  active=true;$('#guide').style.display='block'
  previewAt=-100;remoteRate=sourceRate=null;remote=visible=false
  const route=$('#route')
  if(route)route.disabled=true
  const sendRTC=(rtc,to)=>send({type:'info',to,rtc})
  link=new Uplink({send:sendRTC,enabled:route?.value!=='pixel'&&typeof RTCPeerConnection!=='undefined',
    onLocal:reason=>void localStart(id,reason),onPreview:m=>{
     if(id!==gen)return
     if(!remote){remote=true;localStop()}
     remoteRate=m.fps;posePreview(m.p)
    }})
  link.start(stream,describe());monitor(id);showRates()
  try{const wake=await navigator.wakeLock?.request('screen');if(id!==gen){wake?.release().catch(()=>{});return}lock=wake}catch{}
 }catch(e){if(id!==gen)return;stop();status(e.name==='NotAllowedError'?'Allow camera in site permissions, then retry':String(e.message).slice(0,155))}
 finally{if(id===gen){$('#start').disabled=!ready&&!stream;$('#flip').disabled=false}}
}
function stop(){
 const wasOpen=!!stream
 ++gen;active=false;remote=false
 clearInterval(reportTimer)
 if(monitorRequest!=null)v.cancelVideoFrameCallback?.(monitorRequest)
 monitorRequest=null
 link?.close();link=null;localStop()
 $('#start').disabled=!ready;$('#flip').disabled=false
 if($('#route'))$('#route').disabled=false
 stream?.getTracks().forEach(t=>t.stop());stream=null;v.srcObject=null;const oldLock=lock;lock=null;oldLock?.release().catch(()=>{});ctx.clearRect(0,0,c.width,c.height)
 $('#guide').style.display='none';$('#start').textContent='Start camera';$('#rates').textContent='No frames are being processed.';status('Camera off');if(wasOpen)send({type:'off',streamId})
}
$('#start').onclick=()=>stream?stop():start()
$('#flip').onclick=()=>{const restart=active;if(restart)stop();front=!front;$('#lens').textContent=front?'01 / FRONT CAMERA':'02 / REAR CAMERA';if(restart)start()}
window.addEventListener('pagehide',()=>{closing=true;stop();ws?.close()})
window.addEventListener('pageshow',e=>{if(e.persisted){closing=false;connect()}})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)stop()})
connect()
