import {counterLead,projectedWindow} from './counter-time.js?v=60'
import {snapshot} from './map-log.js?v=60'
import {mapVersion} from './equipment.js?v=60'
import {RingHistory} from './ring-history.js?v=60'
import {PictureClock} from './picture-clock.js?v=60'
import {levels} from './spar.js?v=60'
import {Bout,rivals} from './rivals.js?v=60'
import {fighters,opponent,drawOpponents} from './fighters.js?v=60'
import {GloveTracker,coverage} from './gloves.js?v=60'
import {Book,lineTag} from './career/book.js?v=60'
import {Director} from './career/director.js?v=60'
import {Score,selection} from './career/sound.js?v=60'
import {card,roundSpec,nextName} from './career/calendar.js?v=60'
import {begin,settle,closeNight,scorecard,ending} from './career/career.js?v=60'
import {showCard} from './career/judging.js?v=60'
import {Lamp} from './star-lamp.js?v=60'
import {strip} from './star-strip.js?v=60'
import {ruleset,recentWork,savedWork,keepWork,toKeep} from './career/stars.js?v=60'
import {WorkoutRound,resultFor} from './career/round.js?v=60'
import {LiveLesson,reasons} from './tutorial.js?v=60'
import {version} from './current.js?v=60'
import {WholeBody} from './whole-body.js?v=60'
import {Feet} from './feet.js?v=60'
import {LegMotion} from './kick-motion.js?v=60'
import {KickSwitch,kickKeys} from './kick-switch.js?v=60'
import {Shots,toRing} from './strikes.js?v=60'
import {paintRing} from './arena.js?v=60'
import {windedColour} from './winded.js?v=60'
import {RoundTape} from './career/tape.js?v=60'
import {StreamTime} from './stream-time.js?v=60'
import {Backlog} from './backlog.js?v=60'
import {PixelReceiver} from './pixel-receiver.js?v=60'
import {preload} from './preload.js?v=60'
import {Presence} from './presence.js?v=60'
import {MacCamera} from './mac.js?v=60'
import {CornerAudio} from './corner-audio.js?v=60'
import {EarlyThud} from './early-thud.js?v=60'
import {OnTheWay} from './on-the-way.js?v=60'
import {Crowd} from './crowd.js?v=60'
import {SessionRecorder} from './browser-record.js?v=60'
import {FightLog as BrowserFightLog,downloadLast as downloadBrowserLast,setupRecordings} from './browser-fights.js?v=60'
import {saveNote} from './storage-note.js?v=60'
import {desktopLink} from './pair-desktop.js?v=60'
import {referenceView} from './reference-view.js?v=60'
import {roundSource,unmeasured} from './camera-view.js?v=60'
import {returnWait,missingLimit,awaySince} from './player-note.js?v=60'
import {stopCard,SILENT} from './stop-card.js?v=60'
import {noPicture} from './no-picture.js?v=60'
import {picture} from './pair-art.js?v=60'
import {sizeOf} from './body-scale.js?v=60'
import {Ready} from './ready.js?v=60'
import {fistsUp} from './step-in.js?v=60'
import {FirstTouch} from './first-touch.js?v=60'
import {Impacts,punchReadings} from './impact.js?v=60'
import {Nudge} from './jolt.js?v=60'
import {countState} from './career/count.js?v=60'
import {fairContact,reach} from './fair-contact.js?v=60'

let sessionRecordings
const hosted=true
const $=id=>document.getElementById(id)
const text=(id,s)=>{const e=$(id);if(e.textContent!==String(s))e.textContent=String(s)}
const cameraName=hosted?'Device camera':'Mac camera'
if(hosted){
 document.body.dataset.hosted='true'
 $('recordings').hidden=false
 text('privacy','Silent video and tracking save in this browser, including rests and pauses. Manage them in Recordings.')
 text('cameraHelp','The ms reading estimates time from camera capture to drawing when available. Projector delay is extra. Silent camera video and tracking are stored in this browser. Use Recordings to review or download them. Clearing site data removes them.')
 sessionRecordings=setupRecordings()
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
const paths=new Shots(),historyRing=new RingHistory(),pictureClock=new PictureClock()
let targets=null,contacts={},reaction={},sampleDelays=[],resolutions=[],pendingHands=new Map()
const audio=new CornerAudio(),detector=new WholeBody(),log=new BrowserFightLog(),identity=crypto.randomUUID()
let phoneOff=false,mode='lobby',input='pixel',game,socket,linked=false,feed=false,stream,latest,pose
let speedLog=[],latestSpeed={},speedPending=new Map(),recentShots=[]
let cameraTruth=null,remote=null,previousPath=null,performanceFrames=[],pixelTimeline=null
let voice=storage.get('voice','fx'),mark=0,lastTick=0,lastPaint=0,lastFrame=-1e6,lastGood=-1e6,oldMedia=0
let endNote='',flashUntil=0,hand='left',num=0
let records=[],clocks=[],offset=null,latencies=[],frameGaps=[],lastRate=0,liveFps=0
let keyHeld=new Set(),swings=[],counted=0
const age={hit:-1e6,hurt:-1e6,block:-1e6,punch:-1e6,miss:-1e6,evade:-1e6,covered:-1e6,leftPunch:-1e6,rightPunch:-1e6}
const line=document.querySelector('#line>div'),hands=[...$('hands').children]
const fallback=()=>({valid:true,ready:true,guard:[false,false],duck:false,lean:0,events:[]})
let videoShift=0
const grace=()=>latest?.graceMs||0
const mitts=new GloveTracker(),score=new Score(audio,storage)
const tape=new RoundTape(),crowd=new Crowd(audio),impacts=new Impacts(),thuds=new EarlyThud(audio),way=new OnTheWay(),feet=new Feet(),kickLegs=new LegMotion()
const calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'),nudge=new Nudge(()=>!!calm?.matches)
let highlights=[],filming=false
let tutorial=false,story=false,finalLog=null,lamp=null
const book=new Book({score,storage,onSelect:()=>{if(mode==='lobby')chooseMode('#story')}})
const director=new Director(book,{
 audible:()=>{audio.unlock();if(voice==='mute')setVoice('fx')},
 chosen:(question,side)=>event({type:'choice',question,side,at:game?.time||0}),
 ready:fromCorner,
 after:presentRecap
})
const drawNext=drawOpponents()
let freePick=storage.get('opponent','rook')
if(freePick!=='shuffle'&&!Object.hasOwn(fighters,freePick))freePick='rook'
const names=['shuffle','rook','flint','vex','atlas','vale',...Object.keys(fighters).filter(k=>!Object.hasOwn(rivals,k))]
$('opponent').replaceChildren(...names.map(key=>{
 const opt=document.createElement('option')
 opt.value=key
 opt.textContent=key==='shuffle'?'Surprise me':opponent(key).name
 return opt
}))
$('opponent').value=freePick
function previewOpponent(){
 const f=opponent(freePick)
 text('opponentTip',freePick==='shuffle'?'Different draw every round. Read the hands.':rivals[f.style].style+'   /   '+f.tip)
}
$('opponent').onchange=()=>{
 freePick=$('opponent').value
 storage.set('opponent',freePick)
 previewOpponent();bestText()
}
previewOpponent()
function chooseLesson(on,campaign=false){
 tutorial=on;story=campaign
 document.body.dataset.story=String(story)
 $('careerIntro').hidden=!story
 $('storyMode').setAttribute('aria-pressed',String(story))
 if(story)book.render()
 else if(!on)bestText()
 const blocked=story&&(!book.canPlay||book.closing)
 $('cameraArea').hidden=blocked
 $('keys').hidden=blocked||tutorial
 $('best').hidden=story
 $('saveAlert').hidden=!story||!$('saveAlert').textContent
 text('end',story?'Save and leave':on?'End tutorial':'End round')
 text('restNote',story?'Completed rounds and decisions are saved. Leaving restarts only an unfinished round.':'')
 document.body.dataset.tutorial=String(on)
 $('tutorial').setAttribute('aria-pressed',String(on))
 $('freeMode').setAttribute('aria-pressed',String(!on&&!story))
 $('practiceIntro').hidden=!on;$('freeIntro').hidden=on||story
 $('skip').hidden=!on;$('again').hidden=!on
 text('rematch',on?'Free sparring →':'Rematch →')
 pairing()
}
function modeLink(hash){
 if(globalThis.location?.hash!==hash)try{globalThis.history?.replaceState(null,'',hash)}catch{}
}
function chooseMode(hash){
 if(mode!=='lobby')return
 error()
 chooseLesson(hash==='#tutorial',!['#tutorial','#spar','#free'].includes(hash))
 modeLink(hash)
}
$('tutorial').onclick=()=>chooseMode('#tutorial')
$('freeMode').onclick=()=>chooseMode('#free')
$('storyMode').onclick=()=>chooseMode('#story')
addEventListener('hashchange',()=>chooseMode(globalThis.location.hash))
$('toLobby').onclick=goHome
$('recapLibrary').onclick=()=>sessionRecordings(book.s.id,book.s.episode)
function playEnding(){
 if(!book.done)return
 audio.unlock();input='keys';setMode('scene');director.ending()
}
$('watchEnding').onclick=playEnding
$('ending').onclick=()=>book.done?playEnding():activate('keys')
function setMode(s){
 $('lesson').hidden=!(tutorial&&s==='play')
 $('cinema').hidden=s!=='scene'
 $('roundBar').hidden=!(story&&s==='play')
 $('recap').hidden=s!=='recap'
 if(s==='recap')$('recap').scrollTop=0
 $('lessonTarget').hidden=true
 $('opening').hidden=true
 if(s!==mode){
  shownAt=now();stopHeard=false
  if(['over','recap'].includes(s))ready.uncover()
  if(mode==='play'&&s!=='over'&&s!=='scene')crowd.stop()
  if(s==='pause'||s==='lobby')crowd.stop()
  historyRing.reset()
  if(mode==='play'&&filming)tape.gap()
 }
 if(mode!==s&&log.active&&s!=='lobby')journal('transition',{from:mode,to:s})
 $('command').hidden=s!=='countdown';$('pop').hidden=s!=='play'
 mode=s;document.body.dataset.mode=s
 for(const k of ['lobby','summary','cal','hud','pause']){
  $(k).hidden=!({lobby:['lobby'],summary:['over'],cal:['cal','lost'],hud:['play','countdown','cal','lost','pause'],pause:['play','countdown','scene']})[k].includes(s)
 }
 if(s==='lobby'){$('lobby').scrollTop=0;bestText();if(story)chooseLesson(false,true)}
 if(s==='over')$('summary').scrollTop=0
}
function bestKey(kind){return [version,kind,$('difficulty').value,$('duration').value,...(freePick==='rook'?[]:[freePick]),...(kicks.on?['kicks']:[])].join('.')}
function bestText(){
 const scores=['mac','pixel'].map(k=>[k,+storage.get(bestKey(k),'0')]).filter(a=>a[1])
 text('best',scores.map(([k,n])=>(hosted&&k==='mac'?'camera':k)+' best   '+n.toLocaleString()+' pts').join('  /  '))
}
for(const [id,values] of [['difficulty',Object.keys(levels)],['duration',['60','90','180']]]){
 const el=$(id),v=storage.get(id,el.value)
 if(values.includes(v))el.value=v
 el.onchange=()=>{storage.set(id,el.value);bestText()}
}
const kicks=new KickSwitch({storage,button:$('kicks'),changed:on=>{detector.watchLegs(on);bestText()}})
detector.watchLegs(kicks.on)
function setVoice(v){
 voice=v;audio.setMode(v);storage.set('voice',v)
 if(v==='mute'){score.silence();score.fade();crowd.stop()}
 else {
  if(score.cue)score.set(score.cue)
  if(mode==='play'&&judging())crowd.start(game.place||'hall')
 }
 text('sound',v==='fx'?'Effects':'Muted')
}
setVoice(voice)
$('sound').onclick=()=>{
 audio.unlock();setVoice(voice==='fx'?'mute':'fx');audio.play('click')
 if(director.active){
  director.voiceButton()
  if(voice!=='mute'&&score.read)director.narrate()
 }
}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}
document.addEventListener('fullscreenchange',()=>text('full',document.fullscreenElement?'Exit full screen':'Full screen'))
$('how').onclick=()=>{$('help').showModal();$('help').scrollTop=0}
$('dismiss').onclick=()=>$('help').close()
$('last').onclick=async()=>{if(!await downloadBrowserLast())text('last','No saved fights yet')}
$('export').onclick=async()=>{if(!await log.download())text('saved','Export unavailable')}
const p95=arr=>arr.length?arr.toSorted((a,b)=>a-b)[Math.ceil(.95*arr.length)-1]:null
let lastCameraNotice=0
let macActive=false,macMessage='',lastPixel=null,pixelAt=-Infinity,auth=false,recProblem='',roundId,saving=false,attempt=0
const mac=new MacCamera(), styles={left:'straight',right:'straight'},releases=new Map()
const inputName=()=>input==='keys'?'Keyboard':input==='pixel'?'Pixel':hosted?'Camera':'Mac'
log.onFailure=(id,e)=>{
 recProblem=saveNote('Tracking',e)
 recording()
}
function recording(){
 const rec=$('rec'),stat=macActive?mac.recording:pixelRec?.status||(log.active&&input==='pixel'?'Tracking only':'')
 const bad=recProblem||log.active&&latest?.recordError||stat==='Error'
 rec.hidden=!(bad||macActive||pixelRec||saving||log.active&&input==='pixel')
 rec.classList.toggle('bad',!!bad)
 text('rec',bad?(recProblem||'Video save failed'):saving?'Saving video':stat==='REC'||mac.recording==='REC'?'● REC':stat||'Starting')
 rec.title=recProblem||latest?.recordError||(hosted?'Silent video in this browser':'Silent video saved on this Mac')
}
function pairing(){
 socket?.show(feed&&!macActive)
 const keys=input==='keys'&&mode!=='lobby'
 const device=macActive?cameraName:latest?.pipeline==='webrtc-mac'?(hosted?'Pixel':'Pixel → Mac'):latest?.lens==='user'?'Front camera':latest?.lens==='environment'?'Rear camera':'Pixel'
 text('connection',keys?'Keyboard':feed?device+'  /  '+liveFps+' fps':macActive?cameraName:linked?'Pixel paired':'Browser play')
 $('connection').classList.toggle('on',keys||feed)
 $('stopMac').hidden=!macActive
 recording()
 if(mode!=='lobby')return
 if(hosted){
  text('start',feed?(tutorial?'Train with Pixel':story?'Play with Pixel':'Fight with Pixel'):'Use Pixel')
  text('mac',story?'Device camera':cameraName)
  $('start').disabled=!auth||saving
  $('mac').disabled=saving
  $('keys').disabled=saving
  $('ending').disabled=saving&&!book.done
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
 lastPixel=m;pixelAt=at;phoneOff=false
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
  onStatus:state=>{if(state==='Error')recProblem=saveNote('Video',rec.cause);recording()}})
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
function connect(){
 try{
  socket=desktopLink($('setup'),$('calPhone'))
  socket.onopen=()=>socket.send(JSON.stringify({type:'auth'}))
  socket.onmessage=e=>{
   const at=now(),m=JSON.parse(e.data)
   if(m.type==='info'){receivePixel(m);return}
   if(m.type==='ready'){auth=true;pairing();if(log.active)event({type:'reconnected',at:game.time})}
   if(m.type==='journalError'){recProblem='Tracking save failed';recording()}
   if(m.type==='status'){
    const was=linked;linked=!!m.connected
    if(!linked){lastPixel=null;resetRemote();offset=null;clocks=[];pixelAt=-Infinity;if(!macActive){feed=false;latest=null;lost()}}
    if(!was&&linked){void preload();ping();setTimeout(ping,150);setTimeout(ping,400)}
    pairing()
   }
   if(m.type==='off'){phoneOff=true;lastPixel=null;resetRemote();pixelAt=-Infinity;if(!macActive){feed=false;latest=null;lastFrame=-1e6;pairing();lost()}}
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
  pairing()
  error('This browser cannot pair a phone. You can use this device’s camera or play with keys.')
 }
}
setInterval(ping,1000);connect()
function makeGame(){
 if(story){
  const spec=roundSpec(book.s)
  if(!spec)return null
  const round=new WorkoutRound({...spec,kicks:kicks.forRound})
  if(spec.kind==='fight'){
   const points=scorecard(book.s)
   round.heading=lineTag(book.s,spec)
   round.scoreLine=showCard(book.s)?points.us+' : '+points.them:'Card hidden'
  }
  return round
 }
 if(tutorial)return new LiveLesson({kicks:kicks.on})
 const rival=freePick==='shuffle'?drawNext():freePick
 return new Bout({rival,seconds:+$('duration').value,level:$('difficulty').value,kicks:kicks.forRound})
}
function hangLamp(){
 const history=key=>input==='keys'?[]:story?recentWork(book.s.reports,key):savedWork(storage.get('stars',''),key)
 lamp=tutorial?null:new Lamp({kind:story?game.kind:'free',seconds:game.seconds,kicks:!!game.kicks,history})
}
function cameraSettings(kind){
 return {roundId,detector:version,ruleset,mapVersion:game.practice?mapVersion(game.kind):1,timing:'alignment-wide',format:tutorial?'tutorial':story?'career':'spar',rival:game.fighter?.id,level:game.level,seed:game.seed,seconds:game.seconds,...(game.kicks?{kicks:true}:{}),
   ...(story?{session:book.s.episode+1,round:book.s.round+1,kind:game.kind,place:game.place,focus:game.spar?.focus||null,plan:game.plan,careerId:book.s.id,rematch:game.opponentMemory,pattern:game.pattern}:{}),source:roundSource(kind,latest,cameraTruth)}
}
function prepare(kind,keepCamera=false,calibrated=false){
 tape.reset()
 filming=story&&book.replay
 if(!keepCamera)highlights=[]
 if(story){
  if(!book.canPlay)return
  if(!keepCamera)book.save(false)
  if(book.closing){input='keys';game=null;openScene();return}
 }
 finalLog=null
 historyRing.reset()
 if(!keepCamera)mitts.reset()
 paths.reset();contacts={};reaction={};sampleDelays=[];resolutions=[];pendingHands.clear();feet.clear();kickLegs.clear()
 speedLog=[];latestSpeed={};speedPending.clear();recentShots=[]
 $('recentShots').replaceChildren()
 for(const side of ['left','right'])text(side+'Speed','')
 $('shotSpeed').hidden=true
 $('roundSpeed').hidden=true
 input=kind;game=makeGame()
 updateName()
 for(const [id,s] of [['points','0 PTS'],['count','0 LANDED'],['clock',fmtTime(game.end)],['contacts',''],['streak',''],['quick',''],['pop','']])text(id,s)
 for(const id of ['him','health','energy','tire'])$(id).style.width='100%'
 hangLamp()
 $('framing').hidden=true;records=[];frameGaps=[];performanceFrames=[];latencies=[];lagRing=[];drawTimes=[];callbackTimes=[];lastRendered=null;paintSource=null;flashUntil=0;hand='left';if(!keepCamera)recProblem=''
 for(const k in age)age[k]=-1e6
 oldMedia=0;swings=[];keyHeld.clear();releases.clear()
 $('skeleton').hidden=$('resetGuard').hidden=$('pausedCam').hidden=kind==='keys'
 if(kind!=='keys'){
  if(!keepCamera){if(!calibrated)detector.reset();pose=null;lastGood=-1e6}
  else detector.clear()
  if(!keepCamera)setMode('cal')
  text('phase','Camera setup');text('instruction','Step into view');text('detail','Face the camera with fists near your cheeks. Keep your head and wrists visible.')
  $('fill').style.width=0
  roundId=crypto.randomUUID()
  const settings=cameraSettings(kind)
  log.start(settings)
  if(keepCamera&&kind==='mac')mac.nextClip(roundId)
  syncPixelVideo();journal('settings',{settings})
  if(keepCamera)enterInterval()
 }else{pose=fallback();enterInterval()}
 pairing()
}
const presence=new Presence(),backlog=new Backlog()
const ready=new Ready({detector,node:$('ready'),page:document.body})
const first=new FirstTouch({audio,sign:$('silent'),muted:()=>voice==='mute',full:()=>setTimeout(()=>{if(!document.fullscreenElement)$('full').click()})})
function waiting(at=now()){
 return fistsUp({mode,since:at-shownAt,hidden:document.hidden,saving,dialog:!!document.querySelector('dialog[open]:not(#break)'),
  keys:input==='keys',mac:macActive,closed:story&&(!book.canPlay||book.closing)})
}
function stepIn(how,at){
 if(!how)return
 audio.play('click')
 if(mode==='pause'){journal('stepIn',{how,covered},at);return resume()}
 if(mode==='recap')return goHome()
 if(mode==='over')return void repeat(false)
 error()
 prepare('pixel',false,how==='guard')
 journal('stepIn',{how},at)
}
function judging(){return !tutorial&&(!story||game?.judged)}
function updateName(){
 $('readTip').hidden=true
 document.body.dataset.judged=String(judging())
 text('enemyName',game.practice?game.station.label:game.fighter?.name||'Rook')
 document.body.dataset.exercise=game.practice?'station':game.kind||'spar'
}
function enterInterval(wait){
 if(story&&book.s.phase==='scene')openScene()
 else countdown(wait)
}
function openScene(){
 setMode('scene')
 director.open(input==='keys',highlights);highlights=[]
}
function fromCorner(){
 if(ending(book.s)){
  if(finalLog&&log.active)closeLog(finalLog)
  finalLog=null
  if(macActive)releaseMac()
  closeNight(book.s)
  book.save(false)
  if(book.done){playEnding();return}
  presentRecap()
  return
 }
 begin(book.s);book.save(false)
 game=makeGame();hangLamp()
 if(input!=='keys'&&log.active){
  const settings=cameraSettings(input)
  log.updateSettings(settings)
  journal('settings',{settings})
 }
 updateName()
 // Keep the saved calibration but don't carry gesturing or a guard reset
 // from the rest interval into the opening attack.
 detector.clear();paths.reset();pendingHands.clear()
 oldMedia=0
 if(input!=='keys'&&(!feed||!pose?.ready||now()-lastGood>650)){
  setMode('play');lost()
 }else countdown()
}
function presentRecap(){
 director.stop();audio.stop();book.recap()
 setMode('recap')
 $('recapLibrary').hidden=input==='keys'&&!finalLog&&!log.meta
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
async function activate(kind){
 if(mode!=='lobby'&&mode!=='over'||tutorial&&kind==='keys'||story&&!book.canPlay)return
 error();audio.unlock()
 if(saving)return
 if(kind==='pixel'&&!feed){
  void preload()
  socket?.pair();return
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
 modeLink(on?'#tutorial':'#free')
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
 if(log.active){
  const s=finalLog||{...game.summary(),interrupted:true}
  if(!finalLog)measure(s)
  closeLog(s)
 }
 director.stop();finalLog=null;mitts.reset();filming=false;tape.reset();highlights=[]
 if(story)book.render()
 releaseMac();audio.stop();keyHeld.clear();game=null;pose=null;ready.lower();setMode('lobby');pairing()
}
$('stopMac').onclick=()=>{if($('break').open)$('break').close();settlePending('stop');if(story){goHome();return}if(game?.time>0){game.finish('retired');handleEvents()}else goHome()}
$('exitCal').onclick=goHome
function countdown(wait=3000){
 if(judging()&&game.place!=='gym')void crowd.prepare()
 if(story)score.set(selection(book.s,'play'))
 setMode('countdown');mark=now()-3000+wait;num=0;keyHeld.clear();swings=[];releases.clear();lastTick=now()
 if(input!=='keys')event({type:'countdown',at:game.time,calibration:detector.base})
}
function startPlay(t,recovered=false){
 setMode('play');lastTick=t
 if(judging())void crowd.start(game.place||'hall')
 if(!recovered)audio.play('bell')
 if(recovered&&story)score.set(selection(book.s,'play'))
 game.resume();pictureClock.reset()
 event({type:recovered?'trackingResume':'play',at:game.time})
 game.step(0,pose);handleEvents()
}
let recoverAfter=0,manualCount=false,covered=false,shownAt=0,stopHeard=false
function reconnect(at){
 if(mode!=='lost'||document.hidden||backlog.late)return
 const wait=returnWait(at-recoverAfter,manualCount||!game.time)
 if(wait)enterInterval(wait)
 else startPlay(at,true)
}
function lost(manual=false,silentMs=0,reason=''){
 if(input==='keys'||!['play','countdown'].includes(mode))return
 settlePending('lost')
 endSpeeds('lost')
 if(!game||game.done||mode==='scene')return
 recoverAfter=awaySince({now:now(),lastFrame,lastGood},silentMs)
 manualCount=manual||mode==='countdown'
 paths.reset();pendingHands.clear();setMode('lost');audio.stop();score.stop();ping()
 text('phase','Time stopped');showStop(now())
 $('fill').style.width='0';event({type:'trackingPause',reason,at:game.time})
}
$('stopPhone').innerHTML=picture('shut')
function showStop(t){
 const card=stopCard({mac:input==='mac'?mac.trouble||{name:cameraName,message:macMessage}:noPicture({at:t,lastFrame,heard:clocks.at(-1)?.at,off:phoneOff}),linked,quiet:Math.max(t-lastFrame,backlog.late?SILENT+1:0),off:phoneOff,m:latest,pose,away:presence.why})
 text('instruction',card.title);text('detail',card.detail)
 $('calPhone').hidden=card.mark!=='pair'
 $('cal').classList.toggle('away',card.mark==='pair')
 const mark=$('stopMark').dataset
 if(mark.mark!==card.mark)mark.mark=card.mark
 if(mark.place!==card.place)mark.place=card.place
}
function pause(byPage=false){
 if(mode==='scene'){
  if(director.transcribing)return
  director.pause();audio.stop();setMode('pause');pausedBy(byPage)
  $('resetGuard').hidden=true
  $('break').showModal()
  return
 }
 if(!['play','countdown'].includes(mode))return
 settlePending('pause')
 endSpeeds('pause')
 if(!game||game.done||mode==='scene')return
 score.stop()
 $('resetGuard').hidden=input==='keys'
 paths.reset();pendingHands.clear();setMode('pause');pausedBy(byPage);keyHeld.clear();audio.stop();$('break').showModal()
 event({type:'pause',at:game.time})
}
function pausedBy(page){
 covered=page
 if(page)ready.uncover()
 else ready.lower()
}
function resume(reset=false){
 $('break').close();audio.unlock()
 if(director.active){setMode('scene');director.resume();return}
 if(input!=='keys'){
  if(reset)detector.reset();else detector.clear()
  if(reset||!feed||!pose?.ready||now()-lastGood>650){setMode('play');lost(true);return}
 }
 countdown()
}
$('pause').onclick=()=>pause();$('resume').onclick=()=>resume();$('resetGuard').onclick=()=>resume(true)
$('break').oncancel=e=>{e.preventDefault();resume()}
$('skip').onclick=()=>{
 if(!tutorial||mode!=='pause')return
 game.skip();$('break').close();handleEvents()
 if(!game.done)resume()
}
$('end').onclick=()=>{$('break').close();if(story){goHome();return}game.finish('retired');handleEvents()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)})
// Navigation can interrupt an in-flight strike, a recovery, or a device
// permission request. Close the Pixel journal as well as its silent video.
window.addEventListener('pagehide',()=>{if(macActive||input==='pixel'&&log.active)goHome()})
// Refinement is optional. A swing already shown in play must still resolve
// once, using the last valid pose, before tracking, the stream or time stops.
function settlePending(reason){
 if(mode!=='play'||input==='keys'||!pendingHands.size&&!feet.due.length||game.done)return
 const due=paths.flush(reason)
 if(!due.length&&!feet.due.length)return
 for(const e of due){
  const prior=pendingHands.get(e.hand)
  if(prior)prior.earlyResolution=reason
 }
 game.step(0,pose,[...due.map(e=>way.land(place(e))),...feet.strikes(historyRing,targets)]);handleEvents()
}
function frame(m,at){
 const t=Number.isFinite(m.mediaMs)?m.mediaMs:m.t
 const switched=m.streamId!==stream,changed=switched||(m.pathId??null)!==previousPath
 if(!changed&&input!=='keys'&&log.active&&oldMedia&&t<=oldMedia)return
 if(changed){settlePending('stream');endSpeeds('stream')}
 if(changed){mitts.reset();previousPath=m.pathId??null;stream=m.streamId;paths.reset();pendingHands.clear();if(switched)detector.reset();else detector.clear();oldMedia=0;records=[];if(switched)lost()}
 const prevFrame=lastFrame
 feed=true;latest=m;lastFrame=at
 if(changed||m.camera)cameraTruth=m.camera??null
 records.push({at,t});while(records.length>1&&at-records[0].at>2000)records.shift()
 if(at-lastRate>400||prevFrame<0||changed){
  lastRate=at;liveFps=Math.round(1000*(records.length-1)/Math.max(1,t-records[0].t));pairing()
 }
 if(['lobby','pause','over','recap'].includes(mode))stepIn(ready.watch({...m,t},at,waiting()),at)
 if(input==='keys'||!log.active)return
 if((changed||m.camera)&&unmeasured(log.meta.settings.source))log.updateSettings({...log.meta.settings,source:roundSource(input,m,cameraTruth)})
 // Everything that judges a punch sees the old picture. The log and the
 // framing advice keep the true one.
 const view=referenceView(m)
 // Glove motion follows the video's own clock. Arrival times come in bursts.
 mitts.update(view,t);videoShift=t-at
 const clockOffset=input==='mac'?0:offset
 const f={...view,audit:true,callbackMs:m.t,t,at,clockOffset,gameMs:game.time,mode,step:game.serial}
 const seen=view===m?f:{...f,p:m.p,aspect:m.aspect,edges:undefined}
 const gap=oldMedia?t-oldMedia:0;oldMedia=t
 const localCapture=Number.isFinite(m.macCaptureMs)?m.macCaptureMs:Number.isFinite(m.captureMs)&&clockOffset!==null?m.captureMs-clockOffset:null
 const lag=localCapture===null?null:at-localCapture
 detector.asked=mode==='play'&&!!game.kicks?.calls.asking
 const away=presence.update(view,at,['play','countdown'].includes(mode),pose?.footUp!=null)
 f.turned=presence.turning
 // What he learned before he turned round in a rest may be a step out of date.
 if(presence.back&&mode!=='lost')detector.reset()
 const nextPose=detector.update(away?{...f,p:null,world:null}:f)
 if(game.kicks&&nextPose.legs)feet.hear(nextPose.legs,{mediaMs:t,capture:localCapture,at,playing:mode==='play'&&!game.done})
 if(nextPose.ready)nextPose.coverage=coverage(mitts.read(t),nextPose.guard)
 if(director.active){
  pose=nextPose
  if(pose.ready)lastGood=at
  const stats={lagMs:lag,detectorMs:now()-at,gapMs:gap,fps:liveFps,clockOffset,phase:mode}
  log.frame({...seen,stats,live:false,skipped:mode},pose)
  journal('frame',{packet:m,pose,stats,live:false,skipped:mode},at)
  if(mode==='scene')director.observe(m,at)
  return
 }
 if(away)lost(false,0,presence.why)
 const interrupted=gap>425||at-prevFrame>=500+grace()
 backlog.see(lag,at,mode==='play'&&!interrupted)
 const bell=game.remaining<=clamp(gap,0,180)
 // At the bell the last sample may complete timing and recovery of an
 // existing strike. Never credit a new punch or use a post-bell pose.
 const atBell=bell&&mode==='play'&&nextPose.ready&&!interrupted&&gap>0&&gap-game.remaining<=.001
 if(!nextPose.ready||interrupted||bell){
  const reason=!nextPose.ready?'unready':interrupted?'gap':'bell'
  settlePending(reason)
  if(!atBell)endSpeeds(reason)
  if(!game||game.done||mode==='scene')return
 }
 pose=nextPose
 const live=mode==='play'&&pose.ready&&!interrupted&&!bell
 if(interrupted||!pose.ready)historyRing.reset()
 const sample=live?historyRing.sample(t,localCapture,at,targets):null
 const review=paths.speedReview
 const movement=paths.update(f,live?pose:{...pose,events:[]})
 if(paths.speedReview!==review)endSpeeds('gap')
 if(live||atBell)for(const r of paths.speedReview.drain(paths.trail))recordSpeed(r)
 if(atBell){
  for(const e of pose.events)if(e.type==='recover'||e.type==='reject')game.motion(e)
  endSpeeds('bell')
 }
 if(changed)journal('settings',{settings:{...log.meta.settings,streamId:stream,...roundSource(input,m,cameraTruth)}})
 frameAt=at;frameOffset=clockOffset;paintSource=m
 if(pose.recentered)event({type:'recenter',calibration:detector.base,at:game.time})
 const stats={lagMs:lag,detectorMs:now()-at,callbackLagMs:Number.isFinite(m.macCallbackMs)?at-m.macCallbackMs:clockOffset===null?null:at+clockOffset-m.t,gapMs:gap,fps:liveFps,clockOffset,health:game.lives,stamina:game.stamina,opponentHealth:game.hp,phase:game.phase,action:game.action,opponentGuard:game.opponentGuard,attackHand:game.attackHand,progress:game.progress,score:game.score,thrown:game.thrown}
 const target=sample?.map?{geometry:snapshot(sample.map),drawAt:sample.drawAt,basis:sample.basis,guard:sample.guard,capture:sample.capture,counter:sample.counter}:null
 const skipped=live?null:mode!=='play'?mode:!pose.ready?'not ready':interrupted?'gap':'bell'
 log.frame({...seen,stats,movement,live,skipped,target},pose)
 journal('frame',{packet:m,pose,stats,movement,live,skipped,target},at)
 if(pose.ready||pose.footUp!=null)lastGood=at
 const topEdge=tutorial&&pose.ready&&[15,16,19,20].some(i=>m.p?.[i]?.[3]>.65&&m.p[i][1]<.045)
 const tooClose=pose.ready&&m.p?.[23]?.[1]>1.15&&m.p?.[24]?.[1]>1.15
 if(pose.framing||tooClose||topEdge){
  lastCameraNotice=at
  text('framing',pose.framing||'Step back')
  $('framing').hidden=false
 }else if(at-lastCameraNotice>650)$('framing').hidden=true
 if(mode==='cal'||mode==='lost'){
  showStop(at)
  $('fill').style.width=(pose.progress||0)*100+'%'
  if(pose.ready&&!document.hidden){
   if(mode==='lost')reconnect(at)
   else enterInterval()
  }
  return
 }
 if(mode!=='play')return
 if(gap>700||gap<0||at-prevFrame>850||at-lastGood>missingLimit(m)){
  lost(false,Math.max(gap,at-prevFrame))
  if(pose.ready&&!document.hidden)reconnect(at)
  return
 }
 if(lag>0&&lag<1000)latencies.push(lag)
 if(stats.callbackLagMs>=0&&stats.callbackLagMs!==null&&stats.callbackLagMs<1000)callbackTimes.push(stats.callbackLagMs)
 if(gap>0)frameGaps.push(gap)
 performanceFrames.push({pipeline:m.pipeline||'legacy',inference:m.ms,worker:m.workerMs,queue:m.queueMs,
  captureToReceive:m.captureToReceiveMs,receiveToCallback:m.receiveToCallbackMs,decode:m.decodeMs,
  camera:input==='pixel'?m.rate:null,light:m.light,cameraPreview:m.sourceFps,receiver:m.receiverFps,detector:stats.detectorMs,
  encoded:m.senderStats?.fps,cameraEncode:m.senderStats?.encodeMs,decoded:m.rtcStats?.fps,
  networkRtt:m.rtcStats?.rttMs,buffer:m.rtcStats?.bufferMs,earlyLead:m.earlyLeadMs,videoPath:m.videoPath})
 if(!pose.ready)return
 // Use the geometry drawn at the selected camera sample when available.
 // The next swing is already visible while its extra sample is arriving.
 if(tutorial)game.observe(f,pose)
 const resolved=movement.settled.map(e=>way.land(place(e)))
 game.step(clamp(gap,0,180),pose,[...resolved,...feet.strikes(historyRing,targets)]);pictureClock.step(t,at);handleEvents()
 if(mode==='play')for(const e of movement.preview){
  beginSwing(e,at)
  pendingSpeed(e.hand,null,at)
  pendingHands.set(e.hand,{at,seq:m.seq,pathId:m.pathId,captureMs:m.captureMs,localCapture,clockOffset,mediaMs:t,targets})
 }
 if(mode==='play'&&game.practice)for(const e of paths.open(t)){
  const shot=place(e)
  way.see(shot);thuds.expect(shot,{capture:localCapture,now:now()})
 }
}
function place(e){
 if(e.type!=='strike'||!e.aim)return e
 const prior=pendingHands.get(e.hand)
 const fallback=e.earlyResolution&&prior&&e.measuredAt===prior.mediaMs?prior.targets:targets
 const {map,basis,drawAt,capture,guard,counter,grant}=historyRing.resolve(e.measuredAt,fallback)
 if(!map)return e
 const pt=toRing(e.aim,map.width)
 const contact=fairContact(map,pt,{hand:e.hand,guard:guard??game.opponentGuard,reach})
 const timed=counter!==undefined
 const lead=timed&&counter&&!e.earlyResolution?counterLead(e.timing?.turned?paths.turnTrail:paths.trail,+(e.hand==='right'),e):0
 const missDirection=contact.zone==='miss'?map.missDirection?.(pt.x,pt.y):null
 // A camera exposure before the opening can arrive after its first draw.
 // Match by unique expiry so a prior or already spent defense cannot leak.
 const visible=historyRing.grant
 const g=visible&&capture<visible.drawAt?visible:grant
 const defenseTime=timed&&g?{until:g.until,elapsedMs:capture-g.drawAt,remainingMs:g.end-capture-lead}:null
 return {...e,contact:{...contact,missDirection,defenseTime,geometry:snapshot(map),displayedAt:map.t,mapBasis:basis,drawAt,guard,counterBasis:timed?'capture':'decision',counterWindow:projectedWindow(counter,lead),rawCounterWindow:counter,counterLeadMs:lead,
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
// A punch the drill counts is a hit, however light it was.
const isSoft=e=>e.weak&&!e.drill
function shotReceipt(e,d){
 const soft=isSoft(e)
 const miss=e.type==='miss',block=e.type==='blocked'
 const zone=miss?'':block?(e.contact?.zone||'guard'):e.zone
 const cause=miss?null:d?.weakReasons?.includes('shortSeries')?'Short flurry':strokeCause(e)
 const timing=replyTiming(e,d)
 const direction=miss?e.contact?.missDirection:null
 const flags=[e.counter&&!e.braced&&!e.weak&&'Counter',e.guardBreak&&'Break',e.braced&&'Braced',timing].filter(Boolean)
 const status=miss?'Miss':block?'Blocked':flags.length?flags.join(' '):soft?'Touch':'Hit'
 const points=e.delta??0
 let info=block||miss?status:[...flags,zone].join(' ')
 if(block&&d)info='Block '+zone
 // The compact strip has room for one qualifier. The round detail
 // retains contact strength even on a block, counter, or braced hit.
 if(cause&&!e.weak&&!block&&!flags.length&&!game.practice)info+=' · '+cause
 const marks=d?.judged??null
 const part=e.tired&&!marks&&e.type==='hit'&&!e.braced
 const result=miss?direction||'':soft?cause||'0':judging()&&marks!=null?(part?'✓':'+'+marks):points>0?'+'+points:e.weak?'✓':'0'
 return {status,zone,cause,direction,timing,points,marks,braceReason:e.braceReason??null,damage:e.damage??0,
  target:d?.target??null,weak:!!e.weak,weakReasons:d?.weakReasons??[],info,result}
}
function receiptText(r){
 const details=[r.status,r.zone,r.direction,r.cause,reasons[r.braceReason]?.[0]].filter(Boolean).join(' ')
 return details+(r.marks==null?'':' · '+r.marks+' marks')+' · '+r.points+' pts · '+(r.damage>0?r.damage+' damage':'no damage')
}
// Every limb lands through here with a level and a power from impact.js.
function land(e,force,t){
 reaction={hitZone:e.zone,hitHand:e.hand,hitPower:force.power,hitLevel:force.level}
 const foot=e.limb==='foot'
 if(force.level==='touch'){if(!force.early)audio.play(foot?'kick':'tap',foot?.1:1);return}
 if(force.level==='solid'){
  if(!force.early)audio.play(foot?e.counter?'kickCounter':'kick':e.counter?'counter':'hit',force.power)
  fxGlow('#ffcd573c')
  return
 }
 audio.play(foot?'kickHuge':force.early?'deep':'huge');audio.play(game.kind==='bag'?'rattle':'grunt')
 fxGlow('#ffe29a7a')
 nudge.hit($('ring'),e.hand==='left'?1:-1,t)
}
function kicked(e,t,decision){
 if(e.type==='punch'){
  const force=feet.land(e,t)
  audio.play('kickSwing');event({type:'impact',at:e.at,limb:'foot',kick:e.kick,hand:e.hand,...force})
 }
 if(e.type!=='hit')return
 const receipt=rememberShot(e,t,decision),marks=receipt.marks
 age.hit=t
 land(e,feet.force,t);reaction.hitLimb='foot'
 const value=judging()?marks?'+'+marks+(marks===1?' mark':' marks'):e.tired&&!e.braced?'✓':'0 marks':'+'+e.delta+' pts'
 transient('Kick'+(receipt.status==='Hit'?'':' · '+receipt.status)+'\n'+value,'var(--gold)',620)
 if(game.combo&&game.combo%5===0)audio.play('streak')
}
// An incoming hit may replace the central message in the same frame.
// Keep the four most recent hand, outcome and point labels independently.
function rememberShot(e,t,d){
 const outcome=shotReceipt(e,d)
 const pending=speedPending.get(e.number)
 if(pending)pending.outcome=outcome
 event({type:'shotReceipt',at:e.at,number:e.number,hand:e.hand,...(e.limb?{limb:e.limb,kick:e.kick}:{}),...outcome})
 const row=document.createElement('div')
 row.className=e.type==='miss'?'miss':e.type==='blocked'?'blocked':isSoft(e)?'touch':'clean'
 const hand=document.createElement('b')
 hand.textContent=(e.limb?'Kick':'#'+e.number)+' '+(e.hand==='left'?'L':'R')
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
 const decisions=new Map(),source=game,forces=new Map()
 for(const e of source.drain()){
  const t=now()
  event(e)
  lamp?.see(e,t)
  if(filming)tape.record(e,t)
  if(e.type==='kickCall')audio.play('kickCall')
  if(crowd.size)crowd.react(e,(e.limb?feet.force:forces.get(e.number))?.level==='huge')
  if(e.limb){
   if(e.type==='punch')decisions.set('kick',e.decision)
   kicked(e,t,decisions.get('kick'))
   continue
  }
  if(e.type==='punch'){
   decisions.set(e.number,e.decision)
   if(input!=='keys')queueSpeed(e,t)
   const prior=pendingHands.get(e.hand),thudAt=thuds.settle(e,t)
   if(prior){
    const resolution=Number.isFinite(prior.localCapture)?t-prior.localCapture:Number.isFinite(prior.captureMs)&&prior.clockOffset!==null?t+prior.clockOffset-prior.captureMs:null
    if(resolution>0&&resolution<1000)resolutions.push(resolution)
    if(e.sampleDelay>=0)sampleDelays.push(e.sampleDelay)
    journal('resolution',{number:e.number,seq:prior.seq,pathId:prior.pathId,captureToDecisionMs:resolution,previewToDecisionMs:t-prior.at,poseWaitMs:e.sampleDelay,earlyResolution:prior.earlyResolution,captureToThudMs:thudAt===null?null:thudAt-prior.localCapture},t)
    pendingHands.delete(e.hand)
    age[e.hand+'Punch']=Math.max(age[e.hand+'Punch'],t-43)
   }else beginSwing(e,t)
   const soft=isSoft(e)
   const force={...impacts.land('hand',e,input==='keys'?null:punchReadings(e,paths.trail)),...(thudAt!==null&&{early:true})}
   forces.set(e.number,force)
   event({type:'impact',at:e.at,number:e.number,hand:e.hand,...force})
   if(e.contact)contacts[e.hand]={...e.contact,blocked:e.blocked,...force}
   if(input!=='keys'){
    const pace=game.rates.length+' in 5s'
    const cause=strokeCause(e)
    const why=e.missed?'':e.braced?'Braced · '+reasons[e.braceReason][0]:game.practice&&!soft||e.drill?'':soft?({Reach:'Reach',Push:'Both arms',Unclear:'Tracking unclear',Rushed:'Too close together',Light:'Light'})[cause]:cause?'Light contact':''
    text('quick',e.hand+' · '+pace+'\n'+why)
   }
  }
  const receipt=['hit','blocked','miss'].includes(e.type)?rememberShot(e,t,decisions.get(e.number)):null
  if(e.type==='hit'){
   const soft=isSoft(e)
   age.hit=Math.max(age[e.hand+'Punch'],t-38)
   land(e,forces.get(e.number),t)
   const note=soft?receipt.cause:receipt.status==='Hit'?'':receipt.status
   const value=judging()?receipt.marks?'+'+receipt.marks+(receipt.marks===1?' mark':' marks'):e.tired&&!e.braced?'✓':'0 marks':e.weak?'✓':'+'+e.delta+' pts'
   transient((note?note+' · ':'')+e.zone+'\n'+(soft?'No damage':value),soft?'#d1dfef':'var(--gold)',620)
   if(game.combo&&game.combo%5===0)audio.play('streak')
  }
  if(e.type==='blocked'){
   age.covered=Math.max(age[e.hand+'Punch'],t-38);audio.play('block')
   transient('Blocked\n'+(isSoft(e)?receipt.cause+' · 0':receipt.zone),'#ffe7bd',540)
  }
  if(e.type==='miss'){
   age.miss=t
   transient('Miss'+(receipt.direction?'\n'+receipt.direction:''),'#d1dfef',460)
  }
  if(e.type==='block'||e.type==='dodge'){
   historyRing.defended(e)
   age[e.type==='block'?'block':'evade']=t;audio.play(e.type);fxGlow('#62f7e634')
   transient((e.type==='block'?'You blocked':e.slip?'Slipped!':'Dodged')+'\n'+(judging()?'Counter open':'+'+e.delta+' pts'),'var(--ice)')
  }
  if(e.type==='windup'&&e.readMove&&!game.sawRhythm&&t-(game.lastAlert??-Infinity)>7000){
   game.sawRhythm=true;game.lastAlert=t
   text('readTip','He’s timing your head movement.')
   $('readTip').hidden=false
  }
  if(e.type==='read'&&t-(game.lastAlert??-Infinity)>7000){
   game.lastAlert=t
   text('readTip','He’s reading the pattern. Change your timing.')
   $('readTip').hidden=false
  }
  if(e.type==='winded')audio.play('gasp')
  if(e.type==='hurt'){
   age.hurt=t;audio.play('hurt');fxGlow('#ff341a88')
   const name=e.kind==='uppercut'?'Uppercut':e.kind==='body'?'Body shot':'Hit!'
   transient(name+(judging()?'\n+'+e.decision.judged+' against':''),'#ff6842')
   if(e.kind==='uppercut'&&!game.sawUpper){
    game.sawUpper=true;game.lastAlert=t
    text('readTip',input==='keys'?'Purple uppercut · slip with Q or E':'Purple uppercut · slip sideways or close the guard')
    $('readTip').hidden=false
   }
  }
  if(e.type==='knockdown'){
   transient(e.out?'Knockout!':e.for?'Knockdown!':'Down!',e.for?'var(--gold)':'var(--hot)',1300)
   audio.play('fall')
   if(e.for&&!crowd.size)audio.play('cheer')
  }
  if(e.type==='training'&&!e.credited){
   if(e.kind==='pair')transient('Now\n'+(e.hand==='left'?'Right':'Left'),'var(--ice)',620)
   else if(e.kind==='ladder')transient('Other pad','var(--ice)',680)
  }
  if(e.type==='lessonPass')audio.play('streak')
  if(e.type==='end'){finish();return}
 }
 // Drain untimed attempts after the paired hit, miss or block supplied
 // the outcome. This keeps one timing record per camera punch.
 for(const [number,r] of speedPending)if(r.immediate)recordSpeed({number,hand:r.hand,style:r.style,estimatedOutMs:null})
}
function measure(s){
  const perf={medianSampleWaitMs:med(sampleDelays),medianCaptureToDecisionMs:med(resolutions),p95CaptureToDecisionMs:p95(resolutions),modelFrames:frameGaps.length,trackedFps:frameGaps.length?Math.round(frameGaps.length*1000/frameGaps.reduce((a,b)=>a+b,0)):0,medianCaptureToMacMs:med(latencies),p95CaptureToMacMs:p95(latencies),medianCallbackToMacMs:med(callbackTimes),medianCaptureToDrawMs:med(drawTimes),p95CaptureToDrawMs:p95(drawTimes),sampledDraws:drawTimes.length}
  for(const {videoPath} of performanceFrames)if(videoPath)(perf.videoPaths??={early:0,normal:0})[videoPath]++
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
  perf.camera=cameraTruth
  perf.sound=audio.latency
  s.performance=perf
}
function finish(){
 endSpeeds()
 const s=game.summary(),camera=input!=='keys',ended=s.reason==='retired'
 crowd.stop(!ended&&judging()&&(!story||book.s.round+1===card(book.s).total))
 const key=bestKey(input),best=Number(storage.get(key,'0'))
 if(!tutorial&&!story&&!ended&&s.score>best)storage.set(key,s.score)
 audio.stop()
 if(story){
  if(ended){goHome();return}
  audio.play('bell')
 }else{
 setMode('over');if(s.reason==='knockout')audio.play('fall');if(!ended)audio.play(tutorial?(s.reason==='complete'?'win':'bell'):s.won?'win':'lose')
 const opponentName=game.fighter?.name||'Rook'
 text('outcome',inputName()+'  /  '+s.level+'  /  '+(s.reason==='knockout'?'Knockout':s.reason==='stopped'?'Stopped':ended?'Retired':'Decision'))
 text('verdict',ended?'Time out':s.won?'You win':opponentName+' wins')
 text('finalPoints',(s.card?'Marks '+s.card.you+' to '+s.card.them+(s.reason==='bell'?(s.card.worked<s.card.needed?(s.kicks?'  ·  Hits ':'  ·  Punches ')+s.card.worked+' of '+s.card.needed:s.card.you===s.card.them?'  ·  Damage tiebreak':''):'')+'   /   ':'')+s.score.toLocaleString()+' pts'+(!ended&&s.score>best?'   /   Personal best':''))
 if(tutorial){
  text('outcome',inputName()+'  /  Live tutorial')
  text('verdict',s.reason==='complete'?'Ready to spar':'Practice ended')
  text('finalPoints',s.lesson.passed.length+' of '+s.lesson.total+' steps completed')
 }
 const clean=s.cleanHits-s.bracedHits
 const rows=[...(s.kicks?.thrown?[['Kicks',s.kicks.thrown]]:[]),['Thrown',s.thrown],['Landed',s.landed],['Misses',s.missed],['Head',s.headHits],['Chest',s.torsoHits],['Body',s.bodyHits],['Clean',clean],['Light',s.lightHits],['Blocked by '+opponentName,s.blocked],['Defended',s.defended+' / '+s.attacks],['Clean counters',s.cleanCounters],['Braced',s.bracedHits],['Best combo',s.comboBest]]
 if(camera)rows.push(['Peak in 5s',s.peakFive],['Clean / min',game.time>=15000?Math.round(60000*clean/game.time):'N/A'],['Tired',s.fatigueShots])
 $('stats').replaceChildren(...rows.map(([label,value])=>{const d=document.createElement('div'),b=document.createElement('b');b.textContent=value;d.append(b,label);return d}))
 const low=s.lesson?.guardNotes?.at(-1)
 const common=s.clean.filter(e=>e.braced).reduce((n,e)=>{n[e.braceReason]=(n[e.braceReason]||0)+1;return n},{})
 const main=Object.keys(common).sort((a,b)=>common[b]-common[a])[0]
 const tip=s.mistakes?.Uppercut>=2?'Violet gloves rise into an uppercut. Slip sideways or bring both hands together in front of your cheeks.':s.reason==='bell'&&s.card&&s.card.worked<s.card.needed?'Land '+s.card.needed+(s.kicks?' hits':' punches')+' to win on marks. You landed '+s.card.worked+'. Keep throwing.':
 s.missed>Math.max(2,s.thrown*.34)?'Your shots missed '+opponentName+'. Check the miss direction and aim for an opening.':
 s.fatigueShots>s.thrown*.19?'You emptied the tank and kept punching. A breath with both hands up brings the big shots back.':
 s.lightHits>s.landed*.35?'Light touches do no damage. Let each punch extend and bring the hand back to guard.':
 s.blocked>s.thrown*.4?opponentName+' read your rhythm. Vary which hand starts your combinations.':
 s.bracedHits>=3&&s.bracedHits>=.2*s.landed?opponentName+' braced on '+s.bracedHits+' hits. '+reasons[main][0]+'. '+reasons[main][1]:
 s.hitsTaken>s.defended?'Keep your free hand by your cheek. A slip or block sets up a stronger counter.':
 s.cleanCounters?'Your counters did extra damage. Keep mixing defense into your combinations.':'Catch '+opponentName+' just after a block or slip for extra damage.'
 text('coach',tutorial?(low?'On shot #'+low.number+' your '+low.hand+' hand was low. Keep it by your cheek when the other hand punches.':s.reason==='complete'?'A brace reduces damage. Change levels or counter right after a block or slip. In free sparring, you choose every shot.':
  'Completed '+(s.lesson.passed.join(', ')||'no steps yet')+'. Repeat the tutorial or go straight to sparring.'):tip)
 $('export').hidden=!camera
 $('review').hidden=!hosted||!camera
 }
 if(!story){
  const stars=camera&&lamp&&!ended?lamp.result(s):null
  $('roundStars').replaceChildren(...[strip({stars},{drop:true})].filter(Boolean))
  if(stars&&s.reason==='bell')storage.set('stars',keepWork(storage.get('stars',''),stars.key,toKeep(stars)))
 }
 if(camera){
  measure(s)
  if(!story){
  const list=$('speedList')
  const notes=speedLog.slice().sort((a,b)=>a.number-b.number).map(x=>{
   const d=document.createElement('div')
   d.textContent='#'+x.number+'  '+x.hand+' · '+(x.motion||'unclear style')+' · '+(x.outcome?receiptText(x.outcome):(x.zone||'miss'))+' · '+(x.estimatedOutMs?'~'+Math.round(x.estimatedOutMs/10)*10+' ms':'unclear ('+(x.reason||x.limit)+')')+(x.change?' · '+x.change:'')+(Number.isFinite(x.visibleSpeed)?' · '+x.visibleSpeed.toFixed(1)+' widths/s on screen'+(x.visibleMethod==='partial'?' (partial)':''):'')
   return d
  })
  list.replaceChildren(...notes)
  closeLog(s)
  text('saved',log.status()+' · '+endNote)
  if(input==='mac')releaseMac()
  }
 }else text('saved','Keyboard preview. No camera measurements saved.')
 if(story){
  settle(book.s,{...resultFor(s,game.time,input,speedLog),...(camera?{stars:lamp.result(s)}:{})})
  book.save(false)
  if(ending(book.s)){
   // Keep the last camera window until a closing choice has been made.
   finalLog=s
   openScene()
  }else{
   if(log.active)closeLog(s)
   if(filming)highlights=tape.review(speedLog,game.judged?'fight':game.kind)
   prepare(input,true)
  }
 }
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
 const up=keyHeld.has('w')
 pose={...fallback(),...(game.kicks?{legs:{ready:true,room:true}}:{}),guard:[up,up],duck:keyHeld.has('s'),lean:+keyHeld.has('e')-keyHeld.has('q'),
  coverage:{tight:up&&keyHeld.has('x'),low:[false,false]}}
 game.step(clamp(t-lastTick,0,100),pose,swings.splice(0).map(place));handleEvents();lastTick=t
}
const keyMap=e=>({ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s'})[e.key]||e.key.toLowerCase()
addEventListener('keydown',e=>{
 ready.touch()
 if(first.key(e)&&mode!=='lobby'){e.preventDefault();e.stopImmediatePropagation()}
},true)
addEventListener('click',e=>{if(e.isTrusted){ready.touch();first.click(e.target)}},true)
addEventListener('pointermove',e=>{if(Math.hypot(e.movementX,e.movementY)>2)ready.pointer()})
document.addEventListener('fullscreenchange',()=>first.changed())
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('help').open||e.target.tagName==='SELECT'||(hosted&&document.querySelector('dialog[open]:not(#break)')))return
 const k=keyMap(e)
 if((k==='enter'||k===' ')&&e.target.closest?.('button,summary,a,input')){
  if(e.repeat)e.preventDefault()
  return
 }
 if(e.repeat){if(k===' ')e.preventDefault();return}
 if(k==='f')$('full').click()
 if(mode==='scene'&&director.key(e.key.toLowerCase())){e.preventDefault();return}
 if(k===' '&&['play','countdown','pause','scene'].includes(mode)){e.preventDefault();mode==='pause'?resume():pause();return}
 if(mode!=='play'||input!=='keys'||!['a','d','w','s','shift','c','q','e','x',...(game.kicks?Object.keys(kickKeys):[])].includes(k))return
 e.preventDefault();keyHeld.add(k);if(kickKeys[k])swings.push(feet.strike(kickKeys[k],targets));if(k==='a'||k==='d')keyMotion(k,now())
})
addEventListener('keyup',e=>keyHeld.delete(keyMap(e)))
addEventListener('blur',()=>keyHeld.clear())
function command(t){
 if(mode==='countdown'){
  const n=clamp(Math.ceil((mark+3000-t)/1000),1,3)
  if(n!==num){num=n;audio.play('count')}
  text('word',n);text('eyebrow',tutorial?'Tutorial starts in':story?(game.kind==='fight'?game.fighter.name:game.station.label)+'    /    '+(book.s.round+1)+' of '+card(book.s).total:'Round starts in')
  text('hint',tutorial?'Follow the live cues · Pause to skip a step':input==='keys'?'A / D punch · '+(game.kicks?'Z / V kick · ':'')+'Shift body · C chest · S duck · W guard':story?game.station.goal:game.fighter.tip)
  line.style.width=(1-(t-mark)%1000/1000)*100+'%'
 }
 for(const [name,step=''] of lamp?.cues(game,t)??[])audio.play(name+step)
 const judged=judging()
 if(!$('readTip').hidden&&t-game.lastAlert>2500)$('readTip').hidden=true
 const minimum=judged&&game.card.worked<game.card.needed
 text('points',judged?(minimum?game.card.worked+'/'+game.card.needed+(game.kicks?' HITS  ·  ':' PUNCHES  ·  '):'')+game.card.you+' MARKS':game.score.toLocaleString()+' PTS')
 text('count',judged?game.card.them+' MARKS':game.landed+' LANDED')
 text('clock',fmtTime(game.remaining))
 if(story&&mode==='play'){
  const s=book.s,fight=game.kind==='fight'
  text('roundIndex','R'+(s.round+1)+' / '+card(s).total)
  text('roundAim',fight?game.heading:game.station.label)
  const net=game.dropsFor-game.dropsAgainst
  text('roundValue',fight?game.scoreLine+(net?'  /  KD '+(net>0?'+':'')+net:''):game.judged?'Win the round':'')
 }
 text('streak',game.combo>=2?'×'+game.combo+' combo':'')
 if(input!=='keys'&&game.time-game.lastThrow>=5000)text('quick','')
 else if(input!=='keys'&&game.time-game.lastThrow>1100)text('quick',game.rates.filter(t=>game.time-t<5000).length+' in 5s')
 text('contacts',(judged?game.score.toLocaleString()+' PTS · '+game.landed+' LANDED\n':'')+game.thrown+' THROWN'+(game.kicks?.thrown?' · '+game.kicks.thrown+' KICKED':'')+'\n'+game.blocked+' BLOCKED\n'+game.missed+' MISSED')
 if(!game.practice)$('him').style.width=(game.shownHealth??game.hp/game.maxhp)*100+'%';$('health').style.width=(game.shownLives??game.lives/game.maxLives)*100+'%'
 $('energy').parentElement.hidden=!!game.tireless;$('tire').parentElement.hidden=!!game.practice
 $('energy').style.width=game.stamina+'%';$('energy').style.background=game.stamina<24?'var(--hot)':'var(--gold)'
 $('tire').style.width=game.opponentStamina+'%';$('tire').style.background=game.winded?windedColour:''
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
function showHands(gloves,blocks){
 const keys=input==='keys'
 const tight=blocks?.ready&&blocks.tight&&(keys||gloves.every(Boolean))
 hands.forEach((el,i)=>{
  const hand=gloves?.[i],visible=keys||!!hand
  const ribs=visible&&blocks?.ready&&blocks.ribs[i]
  const up=visible&&(blocks?blocks.ready&&blocks.covered[i]:!!pose?.guard?.[i])
  el.classList.toggle('up',up)
  el.classList.toggle('tucked',!!ribs)
  const desc=!visible?' ?':tight?' Tight':ribs?' Ribs':keys?'':hand.y<-.17?' High':hand.y<.37?' Face':hand.y<1.07?' Chest':' Low'
  const label=(i?'R':'L')+desc
  if(el.textContent!==label)el.textContent=label
 })
}
function showPose(gloves,blocks){
 const keys=input==='keys'
 text('info',keys?'KEYBOARD':!feed?'Camera off':pose?.framing||liveFps+' fps'+(lagRing.length>=4?' · ~'+Math.round(med(lagRing))+' ms':'')+(latest?.videoPath==='normal'?' · slow video':''))
 if(keys)return
 const ctx=$('skeleton').getContext('2d'),{p,aspect}=latest?referenceView(latest):{}
 ctx.clearRect(0,0,240,180);if(!p?.[0]||!p[11]||!p[12]||!feed)return
 const scale=clamp(70/Math.max(.01,Math.abs(p[11][0]-p[12][0])),90,800/sizeOf({p,aspect}))
 const X=i=>120+(p[0][0]-p[i][0])*scale,Y=i=>50+(p[i][1]-p[0][1])*scale/aspect
 ctx.lineWidth=7;ctx.lineCap='round';ctx.strokeStyle='#fff1dec9'
 for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24]]){
  if(!p[a]||!p[b]||p[a][3]<.45||p[b][3]<.45)continue
  ctx.beginPath();ctx.moveTo(X(a),Y(a));ctx.lineTo(X(b),Y(b));ctx.stroke()
 }
 const w=(mitts.width||0)*scale
 for(const [i,path] of mitts.trails.entries()){
  ctx.lineWidth=4;ctx.strokeStyle=i===0?'#86efe9cc':'#ffcc68d1'
  ctx.beginPath()
  for(const a of path)if(now()+videoShift-a.at<162)ctx.lineTo(120+a.x*w,50+a.y*w)
  ctx.stroke()
 }
 for(const i of [0,15,16]){
  if(!p[i]||i>0&&!gloves[i-15])continue
  const rib=blocks?.ready&&blocks.ribs[i-15]
  const high=blocks?blocks.ready&&blocks.covered[i-15]:pose?.guard?.[i-15]
  ctx.fillStyle=i===0?'#ffedd8':rib?'#71ceff':high?'#79ffec':'#ff6b3d'
  const g=gloves[i-15]
  const dx=g?120+g.x*w:X(i),dy=g?50+g.y*w:Y(i)
  const x=clamp(dx,16,224),y=clamp(dy,16,164)
  if(dx!==x||dy!==y){
   ctx.save()
   ctx.translate(x,y)
   ctx.rotate(Math.atan2(dy-y,dx-x))
   ctx.beginPath();ctx.moveTo(8,-7);ctx.lineTo(16,0);ctx.lineTo(8,7);ctx.closePath();ctx.fill()
   ctx.restore()
  }
  ctx.beginPath();ctx.arc(x,y,i===0?15:12,0,Math.PI*2);ctx.fill()
  if(g){
   ctx.fillStyle='#06101c';ctx.textAlign='center';ctx.font='bold 16px sans-serif'
   ctx.fillText(i===15?'L':'R',x,y+6)
  }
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
 score.duck(mode==='play'&&!!game?.count)
 if(document.hidden)return
 if(mode==='play'&&pendingHands.size&&t-lastFrame>190+grace())settlePending('timeout')
 if(t-lastFrame>900&&feed){feed=false;pairing()}
 ready.draw(t,feed&&!!waiting(),{host:mode==='pause'?$('break'):document.body,full:mode==='lobby'});first.draw(t)
 if(input!=='keys'&&['play','countdown'].includes(mode)&&(!feed||t-lastGood>missingLimit(latest)+50))lost()
 if(['cal','lost'].includes(mode)&&(!feed||t-lastFrame>SILENT)){
  showStop(t)
 }
 // The music stops at once. A hiccup shorter than this needs no sound of its own.
 if(mode==='lost'&&!stopHeard&&t-shownAt>700){stopHeard=true;audio.play('miss')}
 $('rematch').disabled=$('again').disabled=saving
 if(mode==='scene'){director.tick(t);return}
 if(story&&(mode==='recap'||mode==='lobby'||mode==='pause'&&director.active))return
 if(mode==='countdown'&&t-mark>=3000)startPlay(t)
 if(mode==='play'&&input==='keys')keyStep(t)
 if((mode==='play'||mode==='countdown'))command(t)
 const gloveTime=Math.max(mitts.last,t+videoShift-grace()),gloves=input==='keys'?null:mitts.read(gloveTime)
 if(!$('hud').hidden&&(mode==='play'||t-posePaint>60)){
  const blocks=mode==='play'?game.blockWindow():null
  showHands(gloves,blocks)
  if(t-posePaint>60){showPose(gloves,blocks);posePaint=t}
 }
 if(flashUntil&&t>=flashUntil){$('glow').style.boxShadow='';flashUntil=0}
 if(mode==='over'&&input!=='keys'&&t-storePaint>900){text('saved',log.status()+' · '+endNote);storePaint=t}
 const idle=['over','lobby','pause'].includes(mode)
 if(t-lastPaint<(idle?32:12)&&!(mode==='play'&&paintSource&&paintSource!==lastRendered))return
 const pictureAt=mode==='play'&&input!=='keys'?pictureClock.read(game,t):game?.time
 const state={t,mode:mode==='play'?'play':mode==='over'?'over':mode==='lobby'?'lobby':mode==='pause'?'pause':'countdown',
 action:mode==='play'?game.action:'rest',progress:mode==='play'?game.pictured(pictureAt,()=>game.progress):0,hand,guard:pose?.guard||[true,true],duck:!!pose?.duck,lean:pose?.lean||0,ko:game?.reason==='knockout',hp:game?game.hp/game.maxhp:1}
 state.vest=story&&game&&(game.kind!=='fight'||book.s.episode<8)
 state.place=game?.place||(tutorial?'gym':'hall')
 state.fighter=game?.fighter?.id||(tutorial?'rook':freePick)
 state.gloves=gloves&&mitts.show(gloveTime,t)
 state.ownKit=book.s.kit
  if(game)game.pictured(pictureAt,()=>{
  Object.assign(state,{equipment:game.equipment,lead:game.lead,stepX:game.stepX,slipX:game.slipX,leftStyle:styles.left,rightStyle:styles.right,attackHand:game.attackHand,attackKind:game.attackKind,phase:game.phase,pressure:game.pressure,opponentGuard:game.opponentGuard,opponentStamina:game.opponentStamina,winded:game.winded})
  if(!game.practice)Object.assign(state,countState(game,mode!=='countdown'))
  if(game.kicks)state.kick=kickLegs.view(feet.view(game,t,mode==='play'),t)
  })
 $('vignette').classList.toggle('asked',state.kick?.call?.as==='shield')
 const beat=mode==='play'&&state.fingers?.n||0
 if(beat!==counted){counted=beat;if(beat)audio.play('beat')}
 for(const k of Object.keys(age))state[k]=Math.max(0,t-age[k])
 const painted={...state,contacts,...reaction}
 const stars=game&&lamp&&!['lobby','over'].includes(state.mode)?lamp.view(game,t):null
 targets=paintRing($('ring'),{...painted,stars});lastPaint=t
 if(filming&&mode==='play')tape.frame($('ring'),painted)
 if(tutorial&&mode==='play')showLesson(targets)
 const drawAt=now()
 if(mode==='play'&&input!=='keys')historyRing.paint(targets,drawAt,state.opponentGuard,game)
 if(mode==='play'&&!tutorial&&!game.practice){
  const remaining=historyRing.opening(game,drawAt)
  const node=$('opening')
  const hidden=remaining<=0
  if(node.hidden!==hidden)node.hidden=hidden
  if(remaining)$('openingTime').style.transform='scaleX('+remaining+')'
 }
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
addEventListener('load',()=>setTimeout(preload,300))
setMode('lobby')
const initialMode=globalThis.location?.hash
chooseLesson(initialMode==='#tutorial',!['#tutorial','#spar','#free'].includes(initialMode))
requestAnimationFrame(draw)
