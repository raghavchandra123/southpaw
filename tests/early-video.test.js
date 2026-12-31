import test from 'node:test'
import assert from 'node:assert/strict'
import {EarlyVideo,FramePaths} from '../early-video.js'

function pic(){return {closed:0,close(){this.closed++}}}
// Frame k of a 24 fps stream. The normal path shows it later, from Chrome's buffer.
function rig(options={}){
 const fed=[],all=[]
 const paths=new FramePaths({feed:(image,m)=>{fed.push([m.source==='early'?'early':'normal',m.rtpTimestamp/3750]);image.fed=true;image.close()},...options})
 const make=(k,at,source,more)=>{const image=pic();all.push(image);return [image,{source,rtpTimestamp:(3750*k)%2**32,callbackMs:at,w:720,h:1280,...more}]}
 return {paths,fed,all,
  early:(k,at=k*41,more)=>paths.early(...make(k,at,'early',more)),
  normal:(k,at=k*41+180,more)=>paths.normal(...make(k,at,'processor',more)),
  // Both paths in arrival order, the normal one four frames behind.
  both(from,to){for(let k=from;k<=to;k++){this.early(k);if(k-4>=from)this.normal(k-4)}},
  frames:()=>fed.map(x=>x[1]),
  clean:()=>all.every(x=>x.closed===1||paths.held.some(h=>h.image===x))}
}

test('the normal path plays until the early one has matched its pictures, then only the early one plays',()=>{
 const r=rig({need:8})
 r.both(0,30)
 assert.equal(r.paths.path,'early')
 const turn=r.fed.findIndex(x=>x[0]==='early')
 assert.deepEqual(r.fed.slice(0,turn).map(x=>x[1]),[0,1,2,3,4,5,6,7])
 assert(r.fed.slice(turn).every(x=>x[0]==='early'))
 const k=r.frames();assert(k.every((x,i)=>!i||x>k[i-1]))
 assert.deepEqual(k.slice(turn),Array.from({length:30-k[turn]+1},(_,i)=>k[turn]+i))
 assert.equal(r.paths.leadMs,180)
 assert.equal(r.paths.switches,1)
 assert(r.clean())
})
test('when early frames stop, the normal path carries on without losing one',()=>{
 const r=rig({need:4})
 r.both(0,20)
 for(let k=17;k<=30;k++)r.normal(k)
 assert.equal(r.paths.path,'normal')
 assert.equal(r.paths.reason,'Early frames stopped')
 const k=r.frames().filter(x=>x>=12)
 assert.deepEqual(k,Array.from({length:19},(_,i)=>12+i))
 assert(r.clean())
})
test('the reason names the decoder trouble that stopped the early path',()=>{
 const r=rig({need:4})
 r.both(0,20)
 r.paths.trouble='Decoder error'
 for(let k=17;k<=24;k++)r.normal(k)
 assert.equal(r.paths.reason,'Decoder error')
})
test('a tie or one missing early frame does not change paths or repeat a picture',()=>{
 const r=rig({need:4})
 for(let k=0;k<12;k++){r.early(k,k*41);r.normal(k,k*41+2)}
 assert.equal(r.paths.path,'early')
 for(let k=12;k<20;k++){r.normal(k,k*41);r.early(k,k*41+1)}
 for(let k=20;k<40;k++){if(k!==30)r.early(k);if(k>24)r.normal(k-4)}
 assert.equal(r.paths.path,'early');assert.equal(r.paths.switches,1)
 const k=r.frames();assert.equal(new Set(k).size,k.length);assert(k.every((x,i)=>!i||x>k[i-1]))
 assert.equal(r.paths.missed,1)
 assert(r.clean())
})
test('after a failure the early path has to prove itself for longer',()=>{
 const r=rig({need:4})
 r.both(0,20)
 for(let k=17;k<=22;k++)r.normal(k)
 assert.equal(r.paths.path,'normal')
 r.both(27,38);assert.equal(r.paths.path,'normal')
 r.both(39,60);assert.equal(r.paths.path,'early')
 const k=r.frames();assert(k.every((x,i)=>!i||x>k[i-1]))
})
test('a turned picture is never used from the early path',()=>{
 const r=rig({need:2}),early=r.early
 for(let k=0;k<30;k++){early(k,k*41,{w:1280,h:720});r.normal(k)}
 assert.equal(r.paths.path,'normal');assert(r.fed.every(x=>x[0]==='normal'));assert.equal(r.fed.length,30)
 const upside=rig({need:2,turned:()=>true})
 upside.both(0,30)
 assert.equal(upside.paths.path,'normal');assert.equal(upside.paths.reason,'Turned video')
 let turned=false
 const later=rig({need:2,turned:()=>turned})
 later.both(0,20);assert.equal(later.paths.path,'early')
 turned=true;for(let k=21;k<30;k++){later.early(k);later.normal(k-4)}
 assert.equal(later.paths.path,'normal')
})
test('without RTP times on the normal path a long silence still hands over',()=>{
 const r=rig({need:4})
 r.both(0,20)
 r.normal(17,900,{rtpTimestamp:null});assert.equal(r.paths.path,'early')
 r.normal(24,20*41+400,{rtpTimestamp:null});assert.equal(r.paths.path,'normal')
 assert(r.clean())
})
test('taking over from the buffered path skips no picture, however far ahead the early one is',()=>{
 for(const behind of [1,4,7]){
  const r=rig({need:8})
  for(let k=0;k<=60;k++){r.early(k);if(k>=behind)r.normal(k-behind)}
  assert.equal(r.paths.path,'early')
  assert.deepEqual(r.frames(),Array.from({length:61},(_,k)=>k),behind+' frames behind')
  assert.deepEqual(r.fed.map(x=>x[0]).slice(0,9),[...Array(8).fill('normal'),'early'])
  assert(r.clean())
 }
 const r=rig({need:4})
 r.both(0,20)
 for(let k=17;k<=22;k++)r.normal(k)
 assert.equal(r.paths.path,'normal')
 for(let k=23;k<=70;k++){r.early(k+4);r.normal(k)}
 assert.equal(r.paths.path,'early')
 assert.deepEqual(r.frames(),Array.from({length:75},(_,k)=>k))
 assert(r.clean())
})
test('pictures kept for the takeover count from the moment they are handed over, and none leak',()=>{
 const times=[],all=[],image=()=>{const i=pic();all.push(i);return i}
 const paths=new FramePaths({need:4,feed:(i,m)=>{times.push([m.rtpTimestamp/3750,m.callbackMs]);i.close()}})
 for(let k=0;k<=9;k++){
  paths.early(image(),{source:'early',rtpTimestamp:3750*k,callbackMs:k*40,w:9,h:16})
  if(k>=5&&k<9)paths.normal(image(),{source:'processor',rtpTimestamp:3750*(k-5),callbackMs:k*40+1,w:9,h:16})
 }
 assert.deepEqual(times,[[0,201],[1,241],[2,281],[3,321],[4,321],[5,321],[6,321],[7,321],[8,321],[9,360]])
 assert(all.every(i=>i.closed===1))
 const idle=new FramePaths({need:4,feed:i=>i.close()}),kept=[]
 for(let k=0;k<40;k++){const i=pic();kept.push(i);idle.early(i,{source:'early',rtpTimestamp:3750*k,callbackMs:k*40,w:9,h:16})}
 assert.ok(kept.filter(i=>!i.closed).length<=12)
 idle.close();assert(kept.every(i=>i.closed===1))
})
test('rare failures are forgiven once the early path has run well again',()=>{
 const r=rig({need:8})
 let slow=0
 for(let k=0;k<24*180;k++){
  if(!(k>=240&&k%600<8))r.early(k)
  if(k>=4)r.normal(k-4)
  if(k>2500&&r.paths.path==='normal')slow++
 }
 assert.ok(r.paths.switches>12)
 assert.ok(slow/(24*180-2500)<.1,'on the slow path for '+Math.round(100*slow/(24*180-2500))+'%')
 assert.deepEqual(r.frames().slice(0,4310),Array.from({length:4310},(_,k)=>k))
})
test('a stall that ends on both paths at once is not mistaken for early frames stopping',()=>{
 const r=rig({need:4})
 r.both(0,40)
 for(let k=37;k<=40;k++)r.normal(k)
 // Chrome's copies of eight held frames reach the page just before the early ones, without frame 44.
 const at=48*41
 for(let k=41;k<=48;k++)if(k!==44)r.normal(k,at+k-41)
 for(let k=41;k<=48;k++)r.early(k,at+k-34)
 for(let k=49;k<=60;k++){r.early(k);r.normal(k-1)}
 assert.equal(r.paths.path,'early');assert.equal(r.paths.switches,1)
 assert.deepEqual(r.frames(),Array.from({length:61},(_,k)=>k))
 assert(r.clean())
 // The same burst without early copies: the buffered ones are all used.
 const gone=rig({need:4})
 gone.both(0,40)
 for(let k=37;k<=40;k++)gone.normal(k)
 for(let k=41;k<=48;k++)gone.normal(k,at+k-41)
 for(let k=49;k<=52;k++)gone.normal(k,k*41+20)
 assert.equal(gone.paths.path,'normal')
 assert.deepEqual(gone.frames(),Array.from({length:53},(_,k)=>k))
 assert(gone.clean())
})
test('RTP wrap does not look like an old picture',()=>{
 const fed=[],paths=new FramePaths({need:2,feed:(i,m)=>fed.push(m.rtpTimestamp)})
 const from=2**32-3750*10
 for(let k=0;k<30;k++){
  paths.early(pic(),{source:'early',rtpTimestamp:(from+3750*k)%2**32,callbackMs:k*41,w:9,h:16})
  if(k>1)paths.normal(pic(),{source:'processor',rtpTimestamp:(from+3750*(k-2))%2**32,callbackMs:k*41+1,w:9,h:16})
 }
 assert.equal(paths.path,'early');assert.equal(fed.at(-1),(from+3750*29)%2**32)
})

function link(options={}){
 const frames=[],reports=[],workers=[]
 const spawn=()=>{const w={posted:[],terminate(){this.stopped=true}};workers.push(w);return w}
 class Transform{constructor(worker){if(options.refuse)throw Error('no');this.worker=worker}}
 const receiver={transform:null}
 const make=(o={})=>new EarlyVideo({receiver,spawn,Transform,now:()=>500,origin:10000,onFrame:(image,m)=>frames.push([image,m]),onTrouble:r=>reports.push(r),...o})
 return {make,frames,reports,workers,receiver}
}
test('the transform is attached at once and frames arrive on this page clock',()=>{
 const h=link(),v=h.make(),w=h.workers[0]
 assert.equal(h.receiver.transform.worker,w)
 w.onmessage({data:{type:'ready'}})
 const frame={displayWidth:720,displayHeight:1280,close(){}}
 w.onmessage({data:{type:'frame',frame,rtpTimestamp:77,receiveMs:10480,decodeMs:1.5,counts:{decoded:1}}})
 assert.equal(h.frames[0][0],frame)
 assert.deepEqual(h.frames[0][1],{source:'early',rtpTimestamp:77,mediaMs:77/90,callbackMs:500,receiveMs:480,decodeMs:1.5,captureMs:null,presented:null,w:720,h:1280})
 w.onmessage({data:{type:'report',reason:'Decoder error',counts:{decoded:1,errors:1}}})
 assert.deepEqual(h.reports,['Decoder error']);assert.equal(v.counts.errors,1);assert.equal(v.off,false)
 w.onmessage({data:{type:'report',reason:'Missing frame',restMs:30000,counts:{rests:1}}})
 assert.equal(h.reports.at(-1),'Missing frame, next try in 30 s');assert.equal(v.off,false)
 w.onmessage({data:{type:'report',reason:'Codec VP9',off:true,counts:{}}})
 assert.equal(v.off,true)
 v.close();assert.equal(w.stopped,true)
 const late=pic();w.onmessage?.({data:{type:'frame',frame:late,rtpTimestamp:80}})
 assert.equal(h.frames.length,1)
})
test('a browser without the transform says so and leaves the receiver alone',()=>{
 for(const [o,reason] of [[{Transform:undefined},'Not supported here'],[{receiver:undefined},'Not supported here']]){
  const h=link(),v=h.make(o)
  assert.equal(v.off,true);assert.deepEqual(h.reports,[reason]);assert.equal(h.workers.length,0);v.close()
 }
 const h=link({refuse:true}),v=h.make()
 assert.equal(v.off,true);assert.equal(h.receiver.transform,null);assert.equal(h.workers[0].stopped,true)
 assert.deepEqual(h.reports,['Could not start'])
})
test('a worker that never starts or crashes is taken out of the video path',async()=>{
 const h=link(),v=h.make({startMs:5})
 await new Promise(r=>setTimeout(r,20))
 assert.equal(h.receiver.transform,null);assert.equal(h.workers[0].stopped,true)
 assert.deepEqual(h.reports,['Video worker did not start']);assert.equal(v.off,true)
 const g=link(),x=g.make()
 g.workers[0].onmessage({data:{type:'ready'}})
 g.workers[0].onerror({preventDefault(){}})
 assert.equal(g.receiver.transform,null);assert.deepEqual(g.reports,['Video worker crashed']);x.close()
})
