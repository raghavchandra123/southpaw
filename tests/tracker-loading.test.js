import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {Uplink} from '../uplink.js'
import {PixelReceiver} from '../pixel-receiver.js'
import {preload,files} from '../preload.js'

const info={streamId:1,lens:'user',rate:60,recording:'Off'}
const settle=()=>new Promise(setImmediate)
class Peer{
 constructor(args){Object.assign(this,args)}
 async offer(stream,info){this.call={id:'call'};this.send({type:'offer',id:'call',info});return true}
 async receive(m){if(m.type==='offer')this.onTrack({kind:'video'},m.info);return true}
 close(){}
 async stats(){return {}}
}
class Source{constructor(a){Object.assign(this,a)}start(){}close(){}}
function link(t){
 t.mock.timers.enable({apis:['setTimeout','setInterval']})
 let at=0
 const gaveUp=[],said=[],engines=[]
 class Engine{
  constructor(a){Object.assign(this,a);engines.push(this)}
  start(){return new Promise((yes,no)=>{this.ready=yes;this.broken=no})}
  submit(image,meta){image.close();this.onResult({meta,ms:7,dropped:0,turnaroundMs:8,queueMs:1,delegate:'GPU',p:null,world:null})}
  close(){this.closed=true}
 }
 const phone=new Uplink({now:()=>at,Peer,send:(m,host)=>{if(host==='mac')void mac.signal(m)},onLocal:r=>gaveUp.push(r),onPreview(){}})
 const mac=new PixelReceiver({now:()=>at,Relay:Peer,Engine,Source,video:()=>({play:async()=>{},pause(){}}),onFrame(){},
  send:m=>{said.push(m.type);void phone.signal('mac',m);return true}})
 return {phone,mac,gaveUp,said,engines,
  async pair(){phone.start({},info);phone.invite('mac');await settle()},
  async pass(ms){for(const end=at+ms;at<end;){at+=100;t.mock.timers.tick(100)}await settle()},
  picture(){mac.run.src.onFrame({close(){}},{w:3,h:4,callbackMs:at-10,captureMs:at-40,mediaMs:at,rtpTimestamp:90*at})},
  close(){phone.close();mac.close()}}
}

test('a slow download of the tracker is not taken for a broken one',async t=>{
 const h=link(t)
 try{
  assert.equal(h.phone.loading,false)
  await h.pair();for(let i=0;i<10;i++){await h.pass(3000);assert.equal(h.phone.loading,true,'the phone knows that the Mac still loads')}
  assert.deepEqual(h.gaveUp,[]);assert.equal(h.engines.length,1);assert.ok(!h.engines[0].closed)
  h.engines[0].ready();await settle();await h.pass(5000);h.picture();await h.pass(1500)
  assert.deepEqual(h.gaveUp,[]);assert.equal(h.mac.run.count,1)
 }finally{h.close()}
})
test('once loaded, a tracker that shows nothing is given up after 8.5 seconds',async t=>{
 const h=link(t)
 try{
  await h.pair();await h.pass(20000);h.engines[0].ready();await settle()
  await h.pass(3000);assert.equal(h.phone.loading,false,'and that it is done')
  await h.pass(5300);assert.deepEqual(h.gaveUp,[])
  await h.pass(300);assert.deepEqual(h.gaveUp,['Waiting for first Mac pose'])
  const words=h.said.filter(s=>s==='loading').length
  await h.pass(6000);assert.equal(h.said.filter(s=>s==='loading').length,words,'says loading only while loading')
 }finally{h.close()}
})
test('the phone still gives up when the Mac goes quiet',async t=>{
 const h=link(t)
 try{
  await h.pair();await h.pass(12000);h.mac.send=()=>true
  await h.pass(9000);assert.deepEqual(h.gaveUp,[])
  await h.pass(1500);assert.deepEqual(h.gaveUp,['Mac video link stalled'])
 }finally{h.close()}
})
test('a tracker that cannot load says so at once',async t=>{
 const h=link(t)
 try{
  await h.pair();h.engines[0].broken(Error('no'));await settle()
  assert.deepEqual(h.gaveUp,['Mac pose model unavailable'])
 }finally{h.close()}
})
test('the tracker files are asked for as the tracker itself asks, once, and again only after a failure',async()=>{
 const asked=[]
 let fail=true
 const get=async(...a)=>{asked.push(a);if(fail)throw Error('offline');return {arrayBuffer:async()=>0}}
 await preload(get);assert.equal(asked.length,3)
 fail=false
 await preload(get);await preload(get);assert.equal(asked.length,6)
 for(const [url,options] of asked){assert.ok(existsSync(url),String(url));assert.equal(options,undefined)}
 assert.ok(files.includes('pose.task'))
})
