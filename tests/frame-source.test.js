import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {PoseEngine} from '../pose-engine.js'

// Mock the two delivery paths with explicit clocks. No browser, real track or
// network is touched, and late completions can be delivered deterministically.
const code=readFileSync(new URL('../frame-source.js',import.meta.url),'utf8')
 .replace('export class FrameSource','class FrameSource')+'\nFrameSource'
const turn=()=>new Promise(resolve=>setImmediate(resolve))
function image(timestamp,props={}){
 return {timestamp,displayWidth:720,displayHeight:1280,closed:0,
   close(){this.closed++},...props}
}
function setup({processor=true,rvfc=true,globals={},...args}={}){
 let i=0,now=42,ready,fail
 const requests=new Map(),timers=new Map()
 const calls={frames:[],errors:[],cancel:0,release:0,stops:0,allocated:[],draws:[]}
 const reader={
   read(){return new Promise((r,f)=>{ready=r;fail=f})},
   cancel(){calls.cancel++},releaseLock(){calls.release++}
 }
 const track={readyState:'live',stop(){calls.stops++}}
 const add=cb=>{requests.set(++i,cb);return i}
 const video={readyState:4,currentTime:0,videoWidth:720,videoHeight:1280}
 if(rvfc)Object.assign(video,{requestVideoFrameCallback:add,cancelVideoFrameCallback:id=>requests.delete(id)})
 class Canvas{
   constructor(w,h){this.width=w;this.height=h}
   getContext(){return {drawImage:(...a)=>calls.draws.push(a)}}
   transferToImageBitmap(){return image(undefined,{width:this.width,height:this.height})}
 }
 class Frame {
   constructor(v,{timestamp}){
    const sample=image(timestamp,{displayWidth:v.videoWidth,displayHeight:v.videoHeight})
    calls.allocated.push(sample)
    return sample
   }
 }
 class Processor{
   constructor(opts){
    calls.options=opts
    this.readable={getReader:()=>reader}
   }
 }
 const Source=runInNewContext(code,{performance:{now:()=>now},requestAnimationFrame:add,
   cancelAnimationFrame:id=>requests.delete(id),setTimeout(fn,delay){timers.set(++i,{fn,delay});return i},
   clearTimeout:id=>timers.delete(id),VideoFrame:Frame,OffscreenCanvas:Canvas,
   MediaStreamTrackProcessor:processor?Processor:undefined,...globals})
 const src=new Source({track,video,onFrame:(frame,meta)=>calls.frames.push({frame,meta}),
   onError:error=>calls.errors.push(error),...args})
 src.start()
 return {track,video,src,calls,requests,timers,
  async push(value){ready({value});await turn()},
  async reject(){fail(new Error('processor rejected'));await turn()},
  callback(meta){const [k,cb]=requests.entries().next().value;requests.delete(k);cb(now,meta)},
  fire(){const [k,{fn,delay}]=timers.entries().next().value;timers.delete(k);now+=delay;fn()},
  advance(dt){now+=dt}
 }
}

test('processor passes through VideoFrames once with track media timestamps and no invented capture time',async()=>{
 const m=setup(),first=image(98765432,{metadata:()=>({rtpTimestamp:0})})
 assert.equal(m.src.start(),m.src)
 assert.equal(m.calls.options.track,m.track)
 assert.equal(m.calls.options.maxBufferSize,1)
 await m.push(first)
 const {frame,meta}=m.calls.frames[0]
 assert.equal(frame,first)
 assert.equal(frame.closed,0)
 assert.equal(meta.rtpTimestamp,0)
 assert.equal(meta.mediaMs,98765.432)
 assert.equal(meta.captureMs,null)
 assert.equal(meta.callbackMs,42)
 assert.equal(meta.presented,null)
 assert.equal(meta.source,'processor')
 assert.equal(meta.w,720)
 assert.equal(meta.h,1280)
 for(const t of [98765432,98764000]){
  const stale=image(t)
  await m.push(stale)
  assert.equal(stale.closed,1)
 }
 await m.push(image(98782000))
 assert.equal(m.calls.frames.length,2)
 assert.equal(m.src.dropped,2)
 m.src.close();m.src.close()
 const late=image(98800000)
 await m.push(late)
 assert.equal(late.closed,1)
 assert.equal(m.calls.cancel,1)
 assert.equal(m.calls.release,1)
 assert.equal(m.calls.stops,0)
 assert.equal(m.timers.size,0)
})

test('compositor preserves the browser clock, RTP, presentation counter and decode timings',()=>{
 const m=setup({preferProcessor:false})
 m.callback({mediaTime:100.25,captureTime:0,receiveTime:18,processingDuration:.003,
   presentedFrames:7,rtpTimestamp:123456})
 const {frame,meta}=m.calls.frames[0]
 assert.equal(frame.timestamp,100250000)
 assert.equal(meta.source,'rvfc')
 assert.equal(meta.mediaMs,100250)
 assert.equal(meta.callbackMs,42)
 assert.equal(meta.captureMs,0)
 assert.equal(meta.rtpTimestamp,123456)
 assert.equal(meta.receiveMs,18)
 assert.equal(meta.presented,7)
 assert.equal(meta.decodeMs,3)
 m.callback({mediaTime:100.25})
 m.callback({mediaTime:100.24})
 assert.equal(m.calls.allocated.length,1)
 m.src.close()
 assert.equal(m.requests.size,0)
 assert.equal(m.timers.size,0)
})

test('an advancing RTP timestamp retains unique camera frames on a quantized video clock',()=>{
 const m=setup({preferProcessor:false})
 m.callback({mediaTime:1,rtpTimestamp:2**32-1500})
 m.callback({mediaTime:1,rtpTimestamp:0})
 m.callback({mediaTime:1,rtpTimestamp:0})
 m.callback({mediaTime:1,rtpTimestamp:2**32-1500})
 m.callback({mediaTime:1,rtpTimestamp:1500})
 m.callback({mediaTime:1.05,rtpTimestamp:3000})
 assert.equal(m.calls.frames.length,4)
 assert.equal(m.src.dropped,2)
 for(const [i,{meta}] of m.calls.frames.entries()){
  assert(Math.abs(meta.mediaMs-(1000+i*1000/60))<1e-6)
 }
 assert.equal(m.calls.frames.at(-1).meta.mediaShiftMs,0)
 m.src.close()
})

test('processor rotation and mismatched sensor aspect use the oriented video preview',async()=>{
 for(const transform of [{rotation:90},{rotation:180},{flip:true},{displayWidth:1280,displayHeight:720}]){
  const m=setup(),unsafe=image(0,transform)
  await m.push(unsafe)
  assert.equal(unsafe.closed,1)
  assert.equal(m.calls.frames.length,0)
  assert.equal(m.src.turned,true)
  m.callback({mediaTime:.1})
  assert.equal(m.src.turned,false)
  assert.equal(m.calls.frames[0].meta.source,'rvfc')
  assert.equal(m.calls.frames[0].meta.w,720)
  assert.equal(m.calls.frames[0].meta.h,1280)
  m.src.close()
 }
})

test('a rotated compositor frame uses upright video pixels and closes the unrotated handle',()=>{
 const unsafe=image(0,{rotation:90})
 const m=setup({processor:false,globals:{VideoFrame:class{constructor(){return unsafe}}}})
 m.callback({mediaTime:.1})
 assert.equal(unsafe.closed,1)
 assert.equal(m.calls.draws[0][0],m.video)
 assert.equal(m.src.turned,true)
 assert.equal(m.calls.frames[0].frame.width,720)
 assert.equal(m.calls.frames[0].frame.height,1280)
 m.src.close()
})

test('optional downscale preserves aspect, source dimensions and ownership',async()=>{
 const m=setup({maxSide:640}),sample=image(9876)
 await m.push(sample)
 const {frame,meta}=m.calls.frames[0]
 assert.equal(sample.closed,1)
 assert.equal(frame.closed,0)
 assert.equal(meta.w,720);assert.equal(meta.h,1280)
 assert.equal(meta.imageW,360);assert.equal(meta.imageH,640)
 assert.deepEqual(m.calls.draws[0],[sample,0,0,360,640])
 m.src.close()
})

test('stalled callbacks change clocks without replaying old frames or leaking callbacks',async()=>{
 const m=setup()
 await m.push(image(1_234_567_000))
 m.fire()
 assert.equal(m.src.source,'rvfc')
 assert.equal(m.calls.release,1)
 const old=m.requests.values().next().value
 m.callback({mediaTime:.2})
 assert.equal(m.calls.frames[1].meta.mediaMs,1235067)
 m.callback({mediaTime:.240})
 assert.equal(m.calls.frames[2].meta.mediaMs,1235107)
 m.fire()
 assert.equal(m.src.source,'raf')
 old(0,{mediaTime:.3})
 assert.equal(m.requests.size,1)
 m.video.getVideoPlaybackQuality=()=>({totalVideoFrames:16})
 m.video.currentTime=.32
 m.callback()
 m.video.currentTime=.34
 m.callback()
 assert.equal(m.calls.frames.length,4)
 const last=m.calls.frames.at(-1).meta
 assert.equal(last.source,'raf')
 assert(last.mediaMs>1235107)
 assert.equal(last.captureMs,null)
 m.src.close()
 assert.equal(m.requests.size,0)
})

test('a source that starts on a stalled video does not pass off the standing picture as a new one',()=>{
 let shown=40
 const m=setup({processor:false,video:{readyState:4,currentTime:3,videoWidth:720,videoHeight:1280,
  requestVideoFrameCallback:()=>0,cancelVideoFrameCallback(){},getVideoPlaybackQuality:()=>({totalVideoFrames:shown})}})
 m.fire()
 assert.equal(m.src.source,'raf')
 m.callback();m.callback()
 assert.equal(m.calls.frames.length,0)
 ++shown;m.callback()
 assert.equal(m.calls.frames.length,1)
 m.src.close()
})

test('processor error falls back to unique video frames when RVFC is unavailable',async()=>{
 const m=setup({rvfc:false})
 await m.reject()
 m.callback()
 m.callback()
 m.video.currentTime=.01
 m.callback()
 assert.equal(m.calls.frames.length,2)
 assert.equal(m.calls.frames[0].meta.mediaMs,0)
 assert.equal(m.calls.frames[0].meta.source,'raf')
 assert.equal(m.calls.errors.length,0)
 m.src.close()
})

test('asynchronous conversion is bounded, and a late bitmap after shutdown is closed',async()=>{
 let resolve
 const m=setup({globals:{OffscreenCanvas:undefined,
   createImageBitmap:()=>new Promise(r=>{resolve=r})},maxSide:640})
 const first=image(25000),second=image(50000)
 await m.push(first);await m.push(second)
 assert.equal(second.closed,1)
 assert.equal(m.src.dropped,1)
 m.src.close()
 const bitmap=image(0)
 resolve(bitmap)
 await turn()
 assert.equal(bitmap.closed,1)
 assert.equal(first.closed,1)
 assert.equal(m.calls.frames.length,0)
})

test('a hung bitmap conversion cannot block a newer delivery path',async()=>{
 const pending=[]
 const m=setup({globals:{OffscreenCanvas:undefined,
  createImageBitmap:()=>new Promise(resolve=>pending.push(resolve))},maxSide:640})
 const starter=image(25000)
 await m.push(starter)
 m.fire()
 assert.equal(m.src.source,'rvfc')
 assert.equal(starter.closed,1)
 m.callback({mediaTime:.6})
 assert.equal(pending.length,2)
 const late=image(25000)
 pending[0](late)
 await turn()
 assert.equal(late.closed,1)
 assert.equal(starter.closed,1)
 assert.equal(m.calls.frames.length,0)
 const fresh=image(600000)
 pending[1](fresh)
 await turn()
 assert.equal(m.calls.frames[0].frame,fresh)
 m.src.close()
})

test('isolated compositor timing glitches cannot fabricate capture times or extra packets',()=>{
 const m=setup({processor:false})
 m.video.currentTime=null
 m.callback({mediaTime:NaN})
 m.callback({mediaTime:0,captureTime:NaN,receiveTime:Infinity,rtpTimestamp:null})
 m.callback({mediaTime:0})
 const sample=m.calls.frames[0]
 assert.equal(m.calls.frames.length,1)
 assert.equal(sample.meta.mediaMs,0)
 assert.equal(sample.meta.captureMs,null)
 assert.equal(sample.meta.rtpTimestamp,null)
 assert.equal(sample.meta.receiveMs,null)
 m.src.close()
})

test('failed handlers close unsent frames and report the error once',async()=>{
 const m=setup({onFrame(){throw Error('transfer failed')}})
 const sample=image(20000)
 await m.push(sample)
 assert.equal(m.calls.errors.length,1)
 assert.equal(sample.closed,1)
 assert.equal(m.calls.stops,0)
 assert.equal(m.timers.size,0)
 assert.equal(m.src.closed,true)
})

test('repeatedly unavailable frames end processing without stopping the camera or recorder',()=>{
 const m=setup({processor:false,rvfc:false})
 m.video.readyState=0
 m.callback()
 m.fire()
 assert.equal(m.calls.errors.length,1)
 assert.equal(m.requests.size,0)
 assert.equal(m.timers.size,0)
 assert.equal(m.calls.stops,0)
})

test('a simulated 60 Hz source feeding a 20 Hz worker never falls behind the latest sample',async()=>{
 let active=null
 const results=[]
 const worker={
  postMessage(m){
   if(m.type==='init'){this.onmessage({data:{type:'ready'}});return}
   assert.equal(active,null)
   active=m
  },
  finish(){
   const {id,image}=active
   image.close()
   active=null
   this.onmessage({data:{type:'result',id,p:null,world:null,ms:50}})
  },
  terminate(){}
 }
 const engine=new PoseEngine({workerFactory:()=>worker,onResult:r=>results.push(r.meta)})
 await engine.start()
 const m=setup({processor:false,onFrame:(sample,meta)=>engine.submit(sample,meta)})
 try{
  for(let n=0;n<=180;n++){
   m.callback({mediaTime:n/60,presentedFrames:n+1,captureTime:n*1000/60})
   if(n>0&&n%3===0){
    worker.finish()
    assert.equal(active.mediaMs,n/60*1000)
   }
   m.advance(1000/60)
  }
  worker.finish()
  assert.equal(m.src.dropped,0)
  assert.equal(engine.dropped,120)
  assert.equal(results.length,61)
  assert(results.every((sample,i)=>sample.presented===3*i+1))
  assert(m.calls.allocated.every(frame=>frame.closed===1))
 }finally{
  m.src.close()
  engine.close()
 }
})
test('a silent link keeps its path and its dates, and still gives up after a second and a half',async()=>{
 const count={totalVideoFrames:100},m=setup();m.video.getVideoPlaybackQuality=()=>count
 await m.push(image(1000000));count.totalVideoFrames+=2
 let waited=0
 const fire=()=>{const [{delay}]=m.timers.values();waited+=delay;m.fire()}
 fire();fire();assert.equal(m.src.source,'processor');assert.equal(m.calls.cancel,0)
 await m.push(image(2000000));assert.equal(m.calls.frames.at(-1).meta.source,'processor')
 waited=0;while(!m.calls.errors.length)fire()
 assert.equal(m.src.last.source,'processor');assert.equal(waited,1500)
 assert.match(m.calls.errors[0].message,/No new camera frames/)
})
test('when pictures go on arriving and only the processor stops, the other path takes over at once',async()=>{
 const count={totalVideoFrames:100},m=setup();m.video.getVideoPlaybackQuality=()=>count
 await m.push(image(1000000));count.totalVideoFrames+=11;m.fire()
 assert.equal(m.src.source,'rvfc')
})
