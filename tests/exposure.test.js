import test from 'node:test'
import assert from 'node:assert/strict'
import {Exposure} from '../exposure.js'
import {FakePixel} from './fake-pixel.js'

async function run(phone,seconds,e=new Exposure(phone.track)){
 const end=phone.now+seconds*1000
 while(phone.now<end){phone.now+=200;await e.tick(phone.now,phone.light(),phone.fps())}
 return e
}
const near=(a,b,part)=>assert.ok(Math.abs(a/b-1)<=part,a+' is not near '+b)
const longest=p=>Math.max(...p.calls.map(c=>c.exposureTime||0))

test('a dim room goes from 24 to 60 fps with the same brightness',async()=>{
 const p=new FakePixel({scene:.96}),before=p.light()
 assert.ok(p.fps()<26)
 const e=await run(p,6)
 assert.equal(p.fps(),60)
 near(p.light(),before,.1)
 assert.deepEqual([e.state().shutter,e.state().why],['manual',''])
 assert.ok(longest(p)<=1e4/60)
 near(e.state().autoFps,24,.05)
 assert.deepEqual([e.state().setTime,e.state().setIso],[p.state.time,p.state.iso])
})
test('every camera change stands alone and keeps the zoom',async()=>{
 const p=new FakePixel({scene:.7,zoom:{min:.67,max:8}})
 await run(p,8,new Exposure(p.track,{zoom:.67}))
 assert.ok(p.calls.length)
 for(const c of p.calls){assert.equal(c.zoom,.67);assert.deepEqual(Object.keys(c).sort(),['exposureMode','exposureTime','iso','zoom'])}
 assert.equal(p.state.zoom,.67)
})
test('steady light is left alone, a lamp switched on and off is followed',async()=>{
 const p=new FakePixel({scene:1}),e=await run(p,6),calls=p.calls.length
 await run(p,30,e)
 assert.equal(p.calls.length,calls)
 p.scene=6;await run(p,5,e);near(p.light(),142,.1);assert.equal(p.fps(),60)
 p.scene=.6;await run(p,5,e);near(p.light(),142,.1);assert.equal(p.fps(),60)
 assert.ok(longest(p)<=1e4/60)
})
test('waits for auto exposure to settle before copying its brightness',async()=>{
 const p=new FakePixel({scene:.96}),settled=p.light.bind(p)
 p.light=()=>settled()*(p.active().mode==='manual'?1:Math.min(1,.4+p.now/4500))
 await run(p,9)
 near(p.light(),142,.1);assert.equal(p.fps(),60)
})
test('sunlight shortens the exposure only once ISO has run out',async()=>{
 const p=new FakePixel({scene:200}),e=await run(p,8)
 near(p.light(),142,.1)
 assert.equal(p.state.iso,50);assert.ok(p.state.time<40)
 p.scene=20;await run(p,8,e)
 near(p.light(),142,.1);assert.equal(p.state.time,160);assert.ok(p.state.iso>50)
})
test('boxing does not make the picture pump',async()=>{
 const p=new FakePixel({scene:.8}),e=await run(p,6),calls=p.calls.length,still=p.light.bind(p)
 let n=0;p.light=()=>still()*(1+.045*Math.sin(n++/3))
 await run(p,60,e)
 assert.equal(p.calls.length,calls)
})
test('too dark at the ISO limit returns to auto and dims the picture only for brief, rarer tries',async()=>{
 const p=new FakePixel({scene:.4,iso:{min:50,max:1200}}),e=await run(p,9)
 assert.deepEqual([e.state().shutter,e.state().why],['auto','too dark'])
 assert.equal(p.calls.at(-1).exposureMode,'continuous')
 assert.deepEqual([e.state().setTime,e.state().setIso],[null,null])
 const tries=[];let dim=0,was='continuous'
 for(let i=0;i<6000;i++){
  await run(p,.2,e)
  const {mode}=p.active()
  if(mode==='manual'){if(was!=='manual')tries.push({at:p.now,dim:0});tries.at(-1).dim+=200;dim+=200}
  was=mode
 }
 const gaps=tries.slice(1).map((x,i)=>x.at-tries[i].at)
 assert.ok(tries.every(x=>x.dim<=2000),'a try dimmed the picture for '+Math.max(...tries.map(x=>x.dim))+' ms')
 assert.ok(gaps[0]>=20000&&gaps[1]>1.5*gaps[0],'tries do not thin out: '+gaps)
 assert.ok(gaps.at(-1)<=180000&&Math.abs(gaps.at(-1)-gaps.at(-2))<1000,'tries are not bounded: '+gaps)
 assert.ok(dim<.015*1200*1000,'dim for '+dim+' ms of 20 minutes')
 assert.equal(e.state().shutter,'auto')
})
test('a room too dark for auto as well keeps the brighter and faster manual picture',async()=>{
 const p=new FakePixel({scene:.06}),auto=p.light(),e=await run(p,60)
 assert.ok(auto<60&&p.light()>1.2*auto,p.light()+' against '+auto)
 assert.deepEqual([e.state().shutter,p.fps()],['manual',60])
 assert.equal(p.calls.filter(c=>c.exposureMode==='continuous').length,0)
 near(e.state().autoLight,auto,.02)
})
test('a phone tried out in the shade is judged again once it lies in the room',async()=>{
 const p=new FakePixel({scene:.1,iso:{min:50,max:1200}}),e=new Exposure(p.track)
 while(!p.calls.length)await run(p,.2,e)
 await run(p,.6,e)
 p.scene=.35;await run(p,9,e)
 assert.deepEqual([e.state().shutter,e.state().why],['auto','too dark'])
 assert.ok(p.light()>100)
})
test('long shadows never leave the camera on auto for good',async()=>{
 const p=new FakePixel({scene:1}),e=await run(p,6)
 for(let i=0;i<4;i++){
  p.scene=.05;await run(p,10,e)
  p.scene=1;await run(p,8,e)
  assert.equal(p.fps(),60);near(p.light(),142,.1)
 }
})
test('a phone that needs auto in a shadow comes back every time, sooner after a good spell',async()=>{
 const p=new FakePixel({scene:1,iso:{min:50,max:1200}}),e=await run(p,6)
 const shadow=async()=>{
  p.scene=.4;await run(p,8,e);assert.equal(e.state().why,'too dark')
  p.scene=1;const from=p.now
  while(e.state().shutter!=='manual'&&p.now-from<300000)await run(p,.2,e)
  return p.now-from
 }
 const quick=[await shadow(),await shadow(),await shadow(),await shadow(),await shadow(),await shadow()]
 assert.ok(quick[0]<25000&&quick[1]>quick[0]&&quick.every(w=>w<170000),quick.join())
 await run(p,40,e);assert.equal(p.fps(),60)
 assert.ok(await shadow()<25000)
})
test('a grainy but bright enough picture stays at 60 fps',async()=>{
 const p=new FakePixel({scene:.5,iso:{min:50,max:2200}}),usual=p.light(),e=await run(p,12)
 assert.equal(p.state.iso,2200);assert.ok(p.light()>.75*usual&&p.light()<.9*usual)
 assert.equal(e.state().shutter,'manual');assert.equal(p.fps(),60)
})
test('a hand over the lens is not a dark room',async()=>{
 const p=new FakePixel({scene:1}),e=await run(p,6)
 p.covered=true;await run(p,15,e)
 assert.equal(e.state().shutter,'manual')
 p.covered=false;await run(p,4,e)
 near(p.light(),142,.1);assert.equal(p.fps(),60)
})
test('a phone without manual exposure or ISO stays on auto and says so',async()=>{
 for(const lacks of [{modes:['continuous']},{iso:null},{exposureTime:null},{exposureTime:{min:300,max:9000}}]){
  const p=new FakePixel(lacks),e=await run(p,5)
  assert.deepEqual([e.state().shutter,e.state().why,p.calls.length],['auto','no manual',0])
  assert.ok(e.refused.length)
 }
})
test('a phone that rejects manual exposure is put back on auto',async()=>{
 const p=new FakePixel({refuse:true}),e=await run(p,5)
 assert.deepEqual([e.state().shutter,e.state().why],['auto','refused'])
 assert.match(e.refused.join(),/manual.*exposureMode/)
 assert.equal(p.calls.at(-1).exposureMode,'continuous')
})
test('manual capped at 30 fps is kept only when auto was slower',async()=>{
 const dim=new FakePixel({scene:.6,manualCap:30}),a=await run(dim,8)
 assert.equal(a.state().shutter,'manual');near(a.state().manualFps,30,.02)
 const lit=new FakePixel({scene:6,manualCap:30}),b=await run(lit,8)
 assert.deepEqual([b.state().shutter,b.state().why],['auto','auto faster'])
 assert.equal(lit.fps(),60)
})
test('auto that was faster is dropped once it falls clearly below manual, and taken back with the light',async()=>{
 const p=new FakePixel({scene:6,manualCap:30}),e=await run(p,8)
 assert.equal(e.state().why,'auto faster')
 p.scene=.6;assert.ok(p.fps()<20);await run(p,12,e)
 assert.equal(e.state().shutter,'manual');assert.equal(p.fps(),30);near(p.light(),142,.1)
 p.scene=6;await run(p,20,e)
 assert.equal(e.state().why,'auto faster');assert.equal(p.fps(),60)
})
test('a hand over the lens is not a reason to leave the faster auto',async()=>{
 const p=new FakePixel({scene:6,manualCap:30}),e=await run(p,8),calls=p.calls.length,rate=p.fps.bind(p)
 p.covered=true;p.fps=()=>p.covered?15:rate();await run(p,15,e)
 p.covered=false;await run(p,5,e)
 assert.equal(p.calls.length,calls);assert.equal(p.fps(),60)
})
test('light near the border between auto and manual does not flap',async()=>{
 const p=new FakePixel({scene:6,manualCap:30}),e=await run(p,8)
 const switches=()=>p.calls.filter((c,i)=>c.exposureMode!==p.calls[i-1]?.exposureMode).length
 const before=switches();let n=0
 for(let i=0;i<150;i++){p.scene=(1+.25*Math.sin(n++/2))*30/25;await run(p,2,e)}
 assert.ok(p.fps()>=22)
 assert.ok(switches()-before<=3,switches()-before+' switches in five minutes')
})
test('closing stops the controller',async()=>{
 const p=new FakePixel({scene:.6}),e=await run(p,3),calls=p.calls.length
 e.close();p.scene=9;await run(p,5,e)
 assert.equal(p.calls.length,calls)
})
