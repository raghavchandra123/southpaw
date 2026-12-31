import test from 'node:test'
import assert from 'node:assert/strict'
import {EarlyDecoder,H264Order} from '../early-decoder.js'

// Just enough of an H.264 writer to number frames like a real encoder.
function bits(){
 let s=''
 const w={u(n,v){s+=v.toString(2).padStart(n,'0');return w},ue(v){const b=(v+1).toString(2);s+='0'.repeat(b.length-1)+b;return w},
  bytes(){
   let t=s+'1';t+='0'.repeat((8-t.length%8)%8)
   const out=[];let zeros=0
   for(const b of t.match(/.{8}/g).map(x=>parseInt(x,2))){
    if(zeros>=2&&b<=3){out.push(3);zeros=0}
    out.push(b);zeros=b?0:zeros+1
   }
   return out
  }}
 return w
}
const start=[0,0,0,1]
function sps({profile=66,flags=0xe0,level=31,log2=4}={}){
 const w=bits().u(8,profile).u(8,flags).u(8,level).ue(0)
 if(profile===100)w.ue(1).ue(0).ue(0).u(1,0).u(1,0)
 return [...start,0x67,...w.ue(log2-4).ue(2).ue(1).bytes()]
}
function slice(num,{idr=false,ref=true,log2=4}={}){
 return [...start,(ref?0x60:0)|(idr?5:1),...bits().ue(0).ue(idr?7:5).ue(0).u(log2,num%2**log2).u(12,0xabc).bytes(),9,9,9]
}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
function encoded(rtp,type,data,mimeType='video/H264',size=[720,1280]){
 return {type,data:Uint8Array.from(data).buffer,
  getMetadata:()=>({rtpTimestamp:rtp%2**32,mimeType,receiveTime:rtp/90,...(type==='key'?{width:size[0],height:size[1]}:{width:0,height:0})})}
}
function setup(options={}){
 const seen=[],reports=[],decoders=[]
 let keys=0,now=1000
 class Decoder{
  constructor(callbacks){Object.assign(this,callbacks);this.state='unconfigured';this.configs=[];decoders.push(this)}
  configure(c){this.configs.push(c);this.state='configured'}
  decode(chunk){
   if(this.state!=='configured')throw Error('not configured')
   if(this.refuse)throw Error('refused')
   if(!this.silent)this.output({timestamp:chunk.timestamp,displayWidth:720,displayHeight:1280,close(){}})
  }
  close(){this.state='closed'}
  break(){this.state='closed';this.error(Error('hardware went away'))}
 }
 class Chunk{constructor(x){Object.assign(this,x)}}
 const d=new EarlyDecoder({onFrame:(frame,m)=>seen.push(m.rtpTimestamp),onReport:r=>reports.push(r),requestKey:()=>{keys++},
  now:()=>now,Decoder,Chunk,...options})
 // Frame k of a 24 fps stream, after a key frame at frame 0.
 const h264=(k,o={})=>encoded(3750*k,o.idr?'key':'delta',o.idr?[...sps(o),...slice(0,{...o,idr:true})]:slice(o.num??k,o))
 return {d,seen,reports,decoders,h264,get keys(){return keys},tick:ms=>{now+=ms},frames:()=>seen.map(r=>r/3750)}
}

test('H.264 order comes from the stream: profile string, counter size and emulation bytes',()=>{
 for(const [options,codec] of [[{},'avc1.42e01f'],[{flags:0xc0,log2:15},'avc1.42c01f'],[{profile:100,flags:0,level:40,log2:16},'avc1.640028'],[{profile:77,flags:0x40,level:32,log2:8},'avc1.4d4020']]){
  const o=new H264Order()
  const key=o.read(Uint8Array.from([...sps(options),...start,0x68,0xce,0x3c,0x80,...slice(0,{...options,idr:true})]))
  assert.equal(key.codec,codec)
  assert.deepEqual([key.num,key.ref,key.span],[0,true,2**(options.log2??4)])
  for(const num of [1,2,7,15])assert.equal(o.read(Uint8Array.from(slice(num,options))).num,num)
  assert.equal(o.read(Uint8Array.from(slice(3,{...options,ref:false}))).ref,false)
 }
 assert.equal(new H264Order().read(Uint8Array.from(slice(1))),null)
 assert.equal(new H264Order().read(new Uint8Array(0)),null)
})
test('frames decode in order at once and carry their RTP and receive time',()=>{
 const got=[],h=setup({onFrame:(f,m)=>got.push(m)})
 h.d.take(h.h264(0,{idr:true}))
 for(let k=1;k<40;k++)h.d.take(h.h264(k))
 assert.deepEqual(got.map(m=>m.rtpTimestamp/3750),Array.from({length:40},(_,k)=>k))
 assert.equal(got[3].receiveMs,3*3750/90)
 assert.deepEqual(h.decoders[0].configs,[{codec:'avc1.42e01f',optimizeForLatency:true}])
 assert.equal(h.keys,0)
})
test('a frame held up by a lost packet is waited for and never decoded out of order',()=>{
 const h=setup()
 h.d.take(h.h264(0,{idr:true}))
 for(const k of [1,2,5,4])h.d.take(h.h264(k))
 assert.deepEqual(h.frames(),[0,1,2])
 h.d.take(h.h264(3));h.d.take(h.h264(6))
 assert.deepEqual(h.frames(),[0,1,2,3,4,5,6])
 assert.equal(h.keys,0)
 h.d.close()
})
test('a frame that never arrives leads to one key frame request, then a clean restart',async()=>{
 const h=setup({patience:5})
 h.d.take(h.h264(0,{idr:true}));h.d.take(h.h264(1))
 for(const k of [3,4,5])h.d.take(h.h264(k))
 await wait(20)
 assert.equal(h.keys,1)
 assert.equal(h.reports.at(-1).reason,'Missing frame')
 h.d.take(h.h264(6))
 assert.equal(h.keys,1,'asks again at most once a second')
 h.tick(1100);h.d.take(h.h264(7))
 assert.equal(h.keys,2)
 h.d.take(h.h264(8,{idr:true}));h.d.take(encoded(9*3750,'delta',slice(1)))
 assert.deepEqual(h.frames(),[0,1,8,9])
 h.d.close()
})
test('a key frame that overtakes late frames starts at once and the old ones are dropped',()=>{
 const h=setup()
 h.d.take(h.h264(0,{idr:true}));h.d.take(h.h264(1))
 h.d.take(h.h264(3))
 h.d.take(encoded(5*3750,'delta',slice(1)))
 h.d.take(h.h264(4,{idr:true}))
 h.d.take(h.h264(2))
 h.d.take(encoded(6*3750,'delta',slice(2)))
 assert.deepEqual(h.frames(),[0,1,4,5,6])
 assert.equal(h.keys,0)
 h.d.close()
})
test('joining without a key frame asks for one and decodes nothing before it',()=>{
 const h=setup()
 for(const k of [4,5,6])h.d.take(h.h264(k))
 assert.deepEqual(h.frames(),[]);assert.equal(h.keys,1)
 assert.equal(h.reports[0].reason,'No key frame')
 h.d.take(h.h264(7,{idr:true}));h.d.take(encoded(8*3750,'delta',slice(1)))
 assert.deepEqual(h.frames(),[7,8])
})
test('frames nothing refers to share a number with the next one',()=>{
 const h=setup()
 h.d.take(h.h264(0,{idr:true}))
 h.d.take(h.h264(1,{num:1,ref:false}));h.d.take(h.h264(2,{num:1}));h.d.take(h.h264(3,{num:2,ref:false}))
 h.d.take(h.h264(4,{num:2}));h.d.take(h.h264(5,{num:3}))
 assert.deepEqual(h.frames(),[0,1,2,3,4,5])
})
test('a decoder error reports, asks for a key frame and resumes in a new decoder',()=>{
 for(const fault of ['async','sync']){
  const h=setup()
  h.d.take(h.h264(0,{idr:true}));h.d.take(h.h264(1))
  if(fault==='async')h.decoders[0].break()
  else h.decoders[0].refuse=true
  h.d.take(h.h264(2));h.d.take(h.h264(3))
  assert.equal(h.keys,1)
  assert.equal(h.reports.at(-1).reason,'Decoder error')
  h.d.take(h.h264(4,{idr:true}));h.d.take(encoded(5*3750,'delta',slice(1)))
  assert.deepEqual(h.frames(),[0,1,4,5])
  assert.equal(h.decoders.length,2);assert.equal(h.decoders[0].state,'closed')
 }
})
test('a decoder that keeps failing rests longer and longer and hardly asks for key frames',()=>{
 const h=setup()
 for(let k=0;k<1200;k++){
  h.tick(1500)
  h.d.take(h.h264(k,{idr:true}))
  if(h.decoders.at(-1).state!=='closed')h.decoders.at(-1).break()
  if(k===20)assert.ok(h.keys<=4&&h.decoders.length<=5)
 }
 assert.deepEqual(h.reports.filter(r=>r.restMs).slice(0,6).map(r=>r.restMs/1000),[30,60,120,240,240,240])
 assert.ok(h.keys<=22,h.keys+' requests in 30 minutes');assert.ok(!h.d.off)
})
// Every frame of a link that loses one now and then. A key frame comes when asked for.
function link(h,{fps=24,seconds,lose=()=>false}){
 let num=0,asked=h.keys,k=link.k??=0
 for(const end=k+seconds*fps;k<end;k++){
  h.tick(1000/fps)
  const key=k===0||h.keys>asked;asked=h.keys
  if(key)num=0
  if(!lose(k))h.d.take(encoded(3750*k,key?'key':'delta',key?[...sps(),...slice(0,{idr:true})]:slice(num)))
  num++
 }
 link.k=k
}
test('early video comes back by itself after a bad spell, and a good minute makes the next wait short again',t=>{
 t.mock.timers.enable({apis:['setTimeout']});link.k=undefined
 const h=setup(),tick=h.tick,bad=k=>k%72===71
 h.tick=ms=>{tick(ms);t.mock.timers.tick(ms)}
 link(h,{seconds:20});assert.equal(h.keys,0)
 link(h,{seconds:60,lose:bad});assert.ok(h.d.counts.rests>=1);assert.ok(!h.d.off)
 const before=h.seen.length
 link(h,{seconds:65});assert.ok(h.seen.length>before+24*3,'no early frames after the spell')
 link(h,{seconds:70});assert.equal(h.d.tries,0)
 link(h,{seconds:30,lose:bad});assert.equal(h.reports.findLast(r=>r.restMs).restMs,30000)
 h.d.close()
})
test('nothing is decoded or asked for while resting',t=>{
 t.mock.timers.enable({apis:['setTimeout']});link.k=undefined
 const h=setup(),tick=h.tick
 h.tick=ms=>{tick(ms);t.mock.timers.tick(ms)}
 link(h,{seconds:25,lose:k=>k%48===47})
 const {rests}=h.d.counts,keys=h.keys,seen=h.seen.length
 assert.equal(rests,1);link(h,{seconds:10});assert.equal(h.keys,keys);assert.equal(h.seen.length,seen)
 h.d.close()
})
test('a frame Chrome hands over twice is decoded once and is not mistaken for a gap',()=>{
 const h=setup()
 for(const f of [h.h264(0,{idr:true}),h.h264(1),h.h264(0,{idr:true}),h.h264(1),h.h264(2)])h.d.take(f)
 assert.deepEqual(h.frames(),[0,1,2])
 const v=setup(),vp8=(k,type='delta')=>encoded(3750*k,type,[1,2,3],'video/VP8')
 for(const f of [vp8(0,'key'),vp8(1),vp8(2),vp8(1),vp8(2),vp8(3)])v.d.take(f)
 assert.deepEqual(v.frames(),[0,1,2,3])
 for(const x of [h,v]){assert.equal(x.keys,0);assert.deepEqual(x.reports,[]);assert.equal(x.d.counts.skipped,0);assert.equal(x.d.counts.repeated,2)}
})
test('an encoder whose numbers make no sense is left alone instead of asking for key frames all the time',async()=>{
 const h=setup({patience:1})
 for(let k=0;k<60;k+=3){
  h.tick(1200)
  h.d.take(h.h264(k,{idr:true}));h.d.take(h.h264(k+1,{num:9}))
  await wait(3)
 }
 assert.deepEqual(h.reports.at(-1),{reason:'Missing frame',restMs:30000})
 assert.ok(h.keys<=4,h.keys+' requests')
 // Trouble far apart is only bad luck.
 const g=setup({patience:1})
 let k=0
 for(let n=0;n<12;n++){
  g.tick(1200);g.d.take(encoded(3750*k++,'key',[...sps(),...slice(0,{idr:true})]))
  for(let i=1;i<=250;i++)g.d.take(encoded(3750*k++,'delta',slice(i)))
  k++;g.d.take(encoded(3750*k++,'delta',slice(252)))
  await wait(3)
 }
 assert.equal(g.keys,12);assert.equal(g.d.counts.rests,0)
})
test('a new size or profile configures the decoder again and keeps order',()=>{
 const h=setup()
 h.d.take(h.h264(0,{idr:true}))
 h.d.take(encoded(3750,'key',[...sps({profile:77,flags:0,level:32}),...slice(0,{idr:true})]))
 h.d.take(encoded(7500,'key',[...sps({profile:77,flags:0,level:32}),...slice(0,{idr:true})],'video/H264',[1280,720]))
 assert.deepEqual(h.decoders[0].configs.map(c=>c.codec),['avc1.42e01f','avc1.4d0020','avc1.4d0020'])
 assert.deepEqual(h.frames(),[0,1,2])
})
test('VP8 has no frame numbers, so a late frame ends the run until the next key frame',()=>{
 const h=setup(),vp8=(k,type='delta')=>encoded(3750*k,type,[1,2,3],'video/VP8')
 h.d.take(vp8(0,'key'))
 for(const k of [1,2,4,3,5])h.d.take(vp8(k))
 assert.deepEqual(h.frames(),[0,1,2,4])
 assert.equal(h.keys,1);assert.equal(h.reports.at(-1).reason,'Missing frame')
 h.d.take(vp8(6,'key'));h.d.take(vp8(7))
 assert.deepEqual(h.frames(),[0,1,2,4,6,7])
 assert.equal(h.decoders[0].configs[0].codec,'vp8')
})
test('order survives the 32-bit RTP wrap',()=>{
 const h=setup(),from=2**32-5000
 h.d.take(encoded(from,'key',[...sps(),...slice(0,{idr:true})]))
 h.d.take(encoded(from+7500,'delta',slice(2)))
 h.d.take(encoded(from+3750,'delta',slice(1)))
 assert.deepEqual(h.seen,[from,from+3750,(from+7500)%2**32])
 h.d.close()
})
test('other codecs and a browser without a decoder are reported once',()=>{
 const h=setup()
 for(let k=0;k<3;k++)h.d.take(encoded(k,'key',[1],'video/VP9'))
 assert.deepEqual(h.reports,[{reason:'Codec VP9',off:true}]);assert.equal(h.keys,0)
 const none=setup({Decoder:undefined})
 none.d.take(none.h264(0,{idr:true}))
 assert.deepEqual(none.reports,[{reason:'No video decoder',off:true}])
})

test('the worker passes every original through untouched, in order, whatever the decoder does',async()=>{
 const posts=[],written=[],asked=[]
 const old=['self','VideoDecoder','EncodedVideoChunk'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)])
 let made=0
 try{
  Object.defineProperty(globalThis,'self',{configurable:true,value:{postMessage:(m,t)=>posts.push([m,t])}})
  globalThis.EncodedVideoChunk=class{constructor(x){Object.assign(this,x)}}
  globalThis.VideoDecoder=class{
   constructor(c){Object.assign(this,c);this.state='unconfigured';made++}
   configure(){this.state='configured'}
   decode(c){if(made===1&&c.timestamp>2000)throw Error('bad data');this.output({timestamp:c.timestamp,close(){}})}
   close(){this.state='closed'}
  }
  await import('../early-worker.js')
  const frames=[0,1,2,3,4].map(k=>encoded(3750*k,k%4?'delta':'key',k%4?slice(k):[...sps(),...slice(0,{idr:true})]))
  await globalThis.self.onrtctransform({transformer:{
   readable:new ReadableStream({start(c){frames.forEach(f=>c.enqueue(f));c.close()}}),
   writable:new WritableStream({write(f){written.push(f)}}),
   sendKeyFrameRequest:async()=>{asked.push(1)}
  }})
  await wait(0)
  assert.equal(written.length,5);assert(written.every((f,i)=>f===frames[i]&&f.data.byteLength>0))
  assert.equal(posts[0][0].type,'ready')
  const out=posts.filter(p=>p[0].type==='frame')
  assert.deepEqual(out.map(p=>p[0].rtpTimestamp),[0,3750,15000])
  assert(out.every(([m,t])=>t[0]===m.frame&&m.receiveMs>=performance.timeOrigin&&m.decodeMs>=0))
  assert.deepEqual(posts.filter(p=>p[0].type==='report').map(p=>p[0].reason),['Decoder error'])
  assert.equal(asked.length,1)
 }finally{for(const [k,d] of old)d?Object.defineProperty(globalThis,k,d):delete globalThis[k]}
})
