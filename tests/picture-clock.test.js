import test from 'node:test'
import assert from 'node:assert/strict'
import {PictureClock} from '../picture-clock.js'
import {WorkoutRound} from '../career/round.js?v=50'

const pose={valid:true,guard:[true,true],lean:0,duck:false}
const plain=()=>({time:0,phase:'stalk',until:1e9})
// Frames of `gap` ms reach the page `late(k)` ms after capture. The screen refreshes at 60 Hz.
function watch({game=plain(),gap=1000/24,late=()=>0,ms=4000,from=600,lost=()=>false}={}){
 const clock=new PictureClock(),seen=[],frames=[]
 let last=-Infinity
 for(let k=0;k*gap<ms;k++){if(lost(k))continue;last=Math.max(last+.01,k*gap+50+late(k));frames.push({media:k*gap,at:last})}
 let i=0,previous=0
 for(let t=0;t<ms;t+=1000/60){
  while(i<frames.length&&frames[i].at<=t){const f=frames[i++];game.time+=Math.min(180,f.media-previous);previous=f.media;clock.step(f.media,f.at)}
  const shown=clock.read(game,t);if(t>=from)seen.push({t,shown,time:game.time})
 }
 return seen
}
const moves=seen=>seen.slice(1).map((s,i)=>s.shown-seen[i].shown)

test('the drawn fight moves on every refresh, whatever the camera does',()=>{
 for(const gap of [1000/24,1000/30,1000/60])for(const d of moves(watch({gap})))assert(Math.abs(d-1000/60)<.5,gap+': '+d)
 const rough=k=>[0,14,3,22,9,31,2][k%7]
 for(const gap of [1000/24,1000/60])for(const d of moves(watch({gap,late:rough,from:2100})))assert(d>8&&d<25,gap+': '+d)
})
test('a pause in the Wi-Fi with a burst after it does not show',()=>{
 const hole=k=>{const p=(k*1000/60)%520;return p<75?75-p:0}
 for(const d of moves(watch({gap:1000/60,late:hole,from:2100})))assert(d>8&&d<25,String(d))
})
test('the picture never runs behind the round, back, or far past the last camera frame',()=>{
 const stall=k=>k>60&&k<75?(75-k)*1000/24:0
 for(const late of [stall,k=>k%5*9]){
  const seen=watch({late})
  for(const s of seen)assert(s.shown>=s.time&&s.shown<=s.time+180)
  for(const d of moves(seen))assert(d>=0)
 }
})
test('frames lost for longer than the round counts do not push the picture ahead',()=>{
 const seen=watch({lost:k=>k>40&&k<50,from:0}),after=seen.filter(s=>s.t>50*1000/24+120)
 for(const s of after)assert(s.shown-s.time<60,String(s.shown-s.time))
})
test('a punch on its way is drawn up to its end and lands only when the round says so',()=>{
 for(const phase of ['windup','feint']){
  const seen=watch({game:{time:0,phase,until:1970},late:k=>k%3*12}),before=seen.filter(s=>s.time<1970)
  assert.equal(Math.max(...before.map(s=>s.shown)),1969)
 }
})
test('a new start forgets the old timing',()=>{
 const clock=new PictureClock(),game={time:500,phase:'stalk',until:1e9}
 clock.step(1000,1000);assert(clock.read(game,1090)>580)
 clock.reset();assert.equal(clock.read(game,9000),500)
 clock.step(77000,9010);assert(Math.abs(clock.read(game,9020)-510)<1e-9)
})
test('looking at another moment of the round changes nothing in it',()=>{
 for(const kind of ['bag','pads','pair','ladder','guard','spar','fight']){
  const make=()=>new WorkoutRound({kind,seconds:60,seed:9,level:'club',rival:'vex',number:1})
  const a=make(),b=make(),looks=new Set()
  for(let k=0;k<700&&!a.done;k++){
   const shot=k%19===7?[{type:'strike',hand:k%2?'left':'right',style:'straight',aim:{x:.05,y:.1},strength:.9,commitment:.9,speed:.8}]:[]
   for(const g of [a,b])g.step(41,pose,structuredClone(shot))
   for(const ahead of [0,17,60,170])looks.add(JSON.stringify(a.pictured(a.time+ahead,()=>[a.time,a.progress,a.equipment,a.stepX,a.slipX,a.action])))
   assert.deepEqual(a.drain(),b.drain())
  }
  assert.deepEqual({...a},{...b});assert(looks.size>1000)
 }
})
test('the bag swings on between camera frames, along the path the round will take',()=>{
 const make=()=>{
  const g=new WorkoutRound({kind:'bag',seconds:60,seed:9,level:'club',number:1})
  g.step(16,pose);g.velocity=300;return g
 }
 const a=make(),b=make(),at=a.time
 for(const ahead of [10,25,40]){
  const seen=a.pictured(at+ahead,()=>a.equipment.swing);b.step(ahead-(b.time-at),pose)
  assert(Math.abs(seen-b.equipment.swing)<1e-9&&seen>2)
 }
 assert.equal(a.equipment.swing,a.pendulum)
})
