import {counterLead,projectedWindow} from './counter-time.js'
import {snapshot} from './map-log.js'
import {RingHistory} from './ring-history.js'
import {Spar,levels} from './spar.js?v=45'
import {LiveLesson,reasons} from './tutorial.js?v=45'
import {Hands,version} from './current.js'
import {Shots,toRing} from './strikes.js'
import {paintRing} from './arena.js'
import {StreamTime} from './stream-time.js'
import {PixelReceiver} from './pixel-receiver.js'
import {MacCamera} from './mac.js'
import {CornerAudio} from './corner-audio.js'
import {SessionRecorder} from './browser-record.js'
import {FightLog as BrowserFightLog,downloadLast as downloadBrowserLast,setupRecordings} from './browser-fights.js'
import {desktopLink} from './pair-desktop.js'

const hosted=true
const $=id=>document.getElementById(id)
const text=(id,s)=>{const e=$(id);if(e.textContent!==String(s))e.textContent=String(s)}
const cameraName=hosted?'Device camera':'Mac camera'
if(hosted){
 document.body.dataset.hosted='true'
 $('recordings').hidden=false
 text('privacy','Camera rounds save silent video and tracking in this browser. Manage them in Recordings.')
 text('cameraHelp','The ms reading estimates time from camera capture to drawing when available. Projector delay is extra. Silent camera video and tracking are stored in this browser. Use Recordings to review or download them. Clearing site data removes them.')
 setupRecordings()
}
text('mac',cameraName)
const now=()=>performance.now(), clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const med=a=>{
 if(!a.length)return null
 const values=a.slice().sort((x,y)=>x-y),k=a.length>>1
 return a.length%2?values[k]:(values[k-1]+values[k])/2
}
const fmtTime=ms=>Math.floor(Math.ceil(ms/1e3)/60)+':'+String(Math.ceil(ms/1e3)%60).padStart(2,'0')
const storage={get(k,def){try{return localStorage.getItem('sp4'+k)??def}catch{return def}},set(k,v){try{localStorage.setItem('sp4'+k,v)}catch{}}}
const paths=new Shots(),historyRing=new RingHistory()
let targets=null,contacts={},reaction={},sampleDelays=[],resolutions=[],pendingHands=new Map()
const audio=new CornerAudio(),detector=new Hands(),log=new BrowserFightLog(),identity=crypto.randomUUID()
let mode='lobby',input='pixel',game,armed=false,pair,socket,linked=false,feed=false,stream,latest,pose
let speedLog=[],latestSpeed={},speedPending=new Map(),recentShots=[]
let remote=null,previousPath=null,performanceFrames=[],pixelTimeline=null
let voice=storage.get('voice','fx'),mark=0,lastTick=0,lastPaint=0,lastFrame=-1e6,lastGood=-1e6,oldMedia=0
let endNote='',flashUntil=0,hand='left',num=0
let records=[],clocks=[],offset=null,latencies=[],frameGaps=[],lastRate=0,liveFps=0
let keyHeld=new Set(),swings=[]
const age={hit:-1e6,hurt:-1e6,block:-1e6,punch:-1e6,miss:-1e6,evade:-1e6,covered:-1e6,leftPunch:-1e6,rightPunch:-1e6}
const line=document.querySelector('#line>div'),hands=[...$('hands').children]
const fallback=()=>({valid:true,ready:true,guard:[false,false],duck:false,lean:0,events:[]})
let tutorial=false
function chooseLesson(on){
 tutorial=on
 document.body.dataset.tutorial=String(on)
 $('tutorial').setAttribute('aria-pressed',String(on))
 $('freeMode').setAttribute('aria-pressed',String(!on))
 $('practiceIntro').hidden=!on;$('freeIntro').hidden=on
 $('skip').hidden=!on;$('again').hidden=!on
 text('end',on?'End tutorial':'End round')
 text('rematch',on?'Free sparring →':'Rematch →')
 pairing()
}
$('tutorial').onclick=()=>chooseLesson(true)
$('freeMode').onclick=()=>chooseLesson(false)
function setMode(s){
 $('lesson').hidden=!(tutorial&&s==='play')
 $('lessonTarget').hidden=true
 if(s!==mode)historyRing.reset()
 if(mode!==s&&log.active&&s!=='lobby')journal('transition',{from:mode,to:s})
 $('command').hidden=s!=='countdown';$('pop').hidden=s!=='play'
 mode=s;document.body.dataset.mode=s
 for(const k of ['lobby','summary','cal','hud','pause']){
  $(k).hidden=!({lobby:['lobby'],summary:['over'],cal:['cal','lost'],hud:['play','countdown','cal','lost','pause'],pause:['play','countdown']})[k].includes(s)
 }
 if(s==='lobby'){$('lobby').scrollTop=0;bestText()}
 if(s==='over')$('summary').scrollTop=0
}
function bestKey(kind){return [version,kind,$('difficulty').value,$('duration').value].join('.')}
function bestText(){
 const scores=['mac','pixel'].map(k=>[k,+storage.get(bestKey(k),'0')]).filter(a=>a[1])
 text('best',scores.map(([k,n])=>(hosted&&k==='mac'?'camera':k)+' best   '+n.toLocaleString()+' pts').join('  /  '))
}
for(const [id,values] of [['difficulty',Object.keys(levels)],['duration',['60','90','180']]]){
 const el=$(id),v=storage.get(id,el.value)
 if(values.includes(v))el.value=v
 el.onchange=()=>{storage.set(id,el.value);bestText()}
}
function setVoice(v){
 voice=v;audio.setMode(v);storage.set('voice',v)
 text('sound',v==='fx'?'Effects':'Muted')
}
setVoice(voice)
$('sound').onclick=()=>{audio.unlock();setVoice(voice==='fx'?'mute':'fx');audio.play('click')}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}
document.addEventListener('fullscreenchange',()=>text('full',document.fullscreenElement?'Exit full screen':'Full screen'))
$('how').onclick=()=>$('help').showModal()
$('dismiss').onclick=()=>$('help').close()
$('last').onclick=async()=>{if(!await downloadBrowserLast())text('last','No saved fights yet')}
$('export').onclick=()=>{if(!log.download())text('saved','Export unavailable')}
const p95=arr=>arr.length?arr.toSorted((a,b)=>a-b)[Math.ceil(.95*arr.length)-1]:null
let lastCameraNotice=0
let macActive=false,macMessage='',lastPixel=null,pixelAt=-Infinity,auth=false,recProblem='',roundId,saving=false,attempt=0
const mac=new MacCamera(), styles={left:'straight',right:'straight'},releases=new Map()
const inputName=()=>input==='keys'?'Keyboard':input==='pixel'?'Pixel':hosted?'Camera':'Mac'
function recording(){
 const rec=$('rec'),stat=macActive?mac.recording:pixelRec?.status||(log.active&&input==='pixel'?'Tracking only':'')
 const bad=recProblem||latest?.recordError||stat==='Error'
 rec.hidden=!(bad||macActive||pixelRec||saving||log.active&&input==='pixel')
 rec.classList.toggle('bad',!!bad)
 text('rec',bad?(recProblem||'Video save failed'):saving?'Saving video':stat==='REC'||mac.recording==='REC'?'● REC':stat||'Starting')
 rec.title=recProblem||latest?.recordError||(hosted?'Silent video in this browser':'Silent video saved on this Mac')
}
function pairing(){
 const keys=input==='keys'&&mode!=='lobby'
 const device=macActive?cameraName:latest?.pipeline==='webrtc-mac'?(hosted?'Pixel':'Pixel → Mac'):latest?.lens==='user'?'Front camera':latest?.lens==='environment'?'Rear camera':'Pixel'
 text('connection',keys?'Keyboard':feed?device+'  /  '+liveFps+' fps':macActive?cameraName:linked?'Pixel paired':'Browser play')
 $('connection').classList.toggle('on',keys||feed)
 $('stopMac').hidden=!macActive
 recording()
 if(mode!=='lobby')return
 if(hosted){
  text('pairTitle',feed?'Pixel connected':linked?'Pixel paired':'Choose your camera')
  text('pairHint',feed?'Step back until your head, hands and waist stay in view.':linked?'Tap Start camera on your Pixel. Keep the phone page open.':'Use this device’s camera or pair your Pixel. Keep your head, hands and waist in view.')
  text('start',feed?(tutorial?'Train with Pixel':'Fight with Pixel'):linked?'Pair again':'Use Pixel')
  $('start').disabled=!auth||saving
  $('mac').disabled=saving
  return
 }
}
function error(s=''){text('error',s);$('error').hidden=!s}
function journal(kind,payload={},at=now()){
 if(input==='keys'||!stream)return
 const entry={type:'journal',streamId:stream,kind,roundId,phase:mode,elapsed:game?.time||0,at,source:input,...payload}
 if(log.active)log.journal(entry)
}
function event(e){
 const at=now()
 log.event({...e,receiptMs:at})
 journal('event',{event:e},at)
}
function canReceive(){
 return !document.hidden&&!macActive&&typeof RTCPeerConnection==='function'&&typeof Worker==='function'
}
function sendToPixel(message){
 if(!auth||socket?.readyState!==1||socket.bufferedAmount>65536)return false
 socket.send(JSON.stringify({type:'ping',id:identity,...message}))
 return true
}
function ping(){if(linked)sendToPixel({a:now(),acceptVideo:canReceive()})}
function inputPixel(raw,at){
 const timeline=pixelTimeline??=new StreamTime()
 let clock
 for(const c of clocks)if(at-c.at<3500&&(!clock||c.rtt<clock.rtt))clock=c
 const reason=timeline.stale(raw,at,clock)
 if(reason){
  if(!macActive&&log.active&&input==='pixel')journal('stalePose',{reason,seq:raw.seq,pathId:raw.pathId,clockRttMs:clock.rtt,
   captureAgeMs:Number.isFinite(raw.captureMs)?at+clock.off-raw.captureMs:null,callbackAgeMs:at+clock.off-raw.t},at)
  return
 }
 const m=timeline.map(raw,at)
 if(!m)return
 lastPixel=m;pixelAt=at
 if(!macActive&&!(input==='mac'&&log.active))frame(m,at)
}
let pixelRec=null
function stopPixelVideo(){
 const previous=pixelRec
 pixelRec=null
 if(previous)void previous.stop().catch(()=>{recProblem='Video save failed';recording()})
 recording()
}
function syncPixelVideo(){
 const run=remote?.run
 const media=run?.video?.srcObject
 if(!log.active||input!=='pixel'||!media)return
 if(pixelRec?.roundId===roundId&&pixelRec?.media===media)return
 stopPixelVideo()
 const rec=pixelRec=new SessionRecorder({source:'pixel',streamId:run.info.streamId,roundId,
  onStatus:state=>{if(state==='Error'&&roundId===rec.roundId)recProblem='Video save failed';recording()}})
 rec.media=media
 rec.start(media)
}
addEventListener('pagehide',stopPixelVideo)
function resetRemote(){
 stopPixelVideo()
 const r=remote;remote=null;r?.close()
}
function receivePixel(m){
 if(!m.rtc||m.to&&m.to!==identity)return
 if(m.rtc.type==='hello'){ping();return}
 if(m.rtc.type==='offer'&&!canReceive()){
  sendToPixel({rtc:{id:m.rtc.id,type:'fallback',reason:'Mac receiver inactive'}});return
 }
 if(!remote&&m.rtc.type!=='offer')return
 remote??=new PixelReceiver({
  offset:()=>offset,send:rtc=>sendToPixel({rtc}),
  onFrame:(packet,at)=>{
   syncPixelVideo()
   packet.recording=pixelRec?.status||'Off'
   packet.recordError=pixelRec?.error||''
   packet.recordStartMs=pixelRec?.startedMs??null
   packet.clipId=pixelRec?.clipId
   if(log.active&&input==='pixel')journal('remotePose',{streamId:packet.streamId,packet},at)
   inputPixel(packet,at)
  },
  onStop:id=>{stopPixelVideo();if(lastPixel?.streamId===id&&lastPixel.pipeline==='webrtc-mac')pixelAt=-Infinity}
 })
 void remote.signal(m.rtc).catch(()=>remote?.close('Video connection failed'))
}
let retry=0
async function connect(){
 clearTimeout(retry)
 try{
  pair={phoneAvailable:true,recording:true}
  const ws=socket=desktopLink()
  ws.onopen=()=>ws.send(JSON.stringify({type:'auth'}))
  ws.onclose=()=>{if(ws!==socket)return;resetRemote();auth=linked=false;pair=null;pixelAt=-Infinity;if(!macActive){feed=false;lost()}pairing();retry=setTimeout(connect,1500)}
  ws.onmessage=e=>{
   if(ws!==socket)return
   const at=now(),m=JSON.parse(e.data)
   if(m.type==='info'){receivePixel(m);return}
   if(m.type==='ready'){auth=true;pairing();if(log.active)event({type:'reconnected',at:game.time})}
   if(m.type==='journalError'){recProblem='Tracking save failed';recording()}
   if(m.type==='status'){
    const was=linked;linked=!!m.connected
    if(!linked){lastPixel=null;resetRemote();offset=null;clocks=[];pixelAt=-Infinity;if(!macActive){feed=false;latest=null;lost()}}
    if(!was&&linked){ping();setTimeout(ping,150);setTimeout(ping,400)}
    pairing()
   }
   if(m.type==='off'){lastPixel=null;resetRemote();pixelAt=-Infinity;if(!macActive){feed=false;latest=null;lastFrame=-1e6;pairing();lost()}}
   if(m.type==='sync'&&m.id===identity){
    const rtt=at-m.a-(m.c-m.b)
    if(rtt>=0&&rtt<350){
     clocks=clocks.filter(a=>at-a.at<12000)
     clocks.push({rtt,off:((m.b-m.a)+(m.c-at))*.5,at});offset=clocks.reduce((a,b)=>a.rtt<b.rtt?a:b).off
    }
   }
   if(m.type==='frame'&&Number.isFinite(m.t)&&m.aspect>0&&m.aspect<6){
    if(!remote?.run?.count)inputPixel(m,at)
   }
  }
 }catch{
  pair=null;pairing()
  if(hosted)error('Pixel pairing is unavailable. You can use this device’s camera or play with keys.')
  else retry=setTimeout(connect,1800)
 }
}
setInterval(ping,1000);connect()
function prepare(kind){
 paths.reset();contacts={};reaction={};sampleDelays=[];resolutions=[];pendingHands.clear()
 speedLog=[];latestSpeed={};speedPending.clear();recentShots=[]
 $('recentShots').replaceChildren()
 for(const side of ['left','right'])text(side+'Speed','')
 $('shotSpeed').hidden=true
 $('roundSpeed').hidden=true
 armed=false;input=kind;game=tutorial?new LiveLesson():new Spar({seconds:+$('duration').value,level:$('difficulty').value})
 for(const [id,s] of [['points','0 PTS'],['count','0 LANDED'],['clock',fmtTime(game.end)],['contacts',''],['streak',''],['quick',''],['pop','']])text(id,s)
 for(const id of ['him','health','energy','tire'])$(id).style.width='100%'
 $('framing').hidden=true;records=[];frameGaps=[];performanceFrames=[];latencies=[];lagRing=[];drawTimes=[];callbackTimes=[];lastRendered=null;paintSource=null;flashUntil=0;hand='left';recProblem=''
 for(const k in age)age[k]=-1e6
 oldMedia=0;swings=[];keyHeld.clear();releases.clear()
 $('skeleton').hidden=$('resetGuard').hidden=$('pausedCam').hidden=kind==='keys'
 if(kind!=='keys'){
  detector.reset();pose=null;lastGood=-1e6;$('backupQr').hidden=true;text('newCode',hosted?'Pair Pixel':'Show QR')
  setMode('cal')
  text('phase','Camera setup');text('instruction','Step into view');text('detail','Face the camera with fists near your cheeks. Keep your head and wrists visible.')
  $('fill').style.width=0;$('newCode').hidden=kind==='mac'||feed
  roundId=crypto.randomUUID()
  const settings={roundId,detector:version,ruleset:'ring-4.5',mapVersion:1,timing:'alignment-wide',format:tutorial?'tutorial':'spar',level:game.level,seed:game.seed,seconds:game.seconds,source:{input:kind,pipeline:latest?.pipeline,w:latest?.w,h:latest?.h,rate:latest?.rate,lens:latest?.lens}}
  log.start(settings);syncPixelVideo();journal('settings',{settings})
 }else{pose=fallback();countdown()}
 pairing()
}
function releaseMac(){
 if(!macActive)return
 ++attempt;macActive=false;feed=false;saving=true;latest=null;lastFrame=-1e6;stream=null;pairing()
 void mac.stop().finally(()=>{
  saving=false
  if(!macActive&&lastPixel&&now()-pixelAt<900)frame(lastPixel,pixelAt)
  pairing()
 })
}
let warmed=false
function preloadPose(){
 if(warmed)return
 warmed=true
 // Warm the HTTP cache while the player pairs the two devices.
 for(const file of ['pose.task','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_internal.js']){
  const resource=new URL('./vendor/'+file,import.meta.url)
  void fetch(resource,{cache:'force-cache'}).then(r=>r.arrayBuffer()).catch(()=>{})
 }
}
async function activate(kind){
 if(tutorial&&kind==='keys')return
 error();audio.unlock()
 if(saving)return
 if(kind==='pixel'&&!feed){
  preloadPose()
  await socket?.pair();return
 }
 if(kind!=='mac'){prepare(kind);return}
 const run=++attempt
 macActive=true;feed=false;latest=null;stream=null;macMessage='Starting '+cameraName;lastFrame=-1e6
 prepare('mac')
 try{
  const started=await mac.start({hosted,roundId,onFrame:m=>{if(macActive&&attempt===run)frame(m,now())},
   onStatus:s=>{if(run===attempt){macMessage=s;if(/could not|failed|recording error/i.test(s))recProblem='Video save failed';recording()}else if(/could not|failed/i.test(s)){recProblem='Video save failed';recording()}},
   onStop:reason=>{if(run===attempt){goHome();error(reason||cameraName+' stopped')}}})
  if(!started||run!==attempt)return
 }catch(e){if(run===attempt){goHome();error(e.message||cameraName+' unavailable')}}
}
$('start').onclick=()=>activate('pixel');$('mac').onclick=()=>activate('mac');$('keys').onclick=()=>activate('keys')
function repeat(on){
 if(saving)return
 chooseLesson(on)
 if(input==='pixel'&&!feed)goHome()
 return activate(input)
}
$('rematch').onclick=()=>repeat(false)
$('again').onclick=()=>repeat(true)
$('corner').onclick=()=>goHome()
function closeLog(s){
 const {clean,...summary}=s
 journal('summary',{summary:{...summary,cleanCount:clean.length}})
 log.finish(s);stopPixelVideo()
}
function goHome(){
 if($('break').open)$('break').close()
 settlePending('exit')
 endSpeeds('exit')
 if(log.active)closeLog({...game.summary(),interrupted:true})
 releaseMac();audio.stop();keyHeld.clear();game=null;pose=null;armed=false;setMode('lobby');pairing()
}
$('stopMac').onclick=()=>{if($('break').open)$('break').close();settlePending('stop');if(game?.time>0){game.finish('retired');handleEvents()}else goHome()}
$('exitCal').onclick=goHome
$('newCode').onclick=()=>{
 return socket?.pair()
}
function countdown(){
 setMode('countdown');mark=now();num=0;keyHeld.clear();swings=[];releases.clear();lastTick=mark
 if(input!=='keys')event({type:'countdown',at:game.time,calibration:detector.base})
}
function startPlay(t,recovered=false){
 setMode('play');lastTick=t
 if(!recovered)audio.play('bell')
 game.resume()
 event({type:recovered?'trackingResume':'play',at:game.time})
 game.step(0,pose);handleEvents()
}
function lost(){
 if(input==='keys'||!['play','countdown'].includes(mode))return
 settlePending('lost')
 endSpeeds('lost')
 if(game.done)return
 paths.reset();pendingHands.clear();setMode('lost');audio.stop()
 text('phase','Time stopped');text('instruction','Step into view');text('detail','Face the camera with your head and shoulders in frame.')
 $('newCode').hidden=feed||input==='mac';$('fill').style.width='0';event({type:'trackingPause',at:game.time})
}
function pause(){
 if(!['play','countdown'].includes(mode))return
 settlePending('pause')
 endSpeeds('pause')
 if(game.done)return
 paths.reset();pendingHands.clear();setMode('pause');keyHeld.clear();audio.stop();$('break').showModal()
 event({type:'pause',at:game.time})
}
function resume(reset=false){
 $('break').close();audio.unlock()
 if(input!=='keys'){
  if(reset)detector.reset();else detector.clear()
  if(reset||!feed||!pose?.ready){setMode('play');lost();return}
 }
 countdown()
}
$('pause').onclick=pause;$('resume').onclick=()=>resume();$('resetGuard').onclick=()=>resume(true)
$('break').oncancel=e=>{e.preventDefault();resume()}
$('skip').onclick=()=>{
 if(!tutorial||mode!=='pause')return
 game.skip();$('break').close();handleEvents()
 if(!game.done)resume()
}
$('end').onclick=()=>{$('break').close();game.finish('retired');handleEvents()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
// Refinement is optional. A swing already shown in play must still resolve
// once, using the last valid pose, before tracking, the stream or time stops.
function settlePending(reason){
 if(mode!=='play'||input==='keys'||!pendingHands.size||game.done)return
 const due=paths.flush(reason)
 if(!due.length)return
 for(const e of due){
  const prior=pendingHands.get(e.hand)
  if(prior)prior.earlyResolution=reason
 }
 game.step(0,pose,due.map(place));handleEvents()
}
function frame(m,at){
 const t=Number.isFinite(m.mediaMs)?m.mediaMs:m.t
 const changed=m.streamId!==stream||(m.pathId??null)!==previousPath
 if(!changed&&input!=='keys'&&log.active&&oldMedia&&t<=oldMedia)return
 if(changed){settlePending('stream');endSpeeds('stream')}
 if(changed){previousPath=m.pathId??null;stream=m.streamId;paths.reset();pendingHands.clear();detector.reset();oldMedia=0;records=[];lost()}
 const prevFrame=lastFrame
 feed=true;latest=m;lastFrame=at
 records.push({at,t});while(records.length>1&&at-records[0].at>2000)records.shift()
 if(at-lastRate>400||prevFrame<0||changed){
  lastRate=at;liveFps=Math.round(1000*(records.length-1)/Math.max(1,t-records[0].t));pairing()
 }
 if(armed&&mode==='lobby'&&!document.hidden&&!$('help').open)prepare('pixel')
 if(input==='keys'||!log.active)return
 const clockOffset=input==='mac'?0:offset
 const f={...m,audit:true,callbackMs:m.t,t,at,clockOffset,gameMs:game.time,mode,step:game.serial}
 const gap=oldMedia?t-oldMedia:0;oldMedia=t
 const localCapture=Number.isFinite(m.macCaptureMs)?m.macCaptureMs:Number.isFinite(m.captureMs)&&clockOffset!==null?m.captureMs-clockOffset:null
 const lag=localCapture===null?null:at-localCapture
 const nextPose=detector.update(f)
 const interrupted=gap>425||at-prevFrame>=500
 const bell=game.remaining<=clamp(gap,0,180)
 if(!nextPose.ready||interrupted||bell){
  const reason=!nextPose.ready?'unready':interrupted?'gap':'bell'
  settlePending(reason)
  endSpeeds(reason)
  if(game.done)return
 }
 pose=nextPose
 const live=mode==='play'&&pose.ready&&!interrupted&&!bell
 if(interrupted||!pose.ready)historyRing.reset()
 const sample=live?historyRing.sample(t,localCapture,at,targets):null
 const review=paths.speedReview
 const movement=paths.update(f,live?pose:{...pose,events:[]})
 if(paths.speedReview!==review)endSpeeds('gap')
 if(live)for(const r of paths.speedReview.drain(paths.trail))recordSpeed(r)
 if(changed)journal('settings',{settings:{...log.meta.settings,streamId:stream,w:m.w,h:m.h,rate:m.rate,lens:m.lens}})
 frameAt=at;frameOffset=clockOffset;paintSource=m
 if(pose.recentered)event({type:'recenter',calibration:detector.base,at:game.time})
 const stats={lagMs:lag,detectorMs:now()-at,callbackLagMs:Number.isFinite(m.macCallbackMs)?at-m.macCallbackMs:clockOffset===null?null:at+clockOffset-m.t,gapMs:gap,fps:liveFps,clockOffset,health:game.lives,stamina:game.stamina,opponentHealth:game.hp,phase:game.phase,action:game.action,opponentGuard:game.opponentGuard,attackHand:game.attackHand,progress:game.progress,score:game.score,thrown:game.thrown}
 const target=sample?.map?{geometry:snapshot(sample.map),drawAt:sample.drawAt,basis:sample.basis,guard:sample.guard,capture:sample.capture,counter:sample.counter}:null
 const skipped=live?null:mode!=='play'?mode:!pose.ready?'not ready':interrupted?'gap':'bell'
 log.frame({...f,stats,movement,live,skipped,target},pose)
 journal('frame',{packet:m,pose,stats,movement,live,skipped,target},at)
 if(pose.ready)lastGood=at
 const topEdge=tutorial&&pose.ready&&[15,16,19,20].some(i=>m.p?.[i]?.[3]>.65&&m.p[i][1]<.045)
 const tooClose=pose.ready&&m.p?.[23]?.[1]>1.15&&m.p?.[24]?.[1]>1.15
 if(pose.framing||tooClose||topEdge){
  lastCameraNotice=at
  text('framing',pose.framing||(topEdge?'Leave room above your fists in the frame':'Move back until your waist is in view'))
  $('framing').hidden=false
 }else if(at-lastCameraNotice>650)$('framing').hidden=true
 if(mode==='cal'||mode==='lost'){
  $('newCode').hidden=true;$('backupQr').hidden=true;text('newCode',hosted?'Pair Pixel':'Show QR')
  text('instruction',pose.ready?'Ready':pose.note)
  text('detail',pose.framing||'Face the camera. Keep your head, elbows and wrists in view.')
  $('fill').style.width=(pose.progress||0)*100+'%'
  if(pose.ready&&!document.hidden){
   if(mode==='lost'&&game.time>0){startPlay(at,true)}
   else countdown()
  }
  return
 }
 if(mode!=='play')return
 if(gap>700||gap<0||at-prevFrame>850||at-lastGood>800){
  lost()
  if(pose.ready&&!document.hidden){startPlay(at,true)}
  return
 }
 if(lag>0&&lag<1000)latencies.push(lag)
 if(stats.callbackLagMs>=0&&stats.callbackLagMs!==null&&stats.callbackLagMs<1000)callbackTimes.push(stats.callbackLagMs)
 if(gap>0)frameGaps.push(gap)
 performanceFrames.push({pipeline:m.pipeline||'legacy',inference:m.ms,worker:m.workerMs,queue:m.queueMs,
  captureToReceive:m.captureToReceiveMs,receiveToCallback:m.receiveToCallbackMs,decode:m.decodeMs,
  cameraPreview:m.sourceFps,receiver:m.receiverFps,detector:stats.detectorMs,
  encoded:m.senderStats?.fps,cameraEncode:m.senderStats?.encodeMs,decoded:m.rtcStats?.fps,
  networkRtt:m.rtcStats?.rttMs,buffer:m.rtcStats?.bufferMs})
 if(!pose.ready)return
 // Use the geometry drawn at the selected camera sample when available.
 // The next swing is already visible while its extra sample is arriving.
 if(tutorial)game.observe(f,pose)
 const resolved=movement.settled.map(place)
 game.step(clamp(gap,0,180),pose,resolved);handleEvents()
 if(mode==='play')for(const e of movement.preview){
  beginSwing(e,at)
  pendingSpeed(e.hand,null,at)
  pendingHands.set(e.hand,{at,seq:m.seq,pathId:m.pathId,captureMs:m.captureMs,localCapture,clockOffset,mediaMs:t,targets})
 }
}
function place(e){
 if(e.type!=='strike'||!e.aim)return e
 const prior=pendingHands.get(e.hand)
 const fallback=e.earlyResolution&&prior&&e.measuredAt===prior.mediaMs?prior.targets:targets
 const {map,basis,drawAt,capture,guard,counter,grant}=historyRing.resolve(e.measuredAt,fallback)
 if(!map)return e
 const pt=toRing(e.aim,map.width)
 const contact=map.hit(pt.x,pt.y,12)
 const lead=basis==='capture'&&counter&&!e.earlyResolution?counterLead(e.timing?.turned?paths.turnTrail:paths.trail,+(e.hand==='right'),e):0
 const missDirection=contact.zone==='miss'?map.missDirection?.(pt.x,pt.y):null
 // A camera exposure before the opening can arrive after its first draw.
 // Match by unique expiry so a prior or already spent defense cannot leak.
 const visible=historyRing.grant
 const g=visible&&capture<visible.drawAt?visible:grant
 const defenseTime=basis==='capture'&&g?{until:g.until,elapsedMs:capture-g.drawAt,remainingMs:g.end-capture-lead}:null
 return {...e,contact:{...contact,missDirection,defenseTime,geometry:snapshot(map),displayedAt:map.t,mapBasis:basis,drawAt,guard,counterWindow:projectedWindow(counter,lead),rawCounterWindow:counter,counterLeadMs:lead,
  sampleCaptureMs:capture,mapAgeMs:basis==='capture'?capture-drawAt:null,centers:map.centers(),width:map.width}}
}
function beginSwing(e,t){
 hand=e.hand;age.punch=t;age[hand+'Punch']=t;styles[hand]=e.style||'straight';audio.play('swing')
 if(e.aim)contacts[hand]={...toRing(e.aim,targets?.width),zone:'miss',anchor:null}

}
// A new preview immediately replaces the last result for this hand.
// Shot numbers are assigned on settlement. A delayed review updates
// history but cannot replace a newer preview or revive an expired line.
function pendingSpeed(hand,number,t){
 latestSpeed[hand]={number,until:t+2300}
 text(hand+'Speed',(number==null?'':'#'+number+' ')+(hand==='left'?'L':'R')+' …')
 $('shotSpeed').hidden=false
}
function expireSpeeds(t){
 for(const hand of ['left','right']){
  const last=latestSpeed[hand]
  if(last?.until&&t>=last.until){
   last.number=null;last.until=0
   text(hand+'Speed','')
   if(!latestSpeed.left?.until&&!latestSpeed.right?.until)$('shotSpeed').hidden=true
  }
 }
}
function queueSpeed(e,t){
 const timed=Number.isFinite(e.timing?.triggerMs)
 // Contact quality never vetoes a valid duration. The independent review
 // checks the whole motion. Single-sample travel needs a clear wrist.
 const reason=e.earlyResolution?'interrupted':!timed?'unsampled':null
 const reviewable=!reason&&e.sampled&&e.visibility>=.55&&!e.limit
 const visibleSpeed=reviewable&&Number.isFinite(e.projection?.blendEstimate)?e.projection.blendEstimate:null
 speedPending.set(e.number,{hand:e.hand,style:e.style,zone:e.zone,visibleSpeed,
  reason,limit:e.limit,triggerMs:e.timing?.triggerMs,reviewable,immediate:!timed||!!e.earlyResolution})
 pendingSpeed(e.hand,e.number,t)
 if(timed&&!e.earlyResolution)paths.speedReview.add(e)
}
// A strike never waits for this readout. A late result is attached by
// shot number, so a new jab cannot inherit a previous jab's timing.
function recordSpeed(result){
 const r=speedPending.get(result.number)
 // A duplicate number from an earlier stream or round must not consume
 // the new attempt. Missing optional metadata is allowed in older logs.
 if(!r||r.hand&&r.hand!==result.hand)return
 if(Number.isFinite(r.triggerMs)&&Number.isFinite(result.triggerMs)&&r.triggerMs!==result.triggerMs)return
 speedPending.delete(result.number)
 const {number,hand,estimatedOutMs:raw}=result
 const reason=r.reason||result.reason||(!Number.isFinite(raw)?'unresolved':null)
 const ms=reason?null:raw
 // A body target alone does not tell us the shape of the punch.
 // Compare only settled paths with a clear arm motion classification.
 const motion=!reason&&result.reviewStyle?.comparable?result.reviewStyle.style:null
 const prior=motion?speedLog.filter(x=>x.number<number&&x.hand===hand&&x.motion===motion&&Number.isFinite(x.estimatedOutMs)).slice(-12):[]
 const typical=prior.length>=3?med(prior.map(x=>x.estimatedOutMs)):null
 const difference=typical&&ms?typical-ms:null
 const change=difference!=null&&Math.abs(difference)>=Math.max(45,result.sampleMs||0)?(difference>0?'quicker':'slower'):''
 const hasPath=r.reviewable&&Number.isFinite(result.visible?.pace)
 const detail={...result,estimatedOutMs:ms,reason,limit:r.limit,triggerMs:r.triggerMs??result.triggerMs,
  ...(reason&&Number.isFinite(raw)?{rawEstimatedOutMs:raw}:{}),
  motion,typicalMs:typical,change,at:game.time,zone:r.zone,outcome:r.outcome,
  visibleSpeed:hasPath?result.visible.pace:r.visibleSpeed,
  visibleMethod:hasPath?'endpoints':Number.isFinite(r.visibleSpeed)?'partial':null}
 speedLog.push(detail)
 event({type:'shotTiming',...detail})
 // Two jabs can overlap the review period. Attach each duration to
 // the row that earned it, including shots superseded in the headline.
 const recent=recentShots.find(x=>x.number===number)
 if(recent&&ms&&now()-recent.at<2300){
  const duration=document.createElement('small')
  duration.textContent=Math.round(ms/10)*10+' ms'
  recent.row.append(duration)
 }
 if(latestSpeed[hand]?.until&&now()>=latestSpeed[hand].until)expireSpeeds(now())
 if(latestSpeed[hand]&&latestSpeed[hand].number!==number)return
 const label='#'+number+' '+(hand==='left'?'L':'R')
 const value=ms?('~'+Math.round(ms/10)*10+' ms'+(change?' · '+change:'')):'unclear'
 text(hand+'Speed',label+' '+value)
 $('shotSpeed').hidden=false
}
function endSpeeds(interruption='round end'){
 for(const [number,r] of speedPending)recordSpeed({number,hand:r.hand,style:r.style,estimatedOutMs:null,reason:'interrupted',interruption})
 expireSpeeds(Infinity)
}
function fxGlow(c){$('glow').style.boxShadow='inset 0 0 14vw '+c;flashUntil=now()+160}
function transient(s,color,life=640){
 const p=$('pop');p.style.color=color;text('pop',s)
 p.getAnimations().forEach(a=>a.cancel())
 p.animate([{opacity:1,transform:'scale(1.2) translateY(5px)'},{opacity:1,transform:'scale(1)',offset:.22},{opacity:0,transform:'translateY(-28px)'}],{duration:life,fill:'forwards'})
}
// Keep contact and points separate. A light, scoring shot is different
// from a weak stroke that awarded no points and inflicted no damage.
function strokeCause(e){
 if(e.tired)return 'Tired'
 if(e.limit==='reach')return 'Reach'
 if(e.limit==='push')return 'Push'
 if(e.limit||e.visibility<.45)return 'Unclear'
 if(e.tapped)return 'Light'
 if(e.weak)return 'Rushed'
 if(e.drive?.score<.37)return 'Light'
 return null
}
function replyTiming(e,d){
 // Only describe the current unspent defense, and only when we have a
 // time-aligned frame. A remote miss, a weak shot, or a repeated pattern
 // can forfeit a bonus independently of timing.
 if(e.type!=='hit'||e.counter||e.weak||e.braced||d?.counterBasis!=='capture'||
  !(d.counterUntilMs>0)||d.timeMs-d.counterUntilMs>400)return null
 const r=e.contact?.defenseTime
 if(!r||r.until!==d.counterUntilMs)return null
 return r.elapsedMs<0?'Early':r.remainingMs<=0?'Late':null
}
function shotReceipt(e,d){
 const miss=e.type==='miss',block=e.type==='blocked'
 const zone=miss?'':block?(e.contact?.zone||'guard'):e.zone
 const cause=miss?null:strokeCause(e)
 const timing=replyTiming(e,d)
 const direction=miss?e.contact?.missDirection:null
 const flags=[e.counter&&'Counter',e.guardBreak&&'Break',e.braced&&'Braced',timing].filter(Boolean)
 const status=miss?'Miss':block?'Blocked':flags.length?flags.join(' '):e.weak?'Touch':'Hit'
 const points=e.delta??0
 let info=block||miss?status:[...flags,zone].join(' ')
 if(block&&d)info='Block '+zone
 // The compact strip has room for one qualifier. The round detail
 // retains contact strength even on a block, counter, or braced hit.
 if(cause&&!e.weak&&!block&&!flags.length)info+=' · '+cause
 const result=miss?direction||'':e.weak?cause||'0':points>0?'+'+points:'0'
 return {status,zone,cause,direction,timing,points,braceReason:e.braceReason??null,damage:e.damage??0,
  target:d?.target??null,weak:!!e.weak,weakReasons:d?.weakReasons??[],info,result}
}
function receiptText(r){
 const details=[r.status,r.zone,r.direction,r.cause,reasons[r.braceReason]?.[0]].filter(Boolean).join(' ')
 return details+' · '+r.points+' pts · '+(r.damage>0?r.damage+' damage':'no damage')
}
// An incoming hit may replace the central message in the same frame.
// Keep the four most recent hand, outcome and point labels independently.
function rememberShot(e,t,d){
 const outcome=shotReceipt(e,d)
 const pending=speedPending.get(e.number)
 if(pending)pending.outcome=outcome
 event({type:'shotReceipt',at:e.at,number:e.number,hand:e.hand,...outcome})
 const row=document.createElement('div')
 row.className=e.type==='miss'?'miss':e.type==='blocked'?'blocked':e.weak?'touch':'clean'
 const hand=document.createElement('b')
 hand.textContent='#'+e.number+' '+(e.hand==='left'?'L':'R')
 const info=document.createElement('span')
 info.textContent=outcome.info
 const result=document.createElement('strong')
 result.textContent=outcome.result
 row.append(hand,info,result)
 recentShots=recentShots.filter(r=>t-r.at<2300).slice(-3)
 recentShots.push({at:t,row,number:e.number})
 $('recentShots').replaceChildren(...recentShots.map(r=>r.row))
 return outcome
}
function handleEvents(){
 const decisions=new Map()
 for(const e of game.drain()){
  const t=now()
  event(e)
  if(e.type==='punch'){
   decisions.set(e.number,e.decision)
   if(input!=='keys')queueSpeed(e,t)
   const prior=pendingHands.get(e.hand)
   if(prior){
    const resolution=Number.isFinite(prior.localCapture)?t-prior.localCapture:Number.isFinite(prior.captureMs)&&prior.clockOffset!==null?t+prior.clockOffset-prior.captureMs:null
    if(resolution>0&&resolution<1000)resolutions.push(resolution)
    if(e.sampleDelay>=0)sampleDelays.push(e.sampleDelay)
    journal('resolution',{number:e.number,seq:prior.seq,pathId:prior.pathId,captureToDecisionMs:resolution,previewToDecisionMs:t-prior.at,poseWaitMs:e.sampleDelay,earlyResolution:prior.earlyResolution},t)
    pendingHands.delete(e.hand)
    age[e.hand+'Punch']=Math.max(age[e.hand+'Punch'],t-43)
   }else beginSwing(e,t)
   if(e.contact)contacts[e.hand]={...e.contact,blocked:e.blocked,power:e.weak?.08:clamp(e.damage/3.4,.22,1)}
   if(input!=='keys'){
    const pace=game.rates.length+' in 5s'
    const cause=strokeCause(e)
    const why=e.missed?'':e.braced?'Braced · '+reasons[e.braceReason][0]:e.weak?({Tired:'Low stamina',Reach:'Reach',Push:'Both arms',Unclear:'Tracking unclear',Rushed:'Too close together',Light:'Light'})[cause]:cause?'Light contact':''
    text('quick',e.hand+' · '+pace+'\n'+why)
   }
  }
  const receipt=['hit','blocked','miss'].includes(e.type)?rememberShot(e,t,decisions.get(e.number)):null
  if(e.type==='hit'){
   reaction={hitZone:e.zone,hitHand:e.hand,hitPower:e.weak?.08:clamp(e.damage/3.4,.12,1)}
   age.hit=Math.max(age[e.hand+'Punch'],t-38)
   if(!e.weak){audio.play(e.counter?'counter':'hit');fxGlow('#ffcd573c')}
   const note=e.weak?receipt.cause:receipt.status==='Hit'?'':receipt.status
   transient((note?note+' · ':'')+e.zone+'\n'+(e.weak?'No damage':'+'+e.delta),e.weak?'#d1dfef':'var(--gold)',620)
   if(game.combo&&game.combo%5===0)audio.play('streak')
  }
  if(e.type==='blocked'){
   age.covered=Math.max(age[e.hand+'Punch'],t-38);audio.play('block')
   transient('Blocked\n'+(e.weak?receipt.cause+' · 0':receipt.zone),'#ffe7bd',540)
  }
  if(e.type==='miss'){
   age.miss=t
   transient('Miss'+(receipt.direction?'\n'+receipt.direction:''),'#d1dfef',460)
  }
  if(e.type==='block'||e.type==='dodge'){
   historyRing.defended(e)
   age[e.type==='block'?'block':'evade']=t;audio.play(e.type);fxGlow('#62f7e634')
   transient((e.type==='block'?'You blocked':e.slip?'Slipped!':'Dodged')+'\n+'+e.delta,'var(--ice)')
  }
  if(e.type==='hurt'){age.hurt=t;audio.play('hurt');fxGlow('#ff341a88');transient('Hit!','#ff6842')}
  if(e.type==='lessonPass')audio.play('streak')
  if(e.type==='end')finish()
 }
 // Drain untimed attempts after the paired hit, miss or block supplied
 // the outcome. This keeps one timing record per camera punch.
 for(const [number,r] of speedPending)if(r.immediate)recordSpeed({number,hand:r.hand,style:r.style,estimatedOutMs:null})
}
function finish(){
 endSpeeds()
 const s=game.summary(),camera=input!=='keys',ended=s.reason==='retired'
 const key=bestKey(input),best=Number(storage.get(key,'0'))
 if(!tutorial&&!ended&&s.score>best)storage.set(key,s.score)
 setMode('over');audio.stop();if(!ended)audio.play(tutorial?(s.reason==='complete'?'win':'bell'):s.won?'win':'lose')
 text('outcome',inputName()+'  /  '+s.level+'  /  '+(s.reason==='knockout'?'Knockout':s.reason==='stopped'?'Stopped':ended?'Retired':'Decision'))
 text('verdict',ended?'Time out':s.won?'You win':'Rook wins')
 text('finalPoints',s.score.toLocaleString()+' pts'+(!ended&&s.score>best?'   /   Personal best':''))
 if(tutorial){
  text('outcome',inputName()+'  /  Live tutorial')
  text('verdict',s.reason==='complete'?'Ready to spar':'Practice ended')
  text('finalPoints',s.lesson.passed.length+' of '+s.lesson.total+' steps completed')
 }
 const clean=s.cleanHits-s.bracedHits
 const rows=[['Thrown',s.thrown],['Landed',s.landed],['Misses',s.missed],['Head',s.headHits],['Chest',s.torsoHits],['Body',s.bodyHits],['Clean',clean],['Light',s.lightHits],['Blocked by Rook',s.blocked],['Defended',s.defended+' / '+s.attacks],['Counters',s.counters],['Braced',s.bracedHits],['Best combo',s.comboBest]]
 if(camera)rows.push(['Peak in 5s',s.peakFive],['Clean / min',game.time>=15000?Math.round(60000*clean/game.time):'N/A'],['Tired',s.fatigueShots])
 $('stats').replaceChildren(...rows.map(([label,value])=>{const d=document.createElement('div'),b=document.createElement('b');b.textContent=value;d.append(b,label);return d}))
 const low=s.lesson?.guardNotes?.at(-1)
 const common=s.clean.filter(e=>e.braced).reduce((n,e)=>{n[e.braceReason]=(n[e.braceReason]||0)+1;return n},{})
 const main=Object.keys(common).sort((a,b)=>common[b]-common[a])[0]
 const tip=s.missed>Math.max(2,s.thrown*.34)?'Your shots missed Rook. Check the miss direction and aim for an opening.':
 s.fatigueShots>s.thrown*.19?'You ran low on stamina. Try shorter bursts with your guard up between them.':
 s.lightHits>s.landed*.35?'Light touches do no damage. Let each punch extend and bring the hand back to guard.':
 s.blocked>s.thrown*.4?'Rook read your rhythm. Vary which hand starts your combinations.':
 s.bracedHits>=3&&s.bracedHits>=.2*s.landed?'Rook braced on '+s.bracedHits+' hits. '+reasons[main][0]+'. '+reasons[main][1]:
 s.hitsTaken>s.defended?'Keep your free hand by your cheek. A slip or block sets up a stronger counter.':
 s.counters?'Your counters did extra damage. Keep mixing defense into your combinations.':'Catch Rook just after a block or slip for extra damage.'
 text('coach',tutorial?(low?'On shot #'+low.number+' your '+low.hand+' hand was low. Keep it by your cheek when the other hand punches.':s.reason==='complete'?'A brace reduces damage. Change levels or counter right after a block or slip. In free sparring, you choose every shot.':
  'Completed '+(s.lesson.passed.join(', ')||'no steps yet')+'. Repeat the tutorial or go straight to sparring.'):tip)
 $('export').hidden=!camera
 $('review').hidden=!hosted||!camera
 if(camera){
  const perf={medianSampleWaitMs:med(sampleDelays),medianCaptureToDecisionMs:med(resolutions),p95CaptureToDecisionMs:p95(resolutions),modelFrames:frameGaps.length,trackedFps:frameGaps.length?Math.round(frameGaps.length*1000/frameGaps.reduce((a,b)=>a+b,0)):0,medianCaptureToMacMs:med(latencies),p95CaptureToMacMs:p95(latencies),medianCallbackToMacMs:med(callbackTimes),medianCaptureToDrawMs:med(drawTimes),p95CaptureToDrawMs:p95(drawTimes),sampledDraws:drawTimes.length}
  perf.stages={}
  for(const pipe of new Set(performanceFrames.map(x=>x.pipeline))){
   const rows=performanceFrames.filter(x=>x.pipeline===pipe)
   const stats=perf.stages[pipe]={frames:rows.length}
   for(const k of Object.keys(rows[0])){
    const v=rows.map(r=>r[k]).filter(Number.isFinite)
    if(v.length)stats[k]={n:v.length,median:med(v),p95:p95(v)}
   }
  }
  endNote=(perf.trackedFps?perf.trackedFps+' tracked fps · ':'')+(perf.medianCaptureToDrawMs!=null?'~'+Math.round(perf.medianCaptureToDrawMs)+' ms capture to draw · ':perf.medianCallbackToMacMs!=null?'~'+Math.round(perf.medianCallbackToMacMs)+' ms callback to game · ':'')+(resolutions.length?'~'+Math.round(med(resolutions))+' ms capture to decision':sampleDelays.length?'~'+Math.round(med(sampleDelays))+' ms pose wait':'')
  const timed=speedLog.filter(x=>Number.isFinite(x.estimatedOutMs))
  const n=timed.length
  const byHand=hand=>{const a=timed.filter(x=>x.hand===hand).map(x=>x.estimatedOutMs);return a.length?'~'+Math.round(med(a)/10)*10+' ms':'n/a'}
  perf.shotTiming={timed:n,attempts:s.thrown,medianOutMs:med(timed.map(x=>x.estimatedOutMs))}
  $('roundSpeed').hidden=!s.thrown
  text('speedSummary','Extension · Left '+byHand('left')+' / Right '+byHand('right')+' · '+n+' of '+s.thrown+' timed')
  const list=$('speedList')
  const notes=speedLog.slice().sort((a,b)=>a.number-b.number).map(x=>{
   const d=document.createElement('div')
   d.textContent='#'+x.number+'  '+x.hand+' · '+(x.motion||'unclear style')+' · '+(x.outcome?receiptText(x.outcome):(x.zone||'miss'))+' · '+(x.estimatedOutMs?'~'+Math.round(x.estimatedOutMs/10)*10+' ms':'unclear ('+(x.reason||x.limit)+')')+(x.change?' · '+x.change:'')+(Number.isFinite(x.visibleSpeed)?' · '+x.visibleSpeed.toFixed(1)+' widths/s on screen'+(x.visibleMethod==='partial'?' (partial)':''):'')
   return d
  })
  list.replaceChildren(...notes)
  closeLog({...s,performance:perf})
  text('saved',log.status()+' · '+endNote)
  if(input==='mac')releaseMac()
 }else text('saved','Keyboard preview. No camera measurements saved.')
}
function keyMotion(key,t){
 const hand=key==='a'?'left':'right'
 if(releases.has(hand))return
 swings.push({type:'strike',hand,outMs:125,aim:{x:hand==='left'?-.13:.13,y:keyHeld.has('shift')?1.65:keyHeld.has('c')?.98:.06}});releases.set(hand,t+175)
}
function keyStep(t){
 for(const [hand,when] of releases)if(t>=when){
  swings.push({type:'recover',hand,outMs:125,returnMs:175});releases.delete(hand)
 }
 const up=keyHeld.has('w');pose={...fallback(),guard:[up,up],duck:keyHeld.has('s')}
 game.step(clamp(t-lastTick,0,100),pose,swings.splice(0).map(place));handleEvents();lastTick=t
}
const keyMap=e=>({ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s'})[e.key]||e.key.toLowerCase()
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('help').open||e.target.tagName==='SELECT'||(hosted&&document.querySelector('dialog[open]:not(#break)')))return
 const k=keyMap(e)
 if(e.repeat)return
 if(k==='f')$('full').click()
 if(k===' '&&['play','countdown','pause'].includes(mode)){e.preventDefault();mode==='pause'?resume():pause();return}
 if(mode!=='play'||input!=='keys'||!['a','d','w','s','shift','c'].includes(k))return
 e.preventDefault();keyHeld.add(k);if(k==='a'||k==='d')keyMotion(k,now())
})
addEventListener('keyup',e=>keyHeld.delete(keyMap(e)))
addEventListener('blur',()=>keyHeld.clear())
function command(t){
 if(mode==='countdown'){
  const n=clamp(Math.ceil((mark+3000-t)/1000),1,3)
  if(n!==num){num=n;audio.play('count')}
  text('word',n);text('eyebrow',tutorial?'Tutorial starts in':'Round starts in')
  text('hint',tutorial?'Follow the live cues · Pause to skip a step':input==='keys'?'A / D punch · Shift body · C chest · S duck · W guard':'Free sparring')
  line.style.width=(1-(t-mark)%1000/1000)*100+'%'
 }
 text('points',game.score.toLocaleString()+' PTS');text('count',game.landed+' LANDED');text('clock',fmtTime(game.remaining))
 text('streak',game.combo>=2?'×'+game.combo+' combo':'')
 if(input!=='keys'&&game.time-game.lastThrow>=5000)text('quick','')
 else if(input!=='keys'&&game.time-game.lastThrow>1100)text('quick',game.rates.filter(t=>game.time-t<5000).length+' in 5s')
 text('contacts',game.thrown+' THROWN\n'+game.blocked+' BLOCKED\n'+game.missed+' MISSED')
 $('him').style.width=game.hp/game.maxhp*100+'%';$('health').style.width=game.lives/game.maxLives*100+'%'
 $('energy').style.width=game.stamina+'%';$('energy').style.background=game.stamina<24?'var(--hot)':'var(--gold)'
 $('tire').style.width=game.opponentStamina+'%'
}
function showLesson(map){
 const v=game.view()
 text('lessonLabel','Live tutorial   /   '+v.stage+' of '+v.total+'   /   '+v.name+'   ·   '+fmtTime(game.remaining))
 text('lessonTitle',v.title);text('lessonHint',v.hint)
 $('lessonFill').style.width=v.progress*100+'%'
 const ring=$('lessonTarget')
 if($('lesson').dataset.tone!==v.tone){
  $('lesson').dataset.tone=v.tone;ring.dataset.tone=v.tone
 }
 const center=v.target&&map?.centers()[v.target]
 ring.hidden=!center
 if(center){
  ring.style.left=(.5+center.x/map.width)*100+'%'
  ring.style.top=center.y/9+'%'
 }
}
function showPose(){
 const keys=input==='keys'
 hands.forEach((el,i)=>el.classList.toggle('up',!!pose?.guard?.[i]))
 text('info',keys?'KEYBOARD':!feed?'Camera off':pose?.framing||liveFps+' fps'+(lagRing.length>=4?' · ~'+Math.round(med(lagRing))+' ms':''))
 if(keys)return
 const ctx=$('skeleton').getContext('2d'),p=latest?.p
 ctx.clearRect(0,0,240,180);if(!p?.[0]||!p[11]||!p[12]||!feed)return
 const scale=clamp(70/Math.max(.01,Math.abs(p[11][0]-p[12][0])),90,800)
 const X=i=>120+(p[0][0]-p[i][0])*scale,Y=i=>50+(p[i][1]-p[0][1])*scale/latest.aspect
 ctx.lineWidth=7;ctx.lineCap='round';ctx.strokeStyle='#fff1dec9'
 for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24]]){
  if(!p[a]||!p[b]||p[a][3]<.45||p[b][3]<.45)continue
  ctx.beginPath();ctx.moveTo(X(a),Y(a));ctx.lineTo(X(b),Y(b));ctx.stroke()
 }
 for(const i of [0,15,16]){
  if(!p[i])continue
  ctx.fillStyle=i===0?'#ffedd8':pose?.guard[i-15]?'#79ffec':'#ff6b3d'
  ctx.beginPath();ctx.arc(X(i),Y(i),i===0?15:12,0,Math.PI*2);ctx.fill()
 }
}
let posePaint=-1e5,storePaint=0,lastRendered=null,frameAt=0,frameOffset=null,lagRing=[],drawTimes=[],callbackTimes=[],paintSource=null
function draw(t){
 expireSpeeds(t)
 if(recentShots.length&&t-recentShots[0].at>=2300){
  recentShots=recentShots.filter(r=>t-r.at<2300)
  $('recentShots').replaceChildren(...recentShots.map(r=>r.row))
 }
 requestAnimationFrame(draw)
 if(document.hidden)return
 if(mode==='play'&&pendingHands.size&&t-lastFrame>190)settlePending('timeout')
 if(t-lastFrame>900&&feed){feed=false;pairing()}
 if(mode==='lobby'&&armed&&feed&&!$('help').open)prepare('pixel')
 if(input!=='keys'&&['play','countdown'].includes(mode)&&(!feed||t-lastGood>850))lost()
 if(['cal','lost'].includes(mode)&&!feed){
  text('instruction',input==='mac'?cameraName:'Camera paused')
  text('detail',input==='mac'?macMessage:'Reopen the Pixel page and tap Start camera. The clock is stopped.')
  $('newCode').hidden=input==='mac'
 }
 $('rematch').disabled=$('again').disabled=saving
 if(mode==='countdown'&&t-mark>=3000)startPlay(t)
 if(mode==='play'&&input==='keys')keyStep(t)
 if((mode==='play'||mode==='countdown'))command(t)
 if(!$('hud').hidden&&t-posePaint>60){showPose();posePaint=t}
 if(flashUntil&&t>=flashUntil){$('glow').style.boxShadow='';flashUntil=0}
 if(mode==='over'&&input!=='keys'&&t-storePaint>900){text('saved',log.status()+' · '+endNote);storePaint=t}
 const idle=['over','lobby','pause'].includes(mode)
 if(t-lastPaint<(idle?32:12)&&!(mode==='play'&&paintSource&&paintSource!==lastRendered))return
 const state={t,mode:mode==='play'?'play':mode==='over'?'over':mode==='lobby'?'lobby':mode==='pause'?'pause':'countdown',
 action:mode==='play'?game.action:'rest',progress:mode==='play'?game.progress:0,hand,guard:pose?.guard||[true,true],duck:!!pose?.duck,lean:pose?.lean||0,ko:game?.reason==='knockout',hp:game?game.hp/game.maxhp:1}
 if(game)Object.assign(state,{leftStyle:styles.left,rightStyle:styles.right,attackHand:game.attackHand,attackKind:game.attackKind,phase:game.phase,pressure:game.pressure,opponentGuard:game.opponentGuard,opponentStamina:game.opponentStamina})
 for(const k of Object.keys(age))state[k]=Math.max(0,t-age[k])
 targets=paintRing($('ring'),{...state,contacts,...reaction});lastPaint=t
 if(tutorial&&mode==='play')showLesson(targets)
 const drawAt=now()
 if(mode==='play'&&input!=='keys')historyRing.paint(targets,drawAt,state.opponentGuard,game)
 if(log.active&&paintSource&&paintSource!==lastRendered&&latest===paintSource){
  const m=paintSource
  const fromCapture=Number.isFinite(m.macCaptureMs)?drawAt-m.macCaptureMs:Number.isFinite(m.captureMs)&&frameOffset!==null?drawAt+frameOffset-m.captureMs:null
  const fromCallback=Number.isFinite(m.macCallbackMs)?drawAt-m.macCallbackMs:frameOffset!==null?drawAt+frameOffset-m.t:null
  if(mode==='play'&&fromCapture!==null&&fromCapture>0&&fromCapture<1000){
   lagRing.push(fromCapture);if(lagRing.length>50)lagRing.shift()
   drawTimes.push(fromCapture)
  }
  journal('draw',{seq:m.seq,pathId:m.pathId,queueToDrawMs:drawAt-frameAt,captureToDrawMs:fromCapture,callbackToDrawMs:fromCallback,raf:t},drawAt)
  lastRendered=m
 }
}
setMode('lobby')
chooseLesson(globalThis.location?.hash==='#tutorial')
requestAnimationFrame(draw)
