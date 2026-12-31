import test from 'node:test'
import assert from 'node:assert/strict'
import {trainingMap} from '../equipment.js'
import {WorkoutRound} from '../career/round.js'

// A player who follows the drill, seen through a camera that makes typical
// mistakes: 7.5% of punches lost, 9% read as faint, side 56±37 ring
// units, height 287, 316 or 409 with a spread of 65, 44 punches a minute, 62 on the bag.
const full={observations:5,visibility:.95,commitment:.85,excursion:1.7,elbowTravel:1.1,reach:.94}
const faint={...full,commitment:.24,excursion:.3,elbowTravel:.2}
function random(seed){
 let s=seed*7919+13
 const u=()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)+.5)/4294967296
 return {u,n:()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u())}
}
function play(kind,seed,{pace=44,shape=null}={}){
 const {u,n}=random(seed),width=1600,g=new WorkoutRound({kind,seconds:120,seed,pattern:seed%23,rival:'rook'})
 const map=ms=>trainingMap(width,0,{...g.equipment,time:Math.max(0,ms)})
 let cleared=null
 for(let i=0,t=900;t<g.end&&pace;i++){
  const side=i%2,hand=side?'right':'left',seen=(map(t-450).gloves[side]??{y:318}).y
  const x=(side?1:-1)*(56+37*n()),y=(seen<400?287:seen<545?316:409)+65*n()
  if(u()>=.075){
   const contact=map(t).hit(x,y,12,hand)
   g.step(t-g.time,{guard:[true,true],lean:0},[{type:'strike',hand,style:'straight',aim:{x:x/244,y:(y-324)/167},contact,...(shape||(u()<.09?faint:full))}])
   g.drain()
   if(g.pad?.qualified??g.achieved>=g.goal)cleared??=g.time
  }
  t+=60000/pace*(kind==='pair'?side?1.6:.4:1)*Math.exp(.3*n()-.045)
 }
 if(!g.done)g.step(g.end-g.time,{guard:[true,true],lean:0})
 return {won:g.summary().won,cleared}
}
const rounds=(kind,options)=>Array.from({length:60},(_,i)=>play(kind,i+1,options))
for(const kind of ['bag','pads','pair','ladder'])test(kind+' rewards steady punching through real tracking error and nothing less',()=>{
 const runs=rounds(kind,{pace:kind==='bag'?62:44})
 assert(runs.filter(r=>r.won).length>=57)
 const times=runs.map(r=>r.cleared??Infinity).sort((a,b)=>a-b)
 assert(times[30]>60000&&times[30]<96000,String(times[30]))
 for(const lazy of [{pace:0},{pace:10},{pace:60,shape:faint}])assert.equal(rounds(kind,lazy).filter(r=>r.won).length,0)
})
test('one-twos last half the round at the quick rhythm of his bag rounds and still clear on a slow day',()=>{
 const quick=rounds('pair',{pace:60}).map(r=>r.cleared??Infinity).sort((a,b)=>a-b)
 assert(quick[30]>=60000,String(quick[30]))
 assert(rounds('pair',{pace:40}).filter(r=>r.won).length>=57)
})
// The same player against a partner. Height is what the camera reads: 287 for a
// punch at the head, 316 at the chest, 409 at the belly. Under 426 reads as head.
function camp(focus,seed,height,{pace=44,shape=null}={}){
 const {u,n}=random(seed),g=new WorkoutRound({kind:'spar',focus,seconds:120,seed,rival:'rook'})
 const pose={guard:[true,true],lean:0}
 let cleared=null
 for(let i=0,t=900;t<g.end&&pace;i++){
  const side=i%2,y=(height(i)+65*n()-324)/167,zone=y<.61?'head':y<1.3?'chest':'body'
  g.step(t-g.time,pose)
  if(u()>=.075)g.step(0,pose,[{type:'strike',hand:side?'right':'left',style:'straight',aim:{x:(side?56:-56)/244,y},
   contact:{zone,hand:'left',blocked:u()<.4},...(shape||(u()<.09?faint:full))}])
  g.drain()
  if(g.achieved>=g.goal)cleared??=g.time
  t+=60000/pace*Math.exp(.3*n()-.045)
 }
 if(!g.done)g.step(g.end-g.time,pose)
 return {won:g.summary().won,cleared}
}
const drill=(focus,height,options)=>Array.from({length:60},(_,i)=>camp(focus,i+1,height,options))
const heights={middle:{chest:()=>316,belly:()=>409,both:i=>i>>1&1?409:316},
 levels:{'head and belly':i=>i%2?409:287,'twos at head and belly':i=>i>>1&1?409:287,'twos at head and chest':i=>i>>1&1?316:287}}
for(const [focus,plans] of Object.entries(heights))test(focus+' rewards punching where the drill says even though the camera reads most chest punches as head',()=>{
 for(const [name,height] of Object.entries(plans)){
  const runs=drill(focus,height)
  assert(runs.filter(r=>r.won).length>=57,name+' '+runs.filter(r=>r.won).length)
  const times=runs.map(r=>r.cleared??Infinity).sort((a,b)=>a-b)
  assert(times[30]>48000&&times[30]<96000,name+' '+times[30])
  for(const lazy of [{pace:0},{pace:10},{pace:60,shape:faint}])assert.equal(drill(focus,height,lazy).filter(r=>r.won).length,0)
 }
})
// Guard work on the floor: he blocks each punch, the camera sees that guard two
// times in three, and he punches back most of the time while also punching freely.
function defence(seed,rival,{seen=.65,reply=.8,pace=44,beat=200}={}){
 const {u,n}=random(seed),g=new WorkoutRound({kind:'guard',seconds:120,seed,rival})
 const gap=()=>60000/pace*Math.exp(.3*n()-.045)
 let next=pace?900:Infinity,serial=null,up=true,count=0,side=0
 while(!g.done){
  if(g.phase==='windup'&&g.serial!==serial){serial=g.serial;up=u()<seen}
  const pose={guard:[up,up],lean:0,duck:false,coverage:{tight:up,low:[up,up]}},events=[]
  if(g.time>=next&&!(g.phase==='windup'&&g.until-g.time<330)){
   next=g.time+gap()
   if(u()>=.075)events.push({type:'strike',hand:side++%2?'right':'left',style:'straight',aim:{x:0,y:-.22+.39*n()},contact:{zone:'head',blocked:u()<.4,hand:'left'},...(u()<.09?faint:full)})
  }
  g.step(33,pose,events);g.drain()
  if(g.defended>count){count=g.defended;if(u()<reply)next=g.time+beat+350*u()}
 }
 return g.summary().won
}
test('defence clears for a player who blocks and keeps punching even if the camera misses a third of his guards',()=>{
 const won=options=>['gate','rook','coast','vex'].flatMap(r=>Array.from({length:25},(_,i)=>defence(i+1,r,options))).filter(Boolean).length
 const n=won();assert(n>=95,String(n))
 assert.equal(won({seen:1,pace:0,reply:0}),0)
 assert(won({seen:1,pace:10,reply:0})<=1)
 assert(won({seen:1,pace:12,reply:0})<=5)
})
test('a punch that comes a beat after his still counts as work in the defence drill',()=>{
 const runs=['gate','rook','coast','vex'].flatMap(r=>Array.from({length:25},(_,i)=>defence(i+1,r,{reply:1,beat:850})))
 const n=runs.filter(Boolean).length
 assert(n>=95,String(n))
})
