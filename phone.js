import {phoneLink} from './pair-phone.js?v=60'
import {words} from './pair-ui.js?v=60'
import {picture} from './pair-art.js?v=60'
import {Uplink} from './uplink.js?v=60'
import {PoseEngine} from './pose-engine.js?v=60'
import {FrameSource} from './frame-source.js?v=60'
import {openCamera,zoomOut,cameraReport,cameraLine,browserBuild,Rate} from './camera-view.js?v=60'
import {Exposure} from './exposure.js?v=60'
import {Level} from './level.js?v=60'
import {CameraRetry} from './camera-retry.js?v=60'
import {askCamera,watchPictures} from './camera-watch.js?v=60'
const $=q=>document.querySelector(q),v=$('video'),c=$('canvas'),ctx=c.getContext('2d')
const now=()=>performance.now(),status=s=>$('#status').textContent=s
let install=null,offered=false
let ws,seq=0,front=true,stream,active=false,ready=false,gen=0
let wanted=true,allowed=false,starting=false,problem=null,shown=null,unlinkedAt=now()
let permission=null,told,lock=null,locking=false,movedAt=now(),hiddenAt=0
let streamId=0,rec=null,local=null,link=null,previewAt=0,remote=false,sourceRate=null
let reportTimer,monitorRequest,level
let remoteRate=null,visible=false,fallbackReason=''
let camera=null,build={}
void browserBuild().then(b=>{build=b})
function send(x){
 if(ws?.readyState!==1||ws.bufferedAmount>65536)return false
 ws.send(JSON.stringify(x));return true
}
const paired=()=>!['scan','used','replaced','elsewhere'].includes(ws.pairing.phase)
// A tap can help only if there is a Mac to film for, or a permission to give.
function tappable(){
 if(!paired()||starting||problem==='denied')return false
 return !!stream||ready||!ws.pairing.fresh&&(!allowed||problem==='busy')
}
function step(){
 const {phase,since,fresh,known}=ws.pairing,waited=now()-since
 if(!paired())return phase
 if(problem&&!(fresh&&!ready))return problem
 if(starting)return 'starting'
 if(ready)return stream?null:fresh&&known?'other':'linked'
 if(phase!=='seeking')return phase
 return fresh?waited>9000?'again':phase:waited>5000?'alone':phase
}
// One picture and a few words, unless the camera image itself says it.
function show(){
 const name=step()
 $('#start').hidden=$('#flip').hidden=!tappable()
 for(const style of ['primary','big'])$('#start').classList.toggle(style,!stream)
 $('#install').hidden=!offered||!ready||!!problem||ws.pairing.fresh
 tell()
 void stayAwake()
 $('#picture').hidden=!name
 $('#view').classList.toggle('waiting',!!name)
 if(name===shown)return
 shown=name
 if(!name)return showRates()
 const [art,say,more]=words.phone[name]
 $('#picture').innerHTML=picture(art)
 status(say);$('#rates').textContent=more
}
// The Mac shows what the phone needs, so nobody waits for nothing.
function tell(){
 if(!ready)return
 const need=document.hidden?'away':stream||starting||problem==='retry'?null:['denied','busy'].includes(problem)?problem:'tap'
 if(need!==told&&send({type:'need',need}))told=need
}
// The phone stands across the room, and a dark phone cannot be found. It stays
// lit while it films, and for a good while after anything last happened.
async function stayAwake(){
 const lit=wanted&&!document.hidden&&paired()&&(!!stream&&ready||now()-movedAt<PATIENCE)
 if(!lit){
  const old=lock
  lock=null
  old?.release().catch(()=>{})
 }
 if(!lit||lock||locking||!navigator.wakeLock)return
 locking=true
 try{
  const mine=lock=await navigator.wakeLock.request('screen')
  mine.addEventListener('release',()=>{if(lock===mine)lock=null})
 }catch{}finally{locking=false}
}
// With the player's permission the camera needs no tap, but only for a Mac that
// the player has chosen before. A link may lead to somebody else's.
function begin(){
 if(wanted&&allowed&&!ws.pairing.fresh&&!stream&&!starting&&!document.hidden&&paired()&&(ready||now()-unlinkedAt<REST))void start()
}
function connect(){
 ws=phoneLink()
 ws.onpairing=()=>{
  if((!paired()||ws.pairing.fresh)&&(stream||starting))stop()
  begin();offer();show()
 }
 ws.onopen=()=>send({type:'auth'})
 ws.onmessage=e=>{
  const t=now(),m=JSON.parse(e.data)
  if(m.type==='ready'){ready=true;told=undefined;movedAt=now();share();begin();offer();show()}
  if(m.type!=='ping')return
  if(Number.isFinite(m.a))send({type:'sync',id:m.id,a:m.a,b:t,c:now()})
  if(m.acceptVideo)link?.invite(m.id)
  if(m.rtc)void link?.signal(m.id,m.rtc)
 }
 // The camera stays warm for a moment. Most interruptions are short.
 ws.onclose=()=>{ready=false;unlinkedAt=movedAt=now();unshare();show()}
 show()
 setInterval(()=>{
  if(stream&&!ready&&!starting&&now()-unlinkedAt>REST)stop()
  show()
 },1000)
}
const REST=30000,PATIENCE=600000
function share(){
 if(!active||!ready||link||ws.pairing.fresh)return
 const id=gen
 remote=false;remoteRate=null
 link=new Uplink({send:(rtc,to)=>send({type:'info',to,rtc}),enabled:$('#route').value!=='pixel'&&typeof RTCPeerConnection!=='undefined',
  onLocal:reason=>void localStart(id,reason),onPreview:m=>{
   if(id!==gen)return
   if(!remote){remote=true;localStop()}
   remoteRate=m.fps;posePreview(m.p)
  }})
 link.start(stream,{...describe(),camera:report()})
}
function unshare(){link?.close();link=null;localStop();remote=visible=false;ctx.clearRect(0,0,c.width,c.height)}
function describe(){
 const settings=stream.getVideoTracks()[0].getSettings()
 return {streamId,rate:camera.rate.fps,lens:settings.facingMode||(front?'user':'environment'),zoom:settings.zoom??null,
  recordStartMs:rec?.startedMs??null,recording:rec?.status||'Off',tilt:level?.tilt??null}
}
function report(){
 return cameraReport(stream.getVideoTracks()[0],v,{...camera,fps:camera.rate.fps,state:camera.exposure.state(),build})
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
 if(!active||!stream||shown)return
 const w=v.videoWidth,h=v.videoHeight
 if(w&&h&&(c.width!==w||c.height!==h)){
  c.width=w;c.height=h;$('#view').style.aspectRatio=w+'/'+h
 }
 const rate=remote?remoteRate:local?.rate
 const fps=n=>Number.isFinite(n)?Math.round(n):'…'
 const step=remote?'Mac':local?.model?'Pixel only (slow)':local?.engine?'Pixel only':'connecting'
 const up=level?.tilt==null?'tilt unknown':'up '+Math.round(level.tilt*180/Math.PI)+'°'
 $('#rates').textContent=cameraLine(report())+' · '+up+' → '+step+' '+fps(rate)
 status(!rate?remote?'Tracking on Mac…':local?'Starting Pixel tracking…':link?.loading?'Mac is loading…':'Connecting video to Mac…':visible?'Pose visible':'Step into view')
}
function watchCamera(id){
 const track=stream.getVideoTracks()[0]
 let last=-Infinity
 camera.timer=setInterval(()=>{
  if(id!==gen||!active)return
  const t=now(),frames=track.stats?.deliveredFrames
  camera.fpsFrom=Number.isFinite(frames)?'camera':'preview'
  camera.rate.add(t,frames??camera.presented)
  if(camera.exposure.steady&&t-last<580)return
  last=t
  camera.light=brightness()
  void camera.exposure.tick(t,camera.light,camera.rate.fps)
 },200)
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
  camera.presented=m.presentedFrames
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
  void link?.report({fps:sourceRate,light:camera.light,camera:report(),recording:rec.status,recordError:rec.error||'',tilt:level.tilt})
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
probe.width=probe.height=32
const px=probe.getContext('2d',{willReadFrequently:true})
function brightness(){
 if(v.readyState<2||!v.videoWidth)return null
 px.drawImage(v,v.videoWidth*.15,v.videoHeight*.1,v.videoWidth*.7,v.videoHeight*.85,0,0,32,32)
 const d=px.getImageData(0,0,32,32).data
 let l=0;for(let i=0;i<d.length;i+=4)l+=.299*d[i]+.587*d[i+1]+.114*d[i+2]
 return Math.round(l*10/1024)/10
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
 const {meta:m,p,world,ms,delegate,search=null}=o,t=m.callbackMs
 if(tooOld(r,t,m.captureMs))return
 r.frames++
 if(now()-r.at>=950){r.rate=r.frames*1000/(now()-r.at);r.frames=0;r.at=now();showRates()}
 posePreview(p)
 const due=now()-r.reported>=950
 if(due)r.reported=now()
 send({type:'frame',seq:seq++,version:3,...r.info,tilt:level.tilt,pathId:r.id,rate:camera.rate.fps,...(due?{camera:report()}:{}),
  pipeline:r.model?'pixel-inline':'pixel-worker',fallbackReason,recording:rec.status,recordError:rec.error||'',
  mediaMs:m.mediaMs,presented:m.presented,captureMs:m.captureMs??null,world,t,aspect:m.w/m.h,ms,
  light:camera.light,search,p,w:m.w,h:m.h,delegate,sent:now(),sourceFps:sourceRate,trackedFps:r.rate,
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
    publish(r,{meta:{mediaMs:m.mediaTime*1e3,callbackMs:t,captureMs:m.captureTime,presented:m.presentedFrames,w:v.videoWidth,h:v.videoHeight,source:'inline'},p,world,ms,search:p?null:{state:'off',reason:'inline'},delegate:r.delegate})
    r.errors=0
   }catch{if(++r.errors>3)fail()}
  }
  tick()
 }catch{if(local===r)fail()}
}
async function localStart(id,reason){
 if(id!==gen||!active||local)return
 remote=false;fallbackReason=reason||'Local tracking selected'
 const r=local={id:crypto.randomUUID(),at:now(),reported:-Infinity,frames:0,errors:0,info:describe()}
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
const retry=new CameraRetry({start:()=>{
 begin()
 if(!starting&&!stream&&problem==='retry'){problem='busy';show()}
}})
function fail(reason='busy'){
 stop()
 problem=reason==='busy'&&wanted&&allowed&&!document.hidden&&retry.later()?'retry':reason
 show()
}
async function start(){
 const id=++gen
 starting=true;if(problem!=='retry')problem=null;show()
 try{
  const {stream:acquired,...opened}=await openCamera(c=>askCamera(x=>navigator.mediaDevices.getUserMedia(x),c,allowed),front?'user':'environment')
  if(id!==gen||document.hidden){acquired.getTracks().forEach(t=>t.stop());return}
  stream=acquired;streamId=Date.now()
  const track=stream.getVideoTracks()[0]
  track.onended=()=>{if(id===gen)fail()};watchPictures(track,v,track.onended)
  track.contentHint='motion'
  rec={status:'Off',error:''}
  allowed=true
  $('#start').textContent='Stop camera'
  v.srcObject=stream;await v.play();if(id!==gen)return
  const zoomed=await zoomOut(track);if(id!==gen)return
  camera={...opened,zoomed,rate:new Rate(),light:null,exposure:new Exposure(track,zoomed==='zoomed out'?{zoom:track.getSettings().zoom}:{})}
  v.style.transform=c.style.transform=front?'scaleX(-1)':''
  active=true;problem=null;retry.works();$('#guide').style.display='block'
  level=new Level({target:window,front,onChange:showRates});level.start()
  previewAt=-100;remoteRate=sourceRate=null;remote=visible=false
  $('#route').disabled=true
  share();monitor(id);watchCamera(id)
 }catch(e){
  if(id!==gen)return
  if(e.name!=='NotAllowedError')return fail()
  allowed=false
  fail(permission?.state==='denied'?'denied':'ask')
 }finally{if(id===gen){starting=false;show()}}
}
function stop(){
 const wasOpen=!!stream
 ++gen;active=starting=false
 clearInterval(reportTimer);clearInterval(camera?.timer);camera?.exposure.close()
 if(monitorRequest!=null)v.cancelVideoFrameCallback?.(monitorRequest)
 monitorRequest=null
 unshare()
 level?.stop();level=null
 $('#route').disabled=false
 stream?.getTracks().forEach(t=>t.stop());stream=null;v.srcObject=null
 $('#guide').style.display='none';$('#start').textContent='Start camera';show();if(wasOpen)send({type:'off',streamId})
}
$('#start').onclick=()=>{
 retry.stop();problem=null
 wanted=!stream
 if(stream)return stop()
 unlinkedAt=movedAt=now()
 if(ws.pairing.fresh){
  try{localStorage.removeItem('southpaw.offered')}catch{}
  ws.confirm()
 }
 if(!starting)void start()
}
$('#flip').onclick=()=>{retry.stop();const restart=active;if(restart)stop();front=!front;$('#lens').textContent=front?'01 / FRONT CAMERA':'02 / REAR CAMERA';if(restart)start()}
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenAt=Date.now();retry.stop();return stop()}
 // Stop camera was meant for that evening, not for the next one.
 if(Date.now()-hiddenAt>PATIENCE)wanted=true
 unlinkedAt=movedAt=now();problem=null
 check()
})
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;offer();show()})
// The phone is usually out of reach by now, so the offer comes back on a few
// visits. Once it was tapped, or the icon exists, it is over.
const VISITS=5,offers={
 get count(){try{return +localStorage.getItem('southpaw.offered')||0}catch{return 0}},
 set count(n){try{localStorage.setItem('southpaw.offered',n)}catch{}}
}
function offer(){
 if(!install||!ready||ws.pairing.fresh||offered||offers.count>=VISITS)return
 offers.count++
 offered=true
}
$('#install').onclick=()=>{offers.count=VISITS;offered=false;show();void install.prompt()}
function check(){
 if(permission){
  allowed=permission.state==='granted'
  if(permission.state==='denied')problem='denied'
  else if(allowed||problem==='denied')problem=null
 }
 begin();show()
}
connect()
navigator.permissions?.query({name:'camera'}).then(p=>{
 permission=p
 p.onchange=check
 check()
}).catch(()=>{})

