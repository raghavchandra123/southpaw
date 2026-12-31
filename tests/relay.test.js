// No browser, camera, sockets or microphone required. The fake deliberately
// fires the first trickle event before setLocalDescription resolves.
import test from 'node:test'
import assert from 'node:assert/strict'
import {VideoPeer} from '../relay.js'

const tick=()=>new Promise(resolve=>setImmediate(resolve))
function pending(){
 let resolve,reject
 const promise=new Promise((ok,no)=>{resolve=ok;reject=no})
 return {promise,resolve,reject}
}
function stream(){
 const track={kind:'video',readyState:'live',contentHint:'detail',stop(){throw Error('Camera belongs to recorder')}}
 return {track,getVideoTracks(){return [track]},getAudioTracks(){throw Error('Audio accessed')}}
}
class MockPeer {
 constructor(config){
  this.config=config
  this.ice=[]
  this.parameters=[]
  this.received={kind:'video'}
  this.receiver={jitterBufferTarget:250,playoutDelayHint:.4}
 }
 addTransceiver(track,options){
  this.tx={track,options}
  return {sender:{
   getParameters:()=>({transactionId:'fresh',encodings:[{}]}),
   setParameters:async p=>{
    this.parameters.push(p)
    if(this.unsupported&&p.degradationPreference)throw Error('unsupported')
   }
  },setCodecPreferences:list=>{this.codecs=list}}
 }
 createOffer(){return {type:'offer',sdp:'video-offer'}}
 createAnswer(){return {type:'answer',sdp:'video-answer'}}
 async setLocalDescription(description){
  this.localDescription=description
  this.onicecandidate?.({candidate:{candidate:'candidate:good',toJSON(){return {candidate:this.candidate,sdpMid:'0'}}}})
  this.onicecandidate?.({candidate:null})
 }
 async setRemoteDescription(d){
  if(this.gate)await this.gate.promise
  this.remoteDescription=d
  if(d.type==='offer')this.ontrack?.({track:this.received,receiver:this.receiver})
 }
 async addIceCandidate(candidate){
  assert.ok(this.remoteDescription)
  if(candidate.candidate==='unusable')throw Error('unsupported address')
  this.ice.push(candidate)
 }
 state(s){this.connectionState=s;this.onconnectionstatechange?.();this.oniceconnectionstatechange?.()}
 close(){this.closed=true}
 async getStats(){return this.report}
}
function end(role,extra={}){
 const events=[],messages=[],connections=[],tracks=[]
 class Peer extends MockPeer{
  constructor(options){super(options);connections.push(this)}
 }
 const peer=new VideoPeer({role,Peer,
  onState:(state,reason)=>events.push({state,reason}),
  onTrack:(track,info,receiver)=>tracks.push({track,info,receiver}),
  send:m=>messages.push(JSON.parse(JSON.stringify(m))),...extra})
 return {peer,events,messages,connections,tracks,get pc(){return connections.at(-1)}}
}
const info={streamId:1123,lens:'user',rate:60}
async function start(){
 const phone=end('phone'),host=end('host'),source=stream()
 assert.equal(await phone.peer.offer(source,info),true)
 for(const msg of phone.messages)assert.equal(await host.peer.receive(msg),true)
 for(const msg of host.messages)assert.equal(await phone.peer.receive(msg),true)
 return {phone,host,source}
}

test('real signaling shapes serialize and pair one send-only track without public ICE',async t=>{
 const {phone,host,source}=await start()
 t.after(()=>{host.peer.close();phone.peer.close()})
 for(const e of [phone,host]){
  assert.deepEqual(e.pc.config.iceServers,[])
  assert.equal(e.pc.ice.length,1)
  assert.equal(e.pc.ice[0].sdpMid,'0')
 }
 assert.deepEqual(phone.messages.map(m=>m.type),['offer','ice'])
 assert.deepEqual(host.messages.map(m=>m.type),['answer','ice'])
 assert.equal(phone.messages[0].id,host.messages[0].id)
 assert.equal(host.tracks.length,1)
 assert.deepEqual(host.tracks[0].info,info)
 assert.equal(host.tracks[0].track,host.pc.received)
 assert.equal(host.pc.receiver.jitterBufferTarget,0)
 assert.equal(host.tracks[0].receiver,host.pc.receiver)
 assert.equal(phone.pc.tx.track,source.track)
 assert.equal(phone.pc.tx.options.direction,'sendonly')
 assert.equal(source.track.contentHint,'motion')
 assert.equal(phone.pc.parameters[0].degradationPreference,'maintain-framerate')
 assert.ok(phone.pc.parameters[0].encodings[0].maxBitrate>=4e6)
 host.pc.ontrack({track:{kind:'audio'}})
 host.pc.ontrack({track:{kind:'video'}})
 assert.equal(host.tracks.length,1)
 for(const e of [phone,host]){
  e.pc.state('connected')
  e.pc.state('disconnected')
  e.pc.state('connected')
  e.peer.close();e.peer.close()
  assert.deepEqual(e.events.map(s=>s.state),['connecting','connected','disconnected','connected','closed'])
  assert.equal(e.pc.closed,true)
 }
 assert.equal(source.track.contentHint,'detail')
 assert.equal(await host.peer.receive(phone.messages[0]),false)
 assert.equal(await phone.peer.offer(source,info),false)
})
test('only ICE for the winning tab is applied, including candidates raced against the answer',async t=>{
 const phone=end('phone'),host=end('host')
 t.after(()=>{host.peer.close();phone.peer.close()})
 await phone.peer.offer(stream(),info)
 await host.peer.receive(phone.messages[0])
 const [answer,ice]=host.messages
 assert.equal(await phone.peer.receive({...ice,peer:'second-tab'}),true)
 assert.equal(await phone.peer.receive(ice),true)
 assert.equal(phone.pc.ice.length,0)
 assert.equal(await phone.peer.receive(answer),true)
 assert.equal(phone.pc.ice.length,1)
 assert.equal(await phone.peer.receive({...answer,peer:'second-tab'}),false)
 assert.equal(await phone.peer.receive({...ice,peer:'second-tab'}),false)
 assert.equal(await phone.peer.receive({...ice,candidate:{candidate:'unusable'}}),false)
 assert.equal(await phone.peer.receive(ice),true)
 assert.equal(phone.pc.ice.length,2)
})
test('candidates arriving during host negotiation are queued then flushed',async t=>{
 const gate=pending()
 class Slow extends MockPeer{constructor(config){super(config);this.gate=gate}}
 const phone=end('phone'),pc=[]
 class Capture extends Slow{constructor(config){super(config);pc.push(this)}}
 const host=end('host',{Peer:Capture})
 t.after(()=>{host.peer.close();phone.peer.close()})
 await phone.peer.offer(stream(),info)
 const offer=host.peer.receive(phone.messages[0])
 assert.equal(await host.peer.receive(phone.messages[1]),true)
 assert.equal(pc[0].ice.length,0)
 gate.resolve()
 assert.equal(await offer,true)
 assert.equal(pc[0].ice.length,1)
})
test('a fresh offer supersedes both sides, rejects late answers, ICE and stale offers',async t=>{
 const {host,phone,source}=await start()
 t.after(()=>{host.peer.close();phone.peer.close()})
 const old=host.pc,previousPhone=phone.pc
 const [offer,ice]=phone.messages,[answer]=host.messages
 assert.equal(await host.peer.receive(offer),false)
 const staleTrack=old.ontrack,staleIce=old.onicecandidate
 await phone.peer.offer(source,{...info,streamId:1124})
 const next=phone.messages[2]
 assert.notEqual(next.id,offer.id)
 assert.equal(previousPhone.closed,true)
 assert.equal(await host.peer.receive(next),true)
 assert.equal(old.closed,true)
 assert.equal(await phone.peer.receive(answer),false)
 assert.equal(await host.peer.receive(offer),false)
 assert.equal(await host.peer.receive(ice),false)
 staleTrack({track:{kind:'video'}})
 staleIce({candidate:{candidate:'stale'}})
 assert.equal(host.messages.length,4)
 assert.deepEqual(host.tracks.map(x=>x.info.streamId),[1123,1124])
})
test('an obsolete local description cannot interrupt the newer negotiation',async t=>{
 const gate=pending()
 let first=true
 class Slow extends MockPeer{createOffer(){if(first){first=false;return gate.promise}return super.createOffer()}}
 const p=end('phone',{Peer:Slow})
 t.after(()=>p.peer.close())
 const a=p.peer.offer(stream(),info)
 assert.equal(await p.peer.offer(stream(),info),true)
 gate.reject(Error('old offer'))
 assert.equal(await a,false)
 assert.equal(p.messages.length,2)
 assert.equal(p.events.some(e=>e.state==='failed'),false)
})
test('close during remote description prevents track delivery and stale answers',async()=>{
 const gate=pending(),p=end('phone')
 class Slow extends MockPeer{constructor(c){super(c);this.gate=gate}}
 const host=end('host',{Peer:Slow})
 await p.peer.offer(stream(),info)
 const response=host.peer.receive(p.messages[0])
 host.peer.close();p.peer.close()
 gate.resolve()
 assert.equal(await response,false)
 assert.deepEqual(host.messages,[])
 assert.deepEqual(host.tracks,[])
})
test('older receiver hints and unsupported sender knobs degrade gracefully',async t=>{
 const phone=end('phone'),host=end('host')
 t.after(()=>{host.peer.close();phone.peer.close()})
 await phone.peer.offer(stream(),info)
 phone.pc.unsupported=true
 const offer=host.peer.receive(phone.messages[0])
 await offer
 const receiver={playoutDelayHint:.3}
 class Old extends MockPeer{constructor(c){super(c);this.receiver=receiver}}
 const other=end('host',{Peer:Old})
 await other.peer.receive(phone.messages[0])
 assert.equal(receiver.playoutDelayHint,0)
 other.peer.close()
 await phone.peer.receive(host.messages[0])
 await tick()
 assert.equal(phone.pc.parameters.length,2)
 assert.equal(phone.pc.parameters[1].degradationPreference,undefined)
 assert.equal(phone.pc.parameters[1].encodings[0].maxBitrate,6_000_000)
})
test('bad input, unavailable RTC, failed signaling and connection loss are bounded',async()=>{
 const p=end('phone',{Peer:null})
 assert.equal(await p.peer.offer(stream(),info),false)
 assert.equal(p.events.at(-1).state,'failed')
 const b=end('phone',{send:()=>false})
 assert.equal(await b.peer.offer(stream(),info),false)
 assert.equal(b.pc.closed,true)
 assert.equal(b.events.at(-1).state,'failed')
 const h=end('host')
 for(const malformed of [null,{},'x',{id:'a',peer:'b'},{id:'a',peer:'b',type:'offer',description:{type:'offer',sdp:'x'}}]){
  assert.equal(await h.peer.receive(malformed),false)
 }
 assert.equal(h.connections.length,0)
 const q=end('phone')
 await q.peer.offer(stream(),info)
 q.pc.state('failed')
 assert.equal(q.pc.closed,true)
 assert.equal(q.events.at(-1).state,'failed')
 assert.deepEqual(await q.peer.stats(),{})
})
function stats(v){
 const rows=[v,{type:'codec',id:'codec',mimeType:'video/H264'},
  {type:'transport',id:'transport',selectedCandidatePairId:'pair'},
  {type:'candidate-pair',id:'pair',currentRoundTripTime:.011}]
 return new Map(rows.map(x=>[x.id,x]))
}
test('statistics use short-interval rates, bounded timestamps and seconds converted to ms',async t=>{
 const {phone,host}=await start()
 t.after(()=>{host.peer.close();phone.peer.close()})
 const incoming={id:'v',kind:'video',type:'inbound-rtp',transportId:'transport',codecId:'codec',
  timestamp:100,framesDecoded:30,totalDecodeTime:.15,jitterBufferDelay:.30,jitterBufferEmittedCount:30,
  framesDropped:2,bytesReceived:100000,frameWidth:720,frameHeight:1280,jitter:.006}
 host.pc.report=stats(incoming)
 assert.deepEqual(await host.peer.stats(),{decodeMs:5,bufferMs:10,frames:30,dropped:2,width:720,height:1280,jitterMs:6,rttMs:11,codec:'H264'})
 host.pc.report=stats({...incoming,timestamp:1100,framesDecoded:90,totalDecodeTime:.33,
  jitterBufferDelay:.66,jitterBufferEmittedCount:90,bytesReceived:500000})
 const expected={decodeMs:3,bufferMs:6,frames:90,dropped:2,width:720,height:1280,jitterMs:6,rttMs:11,codec:'H264',fps:60,kbps:3200}
 assert.deepEqual(await host.peer.stats(),expected)
 assert.deepEqual(await host.peer.stats(),expected)
 phone.pc.report=stats({id:'sender',mediaType:'video',type:'outbound-rtp',codecId:'codec',qualityLimitationReason:'cpu',
  timestamp:10,framesPerSecond:44,framesEncoded:80,totalEncodeTime:.32})
 assert.deepEqual(await phone.peer.stats(),{fps:44,frames:80,encodeMs:4,codec:'H264',limited:'cpu'})
})
test('late, missing or failed stats yield no telemetry rather than made-up rates',async()=>{
 const {phone,host}=await start()
 host.pc.report=new Map()
 assert.deepEqual(await host.peer.stats(),{})
 phone.pc.getStats=()=>Promise.reject(Error('RTC closed'))
 assert.deepEqual(await phone.peer.stats(),{})
 const gate=pending()
 host.pc.getStats=()=>gate.promise
 const results=host.peer.stats()
 host.peer.close();phone.peer.close()
 gate.resolve(stats({type:'inbound-rtp',kind:'video',framesPerSecond:60}))
 assert.deepEqual(await results,{})
})
test('prefer H264 without losing the fallback codecs, even on rejected preferences',async t=>{
 const orig=Object.getOwnPropertyDescriptor(globalThis,'RTCRtpSender')
 t.after(()=>{
  if(orig)Object.defineProperty(globalThis,'RTCRtpSender',orig)
  else delete globalThis.RTCRtpSender
 })
 const codecs=['video/VP8','video/H264','video/rtx','video/VP9'].map(mimeType=>({mimeType}))
 Object.defineProperty(globalThis,'RTCRtpSender',{configurable:true,value:{getCapabilities:()=>({codecs})}})
 const phone=end('phone')
 t.after(()=>phone.peer.close())
 await phone.peer.offer(stream(),info)
 assert.deepEqual(phone.pc.codecs,[codecs[1],codecs[0],codecs[2],codecs[3]])
 class NoPreference extends MockPeer{
  addTransceiver(...args){
   const transceiver=super.addTransceiver(...args)
   transceiver.setCodecPreferences=()=>{throw Error('unsupported')}
   return transceiver
  }
 }
 const backup=end('phone',{Peer:NoPreference})
 t.after(()=>backup.peer.close())
 assert.equal(await backup.peer.offer(stream(),info),true)
})
test('null and invalid counters do not manufacture zero timing measurements',async t=>{
 const {phone,host}=await start()
 t.after(()=>{host.peer.close();phone.peer.close()})
 host.pc.report=new Map([['v',{id:'v',type:'inbound-rtp',kind:'video',
  timestamp:100,framesDecoded:3,totalDecodeTime:null,jitter:null,
  jitterBufferDelay:Infinity,jitterBufferEmittedCount:3,framesPerSecond:NaN}]])
 assert.deepEqual(await host.peer.stats(),{frames:3})
})
