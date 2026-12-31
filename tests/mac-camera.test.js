import test from 'node:test'
import assert from 'node:assert/strict'
import {MacCamera} from '../mac.js'
import {FrameSource} from '../frame-source.js'

// The real camera owner and frame source on a clock that the test moves. Each
// opened camera gives 25 pictures a second until the test silences it.
const settle=()=>new Promise(setImmediate)
function world(t){
 let at=1000,id=0
 const due=new Map(),listeners=new Map(),cameras=[],engines=[],clips=[],frames=[],said=[],stops=[],asked=[]
 const w={cameras,engines,clips,frames,said,stops,asked,hidden:false,open:()=>'pictures',devices:['his']}
 const real={}
 const put=(k,v)=>{real[k]=Object.getOwnPropertyDescriptor(globalThis,k);Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true})}
 const later=(f,ms)=>{due.set(++id,{f,at:at+ms});return id}
 const on=(type,f)=>{if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(f)},off=(type,f)=>listeners.get(type)?.delete(f)
 const target={addEventListener:on,removeEventListener:off}
 class Video{
  constructor(){this.readyState=0;this.videoWidth=720;this.videoHeight=1280;this.count=0;this.currentTime=0;this.waiting=[];this.requests=new Map()}
  play(){return this.count?Promise.resolve():new Promise(r=>this.waiting.push(r))}
  pause(){this.paused=true}
  requestVideoFrameCallback(f){this.requests.set(++id,f);return id}
  cancelVideoFrameCallback(k){this.requests.delete(k)}
  getVideoPlaybackQuality(){return {totalVideoFrames:this.count}}
  picture(){
   if(w.stuck)return
   this.readyState=4;++this.count;this.currentTime+=.04
   for(const r of this.waiting.splice(0))r()
   if(w.hidden)return
   const asked=[...this.requests];this.requests.clear()
   for(const [,f] of asked)f(at,{mediaTime:this.currentTime,presentedFrames:this.count})
  }
 }
 put('performance',{now:()=>at});put('setTimeout',later);put('clearTimeout',k=>due.delete(k))
 put('requestAnimationFrame',f=>{const tick=()=>w.hidden?later(tick,100):f(at);return later(tick,16)});put('cancelAnimationFrame',k=>due.delete(k))
 put('document',{createElement:()=>w.video=new Video(),get hidden(){return w.hidden},...target})
 put('window',{isSecureContext:true,...target});put('Worker',class{})
 put('VideoFrame',class{constructor(v){this.displayWidth=v.videoWidth;this.displayHeight=v.videoHeight}close(){}})
 put('navigator',{mediaDevices:{...target,enumerateDevices:async()=>w.devices.map(deviceId=>({kind:'videoinput',deviceId,label:''})),getUserMedia:q=>new Promise((yes,no)=>{
  const {exact,ideal}=q.video.deviceId||{},id=exact??(w.devices.includes(ideal)?ideal:w.devices[0])
  const how=w.devices.includes(id)?w.open(at):exact?'OverconstrainedError':'NotFoundError';asked.push(at)
  if(how==='hangs'){w.answer=()=>yes(stream(id));return}
  if(how!=='pictures'&&how!=='mute')return no(Object.assign(Error(how),{name:how}))
  yes(stream(id,how==='mute'))
 })}})
 function stream(deviceId,mute=false){
  const track={kind:'video',readyState:'live',getSettings:()=>({frameRate:30,deviceId}),stop(){this.readyState='ended'}}
  const s={track,quiet:mute,given:0,getTracks:()=>[track],getVideoTracks:()=>[track]}
  cameras.push(s);return s
 }
 class Engine{
  constructor(a){Object.assign(this,a);engines.push(this)}
  async start(){if(w.slowEngine)await w.slowEngine;this.onReady('GPU')}
  submit(image,meta){image.close();if(!this.broken)this.onResult({meta,p:[[.5,.5,0,1]],world:null,ms:7,delegate:'GPU',dropped:0})}
  close(){this.closed=true}
 }
 class Recorder{
  constructor(a){Object.assign(this,a,{status:'Off',error:'',clipId:clips.length+1});clips.push(this)}
  start(s){this.stream=s;this.status='REC';this.startedMs=at;this.from=s.given}
  async stop(){
   if(this.status!=='REC')return
   if(this.stream.given>this.from)this.status='Saved'
   else{this.status='Error';this.onStatus('Error','Video save failed. No video arrived.')}
  }
 }
 w.mac=new MacCamera({tracker:async()=>({PoseEngine:Engine,FrameSource}),recorder:async()=>Recorder})
 w.inlined=0;w.mac.inline=async()=>{++w.inlined;return true}
 w.start=async()=>{
  const p=w.mac.start({roundId:'r1',onFrame:m=>frames.push({...m,at}),onStatus:s=>said.push(s),onStop:s=>stops.push(s)})
  await w.pass(200);return p
 }
 w.pass=async ms=>{
  for(const end=at+ms;at<end;){
   at+=20
   for(const [k,d] of [...due])if(d.at<=at&&due.delete(k))d.f()
   await settle()
   if(at%40===0)for(const c of cameras){const v=w.mac.run&&videoOf(c);if(v&&c.track.readyState==='live'&&!c.quiet){v.picture();++c.given}}
   await settle()
  }
 }
 const videos=new Map(),create=globalThis.document.createElement
 globalThis.document.createElement=()=>{const v=create();let s=null;Object.defineProperty(v,'srcObject',{get:()=>s,set:x=>{s=x;if(x)videos.set(x,v)}});return v}
 const videoOf=c=>{const v=videos.get(c);return v?.srcObject===c?v:null}
 w.fire=type=>{for(const f of [...listeners.get(type)||[]])f({type})}
 w.count=()=>frames.length
 w.now=()=>at
 w.words=()=>{const c=w.mac.trouble;return c&&c.name+' / '+c.message}
 t.after(async()=>{void w.mac.stop();for(const [k,d] of Object.entries(real))d?Object.defineProperty(globalThis,k,d):delete globalThis[k]})
 return w
}
const last=w=>w.cameras.at(-1)

test('an ordinary round opens the camera once and says nothing',async t=>{
 const w=world(t);assert.equal(await w.start(),true)
 await w.pass(5000)
 assert.equal(w.asked.length,1);assert.equal(w.words(),null);assert.equal(w.clips.length,1);assert.ok(w.count()>100)
 assert.ok(w.frames.every(f=>f.pathId===undefined))
})
test('a camera that goes quiet is opened again, not handed to another tracker',async t=>{
 const w=world(t);await w.start();await w.pass(3000)
 const before=w.count(),old=last(w)
 old.quiet=true;await w.pass(600)
 assert.match(w.words(),/^Camera stopped/)
 await w.pass(3400)
 assert.equal(w.asked.length,2);assert.equal(old.track.readyState,'ended','the silent session is closed first')
 assert.ok(w.count()>before+20);assert.equal(w.words(),null)
 assert.equal(w.inlined,0);assert.deepEqual(w.stops,[]);assert.equal(w.engines.length,1)
})
test('the round keeps one clock and one stream, and its second clip belongs to it',async t=>{
 const w=world(t);await w.start();await w.pass(3000)
 last(w).quiet=true;await w.pass(4000)
 const f=w.frames,k=f.findIndex(x=>x.pathId)
 assert.ok(k>0);assert.equal(new Set(f.map(x=>x.streamId)).size,1)
 assert.ok(f.every((x,i)=>!i||x.mediaMs>f[i-1].mediaMs&&x.seq>f[i-1].seq))
 const wall=f[k].at-f[k-1].at,media=f[k].mediaMs-f[k-1].mediaMs
 assert.ok(Math.abs(wall-media)<60,wall+' '+media)
 assert.deepEqual(w.clips.map(c=>[c.roundId,c.status]),[['r1','Saved'],['r1','REC']])
 assert.equal(w.clips[1].stream,last(w));assert.equal(f.at(-1).clipId,2)
})
test('the page hears that recording stopped with the camera and goes on with it',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 let back=false;w.open=()=>back?'pictures':'NotReadableError'
 last(w).quiet=true;await w.pass(2500)
 assert.equal(w.said.at(-1),'Camera stopped');assert.equal(w.mac.recording,'Saved')
 back=true;await w.pass(4000)
 assert.equal(w.said.at(-1),'Camera on');assert.equal(w.mac.recording,'REC')
})
test('a camera that comes back by itself is not opened again',async t=>{
 const w=world(t);await w.start();await w.pass(3000)
 last(w).quiet=true;await w.pass(1400);last(w).quiet=false;const n=w.count();await w.pass(2500)
 assert.equal(w.asked.length,1);assert.equal(w.clips.length,1);assert.ok(w.count()>n+20);assert.equal(w.words(),null);assert.equal(w.inlined,0)
})
test('a camera that is unplugged and plugged in again goes on with the same round',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 let plugged=false;w.open=()=>plugged?'pictures':'NotFoundError'
 last(w).track.readyState='ended';last(w).track.onended();await w.pass(1000)
 assert.equal(w.words(),'No camera found / Connect it again')
 plugged=true;w.fire('devicechange');await w.pass(600)
 assert.equal(w.words(),null);assert.deepEqual(w.stops,[]);assert.equal(w.clips.length,2)
})
test('a camera that is never answered again ends in words that say what to do, and a click brings it back',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;w.open=()=>'mute';await w.pass(170000)
 assert.equal(w.words(),'Camera stopped / Check it, then click')
 assert.ok(w.asked.length>=5&&w.asked.length<=7);assert.deepEqual(w.stops,[])
 assert.ok(w.cameras.every(c=>c.track.readyState==='ended'),'no camera without pictures is left on')
 w.open=()=>'pictures';w.fire('pointerdown');const n=w.count();await w.pass(1000)
 assert.ok(w.count()>n+10);assert.equal(w.words(),null)
})
test('a request that hangs is used when it is answered late, and a spare camera is closed',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;w.open=()=>'hangs';await w.pass(11000)
 w.answer();await w.pass(1000)
 assert.equal(w.words(),null);assert.equal(w.cameras.filter(c=>c.track.readyState==='live').length,1)
})
test('leaving while the camera is being opened leaves no camera on',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;w.open=()=>'hangs';await w.pass(2500)
 void w.mac.stop();w.answer();await w.pass(500)
 assert.ok(w.cameras.every(c=>c.track.readyState==='ended'));assert.equal(w.mac.trouble,null)
})
test('a camera that still counts pictures but shows none is opened again',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 const track=last(w).track;let n=0
 Object.defineProperty(track,'stats',{get:()=>({deliveredFrames:++n*3})})
 w.stuck=true;await w.pass(1200);assert.equal(w.asked.length,1)
 const open=navigator.mediaDevices.getUserMedia
 navigator.mediaDevices.getUserMedia=q=>{w.stuck=false;return open(q)}
 await w.pass(6000)
 assert.equal(w.asked.length,2);assert.equal(track.readyState,'ended');assert.equal(w.words(),null)
})
test('two late answers leave one camera on',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 const answers=[];last(w).quiet=true;w.open=()=>'hangs'
 for(let i=0;i<2;i++){while(w.asked.length<2+i)await w.pass(100);answers.push(w.answer)}
 answers[0]();await w.pass(1000);answers[1]();await w.pass(1000)
 assert.equal(w.words(),null);assert.equal(w.cameras.filter(c=>c.track.readyState==='live').length,1)
})
test('pictures that are only counted for another moment do not put the blame on the tracker',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 const c=last(w),until=w.now()+700;let n=0
 Object.defineProperty(c.track,'stats',{get:()=>({deliveredFrames:w.now()<until?++n:n})})
 c.quiet=true;const seen=new Set()
 for(let i=0;i<15;i++){await w.pass(100);seen.add(w.words())}
 assert.deepEqual([...seen].filter(s=>s?.startsWith('Tracking')),[]);assert.match(w.words(),/^Camera stopped/)
})
test('a tracker that failed is replaced and the camera stays open',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 w.engines[0].broken=true;await w.pass(600)
 assert.equal(w.words(),'One moment / ')
 await w.pass(1000)
 assert.equal(w.words(),'Tracking stopped / Restarting it…')
 w.engines[0].onError('Pose inference timed out.');await w.pass(200)
 assert.equal(w.inlined,1);assert.equal(w.asked.length,1);assert.equal(w.clips.length,1)
 assert.match(w.said.at(-1),/compatibility/)
})
test('the tracker in the page notices a quiet camera too, and goes on after it',async t=>{
 const w=world(t)
 w.mac.inline=async r=>{
  r.model={detectForVideo:()=>({landmarks:[]}),close(){}};r.active=true;w.mac.feed(r);return true
 }
 await w.start();w.engines[0].onError('Pose inference timed out.');await w.pass(2000)
 assert.equal(w.frames.at(-1).pipeline,'mac-inline')
 last(w).quiet=true;await w.pass(4000);const n=w.count()
 assert.equal(w.asked.length,2);assert.equal(w.words(),null)
 await w.pass(1000);assert.ok(w.count()>n+10)
 assert.ok(w.frames.every((x,i)=>!i||x.mediaMs>w.frames[i-1].mediaMs))
})
test('another camera is never taken in place of his, and his own is found again',async t=>{
 const w=world(t);w.devices=['his','other'];await w.start();await w.pass(2000)
 w.devices=['other'];last(w).track.readyState='ended';last(w).track.onended();await w.pass(3000)
 assert.equal(w.words(),'Camera disconnected / Connect it again');assert.equal(w.cameras.length,1)
 await w.pass(60000);assert.equal(w.words(),'Camera disconnected / Connect it again');assert.equal(w.cameras.length,1)
 w.devices=['other','his'];w.fire('devicechange');const n=w.count();await w.pass(1000)
 assert.ok(w.count()>n+10);assert.equal(w.words(),null)
 assert.deepEqual(w.cameras.map(c=>c.track.getSettings().deviceId),['his','his'])
 assert.equal(new Set(w.frames.map(f=>f.streamId)).size,1);assert.deepEqual(w.stops,[])
})
test('headphones and a device list that changes with every try do not keep the search going',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 w.open=()=>{setTimeout(()=>w.fire('devicechange'),600);return 'NotReadableError'}
 last(w).quiet=true;await w.pass(60000)
 assert.ok(w.asked.length<=7,w.asked.length+' tries');assert.equal(w.words(),'Camera busy / Close other apps, click')
})
test('a hidden page does not lose its camera',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 w.hidden=true;await w.pass(9000)
 assert.equal(w.asked.length,1)
 w.hidden=false;w.fire('visibilitychange');const n=w.count();await w.pass(1000)
 assert.ok(w.count()>n+10);assert.equal(w.asked.length,1);assert.equal(w.clips.length,1);assert.equal(w.inlined,0)
})
test('a camera that opens but never shows a picture is tried again while the tracker loads',async t=>{
 const w=world(t);w.open=at=>at<9000?'mute':'pictures'
 const p=w.start();await w.pass(20200)
 assert.match(w.words(),/^Camera stopped/)
 await w.pass(4000);await p
 assert.ok(w.count()>20);assert.equal(w.words(),null);assert.deepEqual(w.stops,[])
})
test('the next round of a workout records under its own name after an interruption',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;await w.pass(4000)
 assert.equal(w.mac.nextClip('r2'),true);await w.pass(200)
 assert.deepEqual(w.clips.map(c=>c.roundId),['r1','r1','r2'])
})
// Each camera opened from now on gives its first picture only after `ms`.
function slow(w,ms){
 const get=navigator.mediaDevices.getUserMedia
 w.open=()=>'mute'
 navigator.mediaDevices.getUserMedia=async q=>{const s=await get(q);setTimeout(()=>{s.quiet=false},ms);return s}
}
test('a camera that needs fifteen seconds for its first picture is waited for',async t=>{
 const w=world(t);slow(w,15000)
 const p=w.start();await w.pass(17000)
 assert.equal(await p,true);assert.equal(w.asked.length,1);assert.ok(w.count()>20);assert.equal(w.words(),null)
 assert.ok(w.said.includes('Waiting for a picture…'))
})
test('a camera that needs fifteen seconds after a restart is waited for too',async t=>{
 const w=world(t);await w.start();await w.pass(3000)
 slow(w,15000);last(w).quiet=true;await w.pass(12000)
 assert.equal(w.words(),'Camera stopped / Check the camera')
 const n=w.count();await w.pass(7000)
 assert.equal(w.asked.length,2);assert.ok(w.count()>n+20);assert.equal(w.words(),null)
 assert.deepEqual(w.clips.map(c=>c.status),['Saved','REC'])
})
test('leaving turns off a reopened camera that has given no picture yet, at once',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;w.open=()=>'mute';await w.pass(3000)
 assert.equal(last(w).track.readyState,'live');assert.equal(w.cameras.length,2)
 void w.mac.stop();await w.pass(40)
 assert.ok(w.cameras.every(c=>c.track.readyState==='ended'))
})
test('a first camera without a picture leaves no empty clip and no word of a lost video',async t=>{
 const w=world(t);w.open=()=>w.asked.length?'pictures':'mute'
 const p=w.start();await w.pass(24000);await p
 assert.ok(w.count()>20);assert.deepEqual(w.clips.map(c=>c.status),['REC'])
 assert.deepEqual(w.said.filter(s=>/failed/.test(s)),[])
})
for(const itself of [false,true])test('a round that begins while the camera is silent is filmed from the first picture, '+(itself?'which comes by itself':'after a restart'),async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;await w.pass(1520);assert.equal(w.asked.length,1)
 w.mac.nextClip('r2');if(itself)last(w).quiet=false
 await w.pass(4000)
 assert.equal(w.asked.length,itself?1:2);assert.equal(w.words(),null)
 assert.deepEqual(w.clips.map(c=>[c.roundId,c.status]),[['r1','Saved'],['r2','REC']])
 assert.equal(w.mac.recording,'REC');assert.equal(w.frames.at(-1).clipId,2)
})
test('a reopened camera that is pulled out before its first picture does not hold up the search',async t=>{
 const w=world(t);await w.start();await w.pass(2000)
 last(w).quiet=true;w.open=()=>'mute';await w.pass(3000);assert.equal(w.cameras.length,2)
 w.devices=[];w.fire('devicechange');const {track}=last(w);track.readyState='ended';track.onended?.();await w.pass(2000)
 assert.match(w.words(),/Connect it again$/)
 w.devices=['his'];w.open=()=>'pictures';w.fire('devicechange');const n=w.count();await w.pass(1000)
 assert.ok(w.count()>n+10);assert.equal(w.words(),null)
})
