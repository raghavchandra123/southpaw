import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Uplink} from '../uplink.js'
import {VideoClock,CaptureClock,PresentationClock,PixelReceiver} from '../pixel-receiver.js'
import {StreamTime} from '../stream-time.js'
import {PoseEngine} from '../pose-engine.js'

test('video timestamps ignore arrival jitter and handle a 32-bit wrap and reordering',()=>{
 const c=new VideoClock()
 assert.equal(c.sample({mediaMs:20,rtpTimestamp:2**32-1500}),20)
 assert.equal(c.sample({mediaMs:62,rtpTimestamp:0}),20+1000/60)
 assert.equal(c.sample({mediaMs:70,rtpTimestamp:0}),null)
 assert.equal(c.sample({mediaMs:71,rtpTimestamp:2**32-1500}),null)
 assert.ok(Math.abs(c.sample({mediaMs:81,rtpTimestamp:1500})-20-1000/30)<1e-6)
})
test('one recording, three clock origins, duplicate packets and stale transport',()=>{
 const t=new StreamTime()
 const pkt=(pathId,seq,mediaMs,captureMs,streamId=1)=>t.map({streamId,pathId,seq,mediaMs,captureMs},captureMs+20)
 assert.equal(pkt('a',0,5,4321).mediaMs,5)
 assert.equal(pkt('a',1,35,4351).mediaMs,35)
 assert.equal(pkt('a',1,35,4351),null)
 const b=pkt('b',0,820000,4400)
 assert.equal(b.mediaMs,84);assert.equal(b.seq,2);assert.equal(b.sourceSeq,0)
 assert.equal(pkt('a',2,65,4381),null)
 assert.equal(pkt('b',1,820010,4411).mediaMs,94)
 const c=pkt('c',0,3,4800)
 assert.equal(c.seq,4);assert.equal(c.mediaMs,483)
 assert.equal(pkt('a',0,9,5200,2).seq,0)
})
test('capture time follows the phone clock, not the jumps in single browser estimates',()=>{
 const c=new CaptureClock()
 assert.equal(c.at(5),null)
 // Chrome's estimate wanders by tens of ms and falls 40-170 ms early for
 // seconds at a time after a slow RTCP report, a fifth of the time.
 const wander=[0,6,-4,12,17,-8,3],start=2**32-90*2000
 const errors=[]
 for(let i=0;i<1200;i++){
  const captured=5000+i*100,rtp=(start+90*i*100)%2**32
  const slow=i%50>=40?-40-(i*37)%130:0
  c.add(rtp,captured+wander[i%7]+slow,captured+250)
  // A frame decoded ahead of the browser's own report, 200 ms newer.
  if(i>100)errors.push(Math.abs(c.at((rtp+18000)%2**32)-captured-200))
 }
 assert.ok(Math.max(...errors)<=8,'off by '+Math.max(...errors))
})
test('a presented frame supplies its own timings and the shared clock dates every frame',()=>{
 let show
 const video={requestVideoFrameCallback(f){show=f;return 1}}
 const capture=new CaptureClock(),p=new PresentationClock(video,()=>700,capture)
 p.start()
 show(0,{rtpTimestamp:9000,captureTime:400,receiveTime:460,processingDuration:.002,presentedFrames:3})
 show(0,{rtpTimestamp:9900,captureTime:null,receiveTime:465,presentedFrames:4})
 const own=p.merge({source:'processor',rtpTimestamp:9000,callbackMs:690,captureMs:null})
 assert.equal(own.receiveMs,460);assert.equal(own.decodeMs,2);assert.equal(own.presentationLagMs,10)
 const early=p.merge({source:'early',rtpTimestamp:9000,callbackMs:480,receiveMs:461,decodeMs:1})
 assert.equal(early.receiveMs,461);assert.equal(early.decodeMs,1)
 assert.equal(capture.at(9000),400)
 assert.equal(capture.at(27000),600)
})
const info={streamId:1,lens:'user',rate:60,recordStartMs:10,recording:'REC'}
class LinkPeer{
 constructor(args){Object.assign(this,args)}
 async offer(stream,info){this.call={id:'call'};this.send({type:'offer',id:'call',info});return true}
 async receive(m){if(this.role==='host'&&m.type==='offer')this.onTrack({kind:'video'},m.info);return true}
 close(){this.closed=true;this.onState?.('closed')}
 async stats(){return {fps:60}}
}
class FakeWorker{
 constructor(args){Object.assign(this,args)}
 async start(){}
 submit(image,meta){image.close();this.onResult({meta,ms:7.5,dropped:0,turnaroundMs:8,queueMs:1,delegate:'GPU',p:[[.1,.2,.3,1]],world:[]})}
 close(){this.stopped=true}
}
class FakeCam{
 constructor(args){Object.assign(this,args)}
 start(){return this}
 close(){this.stopped=true}
}
function harness(opts={}){
 const screen=[],states=[],frames=[],senders=[]
 let t=300
 const p=new Uplink({now:()=>t,Peer:LinkPeer,send:(m,host)=>{if(host==='id')senders.push(d.signal(m))},
  onLocal:reason=>states.push(reason),onPreview:m=>screen.push(m),...opts})
 const d=new PixelReceiver({now:()=>t,Relay:LinkPeer,Engine:FakeWorker,Source:FakeCam,video:()=>({play:async()=>{},pause(){}}),
  offset:()=>1000,onFrame:m=>frames.push(m),send:rtc=>{p.signal('id',rtc);return true}})
 return {d,p,screen,frames,states,at:n=>{t=n},async pair(){
  p.start({},info);p.invite('id');await Promise.all(senders)
 },close(){p.close();d.close()}}
}
function frame(d,callbackMs,captureMs,mediaMs,receiveMs=null){
 let closed=0
 d.run.src.onFrame({close(){closed++}},{w:720,h:1280,callbackMs,captureMs,receiveMs,mediaMs,rtpTimestamp:90*mediaMs})
 assert.equal(closed,1)
}
test('first-frame GPU warmup drops stale work without abandoning a healthy video link',async()=>{
 const h=harness()
 try{
  await h.pair()
  const run=h.d.run
  h.at(700);frame(h.d,310,300,10)
  assert.equal(h.frames.length,0)
  assert.equal(h.states.length,0)
  assert.equal(h.screen.length,0)
  assert.equal(h.d.run,run)
  h.at(730);frame(h.d,719,690,400,701)
  assert.equal(h.frames.length,1)
  assert.equal(h.frames[0].staleDropped,1)
  assert.equal(h.frames[0].seq,0)
  assert.equal(h.screen.length,1)
  assert.equal(h.states.length,0)
 }finally{h.close()}
})
test('an old receive timestamp catches stale decoded frames before they reach the game',async()=>{
 const h=harness()
 try{
  await h.pair()
  frame(h.d,290,260,5,278)
  h.at(720);frame(h.d,710,300,45,310)
  assert.equal(h.frames.length,1)
  assert.equal(h.screen.length,1)
  assert.equal(h.d.run.last,300)
  h.at(755);frame(h.d,740,700,445)
  assert.equal(h.frames.length,2)
  assert.equal(h.frames[1].staleDropped,1)
  assert.equal(h.frames[1].receiveToCallbackMs,null)
  assert.equal(h.d.run.last,755)
 }finally{h.close()}
})
test('a steady receive buffer never hides the player',async()=>{
 for(const buffer of [120,262,290,340,420]){
  const h=harness()
  try{
   await h.pair()
   for(let i=0;i<240;i++){
    const media=5+i*41,captured=1000+media,received=captured+45,callback=received+buffer+(i%13===0?55:i%3*6)
    h.at(callback+13);frame(h.d,callback,captured,media,received)
   }
   assert.equal(h.frames.length,240,buffer+' ms buffer')
   assert.equal(h.states.length,0)
  }finally{h.close()}
 }
})
test('a buffer that grows after packet loss is accepted as soon as it settles',async()=>{
 const h=harness()
 try{
  await h.pair()
  const send=(i,buffer)=>{
   const media=5+i*41,captured=1000+media,received=captured+45,callback=received+buffer
   h.at(callback+13);frame(h.d,callback,captured,media,received)
  }
  for(let i=0;i<60;i++)send(i,40)
  for(let i=60;i<240;i++)send(i,360)
  const settled=h.frames.filter(f=>f.mediaMs>=5+110*41)
  assert.equal(settled.length,130)
  assert.ok(h.frames.length>=190,'blind for '+(240-h.frames.length)+' frames')
 }finally{h.close()}
})
test('a late Wi-Fi burst needs corroboration from RTP time and capture age',async()=>{
 const h=harness()
 try{
  await h.pair()
  frame(h.d,290,260,5,278)
  // 400 ms elapsed, but the image advanced just 20 ms. Receive and
  // callback timestamps both look fresh in isolation.
  h.at(700);frame(h.d,690,280,25,675)
  assert.equal(h.frames.length,1)
  assert.equal(h.d.run.last,300)
  h.at(740);frame(h.d,730,710,445,710)
  assert.equal(h.frames.length,2)
  assert.equal(h.frames[1].staleDropped,1)
  assert.equal(h.frames[1].seq,1)
  // An inconsistent browser capture estimate on a timely stream must
  // not cause the link to be reset or lose otherwise valid punches.
  h.at(770);frame(h.d,760,342,475,748)
  assert.equal(h.frames.length,3)
  h.at(1250);frame(h.d,1240,1200,495,1235)
  assert.equal(h.frames.length,4)
  assert.equal(h.states.length,0)
 }finally{h.close()}
})
test('late and repeated RTP timestamps have their own drop counter and no game sequence gaps',async()=>{
 const h=harness()
 try{
  await h.pair()
  frame(h.d,290,260,100)
  h.at(320);frame(h.d,310,280,100)
  h.at(350);frame(h.d,340,310,85)
  h.at(370);frame(h.d,360,330,170)
  assert.deepEqual(h.frames.map(o=>[o.seq,o.clockDropped,o.staleDropped]),[[0,0,0],[1,2,0]])
  assert.equal(h.frames[1].dropped,0)
 }finally{h.close()}
})
test('continuous stale poses still trigger startup and running fallback deadlines',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval']})
 for(const healthy of [false,true]){
  const h=harness()
  try{
   await h.pair()
   if(healthy)frame(h.d,295,260,5,280)
   h.at(700);frame(h.d,340,325,65,330)
   assert.equal(h.states.length,0)
   const delay=healthy?1800:8500
   h.at(300+delay);t.mock.timers.tick(delay)
   assert.equal(h.d.run,null)
   assert.equal(h.states.length,1)
   assert.match(h.states[0],healthy?/stalled/:/first Mac pose/)
  }finally{h.close()}
 }
})
test('Mac estimates remain in Mac and Pixel clock domains and stale callbacks cannot emit',async()=>{
 const h=harness()
 try{
  await h.pair()
  frame(h.d,290,269,1)
  assert.equal(h.frames[0].captureMs,1269)
  assert.equal(h.frames[0].macCaptureMs,269)
  assert.equal(h.frames[0].t,1290)
  assert.equal(h.frames[0].pipeline,'webrtc-mac')
  assert.equal(h.screen.length,1)
  const handle=h.d.run
  h.at(333);frame(h.d,320,null,34)
  assert.equal(h.frames[1].captureMs,null)
  assert.equal(h.frames[1].macCaptureMs,null)
  h.at(2000);frame(h.d,380,null,50)
  assert.equal(h.frames.length,2)
  h.d.close('failed')
  assert.deepEqual(h.states,['failed'])
  assert(handle.src.stopped&&handle.engine.stopped&&handle.peer.closed)
  handle.engine.onResult({});assert.equal(h.frames.length,2)
 }finally{h.close()}
})
test('one local fallback after loss of feedback, stale Mac tab cannot take over',async()=>{
 const h=harness()
 try{
  await h.pair();frame(h.d,280,250,6)
  h.at(4000);h.p.tick();h.p.tick()
  assert.equal(h.states.length,1)
  await h.p.signal('wrong',{type:'tracked',id:'call'})
  assert.equal(h.screen.length,1)
  h.p.invite('id')
  assert.equal(h.p.peer,null)
 }finally{h.close()}
})
test('a late Mac invitation may supersede fallback without losing subsequent recovery',async()=>{
 const h=harness()
 try{
  h.p.start({},info);h.at(1800);h.p.tick()
  assert.equal(h.states.length,1)
  h.p.invite('id')
  await new Promise(resolve=>setImmediate(resolve))
  frame(h.d,1795,1760,60)
  h.d.close('link went away')
  assert.deepEqual(h.states,['No Mac video receiver','link went away'])
 }finally{h.close()}
})
test('manual local mode never negotiates a direct stream',()=>{
 const h=harness({enabled:false})
 try{
  h.p.start({},info);h.p.invite('id')
  assert.equal(h.d.run,null);assert.equal(h.states.length,1)
 }finally{h.close()}
})

test('phone fallback rejects buffered bursts only with a current, precise phone clock',()=>{
 const t=new StreamTime()
 const clock={at:900,rtt:40,off:10000},packet={captureMs:10600,t:10900}
 assert.equal(t.stale(packet,1000,clock),'network capture')
 assert.equal(t.stale({...packet,t:10709},1000,clock),'network callback')
 assert.equal(t.stale({...packet,captureMs:10710},1000,clock),null)
 assert.equal(t.stale({...packet,captureMs:0},1000,clock),null)
 assert.equal(t.stale({...packet,t:11200},1000,clock),null)
 assert.equal(t.stale({...packet,pipeline:'webrtc-mac'},1000,clock),null)
 assert.equal(t.stale(packet,1000,{...clock,rtt:120}),null)
 assert.equal(t.stale(packet,5000,clock),null)
 assert.equal(t.stale(packet,1000,null),null)
 assert.equal(t.stale({t:120,captureMs:95},1100,{...clock,off:-900}),null)
})
test('the Mac is told what the camera really did, not what was asked for',async()=>{
 const h=harness()
 try{
  h.p.start({},{...info,zoom:1,rate:null,camera:{fps:null,asked:'1280x960@60'}});h.p.invite('id')
  await new Promise(setImmediate)
  frame(h.d,290,260,5)
  assert.deepEqual([h.frames[0].rate,h.frames[0].light,h.frames[0].zoom,h.frames[0].camera.asked],[null,null,1,'1280x960@60'])
  await h.p.report({fps:58,light:141.5,camera:{fps:59.7,iso:640}})
  let sent=0
  for(let i=1;i<=60;i++){h.at(300+i*17);frame(h.d,290+i*17,260+i*17,5+i*17);if(h.frames.at(-1).camera)sent++}
  const last=h.frames.at(-1)
  assert.deepEqual([last.rate,last.light,last.zoom,last.sourceFps],[59.7,141.5,1,58])
  assert.equal(sent,1,'the full report rides on one frame a second')
  assert.equal(h.frames.findLast(f=>f.camera).camera.iso,640)
 }finally{h.close()}
})

// A 24 fps stream through both paths: frame k is ready early at once and leaves
// Chrome's buffer 200 ms later. The browser dates a frame when it presents it.
async function twoPaths(){
 const made=[],submitted=[],receivers=[]
 class Early{constructor(a){Object.assign(this,a,{off:false,counts:{decoded:7}});made.push(this)}close(){this.closed=true}}
 class Peer extends LinkPeer{async receive(m){if(m.type==='offer'){const x={};receivers.push(x);this.onTrack({kind:'video'},m.info,x);receivers.push(made.length)}return true}}
 class Engine extends FakeWorker{submit(image,meta){submitted.push(meta);super.submit(image,meta)}}
 const h=harness(),d=h.d,base=10000,images=[]
 Object.assign(d,{Early,Relay:Peer,Engine})
 await h.pair()
 const r=d.run,rtp=k=>(2**32-3750*30+3750*k)%2**32,captured=k=>base+k*1000/24
 const image=()=>{const x={closed:0,close(){this.closed++}};images.push(x);return x}
 return {...h,d,r,made,submitted,receivers,images,captured,
  early(k,at=captured(k)+60){h.at(at);made[0].onFrame(image(),{source:'early',rtpTimestamp:rtp(k),mediaMs:rtp(k)/90,callbackMs:at,receiveMs:at-3,decodeMs:2,w:720,h:1280})},
  normal(k,at=captured(k)+260){h.at(at);r.capture.add(rtp(k),captured(k)+(k%9===3?-90:0),at);r.src.onFrame(image(),{source:'processor',rtpTimestamp:rtp(k),mediaMs:500+k*1000/24,callbackMs:at,w:720,h:1280})}}
}
test('early frames take over once they match, on one timeline, with truthful capture times',async()=>{
 const h=await twoPaths()
 try{
  assert.equal(h.receivers[1],1,'attached before onTrack returned')
  assert.equal(h.made[0].receiver,h.receivers[0])
  for(let k=0;k<60;k++){if(k>=5)h.normal(k-5);h.early(k)}
  const early=h.frames.filter(f=>f.videoPath==='early'),normal=h.frames.filter(f=>f.videoPath==='normal')
  assert.equal(h.frames.length,early.length+normal.length)
  assert.deepEqual(h.frames.map(f=>f.videoPath),[...normal.map(()=>'normal'),...early.map(()=>'early')])
  assert.ok(early.length>=40)
  assert.equal(normal[0].videoPathReason,'Starting');assert.equal(early.at(-1).videoPathReason,'')
  assert.ok(Math.abs(early.at(-1).earlyLeadMs-200)<1e-6);assert.equal(early.at(-1).frameSource,'early')
  assert.equal(h.frames.findLast(f=>f.earlyVideo).earlyVideo.decoded,7)
  // One clock through the switch and the 32-bit RTP wrap.
  const media=h.frames.map(f=>f.mediaMs)
  assert.ok(media.every((t,i)=>!i||t>media[i-1]))
  // Nothing is skipped at the takeover. The few pictures kept for it are older
  // than usual when handed over, but never older than the buffered path shows.
  const gaps=media.slice(1).map((t,i)=>t-media[i])
  assert.ok(Math.max(...gaps)<42,'gap '+Math.max(...gaps))
  const age=f=>f.macCallbackMs-f.macCaptureMs,kept=early.slice(0,4),live=early.slice(4)
  assert.deepEqual(kept.map(f=>Math.round(age(f))),[218,177,135,93])
  for(const f of live){
   assert.equal(f.captureBasis,'steady-rtp')
   assert.ok(Math.abs(f.macCallbackMs-f.macCaptureMs-60)<1e-6,'capture '+(f.macCallbackMs-f.macCaptureMs))
   assert.ok(Math.abs(f.captureToReceiveMs-57)<1e-6);assert.ok(Math.abs(f.receiveToCallbackMs-3)<1e-6)
  }
  assert(h.images.every(i=>i.closed===1))
  assert.equal(h.r.clockDropped||0,0)
 }finally{h.close();assert.equal(h.made[0].closed,true)}
})
test('each frame says how long the next may keep the game waiting without being later than before',async()=>{
 const h=await twoPaths()
 try{
  for(let k=0;k<60;k++){if(k>=5)h.normal(k-5);h.early(k)}
  for(const f of h.frames)assert.equal(Math.round(f.graceMs),f.videoPath==='early'?200:0)
  h.r.paths.leadMs=900;h.early(60);assert.equal(h.frames.at(-1).graceMs,300)
  h.r.paths.leadMs=-4;h.early(61);assert.equal(h.frames.at(-1).graceMs,0)
 }finally{h.close()}
})
test('losing the early path mid-round hides nothing and is written in the frames',async()=>{
 const h=await twoPaths()
 try{
  for(let k=0;k<40;k++){h.early(k);if(k>=5)h.normal(k-5)}
  h.made[0].onTrouble('Decoder error')
  for(let k=35;k<90;k++)h.normal(k)
  const after=h.frames.filter(f=>f.videoPath==='normal').slice(-50)
  assert(after.every(f=>f.videoPathReason==='Decoder error'&&f.videoSwitches===2))
  const media=h.frames.map(f=>f.mediaMs).slice(-55),gaps=media.slice(1).map((t,i)=>t-media[i])
  assert.ok(Math.max(...gaps)<42,'gap '+Math.max(...gaps))
  assert.equal(h.frames.at(-1).staleDropped,0);assert.equal(h.states.length,0)
  assert(h.images.every(i=>i.closed===1))
 }finally{h.close()}
})
test('a browser that cannot decode early plays on the normal path and says why',async()=>{
 const h=harness()
 try{
  await h.pair();frame(h.d,290,260,5,278)
  assert.equal(h.frames[0].videoPath,'normal');assert.equal(h.frames[0].videoPathReason,'Not supported here')
 }finally{h.close()}
})

// Replays a 24 fps stream through both paths and the real pose queue, one
// millisecond at a time. Frames caught in a stall all arrive when it ends.
async function stalled(t,{stall,from=4000,frames=160,work=11,buffer=200}){
 let at=0
 const time=t.mock.method(performance,'now',()=>at)
 const h=await twoPaths()
 let worker,end=null
 const engine=h.r.engine=new PoseEngine({waiting:h.r.engine.waiting,onResult:o=>h.d.result(h.r,o),workerFactory:()=>worker={postMessage(m){if(m.type==='frame'){this.id=m.id;end=at+work}},terminate(){}}})
 const starting=engine.start()
 worker.onmessage({data:{type:'ready'}});await starting
 const zero=h.captured(0),arrive=c=>{const x=c-zero+60;return zero+(x>from&&x<from+stall?from+stall:x)}
 const events=[]
 for(let k=0;k<frames;k++){
  const c=h.captured(k),a=arrive(c)
  events.push([Math.ceil(a),'early',k],[Math.ceil(Math.max(a+2,c+60+buffer)),'normal',k])
 }
 events.sort((a,b)=>a[0]-b[0])
 for(at=zero;events.length||end;at++){
  h.at(at)
  if(end!==null&&end<=at){end=null;worker.onmessage({data:{type:'result',id:worker.id,p:[[0,0,0,1]],world:[],ms:work}})}
  while(events[0]?.[0]<=at){const [,path,k]=events.shift();h[path](k,at)}
 }
 h.close();time.mock.restore()
 const media=h.frames.map(f=>f.mediaMs),hole=Math.max(...media.slice(1).map((x,i)=>x-media[i]))
 return {hole,last:h.frames.at(-1)}
}
test('no pose is lost when the Wi-Fi stalls and the held frames arrive together',async t=>{
 for(const stall of [120,200,300,430]){
  const {hole,last}=await stalled(t,{stall})
  assert.equal(last.videoPath,'early')
  assert.equal(last.dropped+last.staleDropped,0,stall+' ms stall lost '+last.dropped+' queued and '+last.staleDropped+' late')
  assert.ok(hole<43,stall+' ms stall left a '+Math.round(hole)+' ms hole')
 }
})
test('an early pose is only late once the buffered path would have called it late too',async()=>{
 const h=await twoPaths()
 try{
  for(let k=0;k<100;k++){h.early(k);if(k>=5)h.normal(k-5)}
  const before=h.frames.length
  assert.equal(h.frames.at(-1).staleDropped,0)
  // Seventeen frames held up: the first are 750 ms old on arrival.
  const back=h.captured(116)+60
  for(let k=100;k<=116;k++)h.early(k,back+k-100)
  const shown=h.frames.slice(before),ages=shown.map(f=>f.macCallbackMs-f.macCaptureMs)
  assert.equal(h.frames.at(-1).staleDropped,17-shown.length)
  assert.ok(Math.max(...ages)>450&&Math.max(...ages)<=260+270,'oldest shown '+Math.max(...ages))
  assert.ok(shown.length>=11)
 }finally{h.close()}
})
