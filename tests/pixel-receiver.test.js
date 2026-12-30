import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Uplink} from '../uplink.js'
import {VideoClock,PixelReceiver} from '../pixel-receiver.js'
import {StreamTime} from '../stream-time.js'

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
   h.at(700);frame(h.d,695,325,65,340)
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
