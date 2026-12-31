import test from 'node:test'
import assert from 'node:assert/strict'
import {Lamp} from '../star-lamp.js'
import {WorkoutRound} from '../career/round.js'
import {starKey} from '../career/stars.js'

const shell={guard:[true,true],lean:0,duck:false}
const full={observations:3,visibility:.9,commitment:.9,excursion:1.8,elbowTravel:1.2,reach:.95}
const zones={head:.1,chest:.9,body:1.5}
const strike=(hand,zone='head')=>({type:'strike',hand,style:'straight',strength:.85,aim:{x:hand==='left'?-.22:.22,y:zones[zone]},contact:{zone,pad:hand==='left'?0:1,blocked:false},...full})
const make=(kind,opts={})=>new WorkoutRound({kind,seconds:120,rival:'rook',seed:682,...opts})
// One round played the way fight.js plays it: step, look at each event, then ask for cues.
function box(g,{until=Infinity,pace=1000,past=[],zone=()=>'head',lamp=new Lamp({kind:g.kind,seconds:g.seconds,history:()=>past})}={}){
 const heard=[]
 let clock=g.time
 for(let i=0;!g.done&&g.time<until;i++){
  g.step(pace-60,shell,[strike(i%2?'left':'right',zone(i))]);clock+=pace-60
  for(const e of g.drain())lamp.see(e,clock)
  heard.push(...lamp.cues(g,clock).map(([name,step])=>({name,step,at:g.time})))
  if(g.done)break
  g.step(60,shell);clock+=60
  for(const e of g.drain())lamp.see(e,clock)
  heard.push(...lamp.cues(g,clock).map(([name,step])=>({name,step,at:g.time})))
 }
 return {lamp,heard,clock}
}
const names=(heard,name)=>heard.filter(h=>h.name===name)

test('each star has its own rising note, white ones ring apart, and near notes climb in four steps',()=>{
 const {lamp,heard}=box(make('bag'),{pace:560})
 const stars=names(heard,'star').map(h=>h.step),white=names(heard,'spark').map(h=>h.step)
 assert.deepEqual(stars,[0,1,2,3,4])
 assert.deepEqual(white,[...Array(lamp.stars.count-5).keys()])
 const near=names(heard,'near')
 assert(near.length>10&&near.length<80,String(near.length))
 assert.deepEqual([...new Set(near.map(h=>h.step))].sort(),[0,1,2,3])
 let last=-1
 for(const h of heard){
  if(h.name==='star'||h.name==='spark')last=-1
  if(h.name==='near'){assert(h.step>=last);last=h.step}
 }
})
test('the finish claps once and the job sounds once, in every unjudged round',()=>{
 for(const [kind,opts] of [['bag'],['pads'],['ladder'],['spar',{focus:'balance'}],['spar',{focus:'outside'}]]){
  const g=make(kind,opts),{heard}=box(g,{pace:700,zone:i=>i%2?'body':'head'})
  assert(g.won,kind)
  assert.equal(names(heard,'win').length,1,kind)
  assert.equal(names(heard,'clap').length,1,kind)
  const at=names(heard,'clap')[0].at;assert(at>=100000&&at<100800)
 }
 for(const g of [make('spar',{focus:'open'}),make('fight')]){
  const {heard,lamp,clock}=box(g,{pace:700})
  assert.equal(names(heard,'win').length,0)
  assert.equal(lamp.view(g,clock).job,null)
 }
})
test('defence closes its ring on whichever count is behind, and sounds when it does',()=>{
 const g=make('guard'),lamp=new Lamp({kind:'guard',seconds:120,history:()=>[]})
 g.defended=g.goal;g.card.worked=1
 assert.equal(lamp.cues(g,0).length,0)
 assert.equal(lamp.view(g,0).job.part,1/g.needMoves)
 g.card.worked=g.needMoves
 assert.deepEqual(lamp.cues(g,0),[['win']])
 assert.equal(lamp.view(g,0).job.done,true)
 assert.equal(lamp.cues(g,0).length,0)
})
test('the ring waits just short of closed until the high and low marks are both in',()=>{
 const g=make('pads')
 const {lamp,clock}=box(g,{until:80000,pace:900})
 assert(g.progression>=g.goal&&!g.passed)
 const job=lamp.view(g,clock).job
 assert.deepEqual({part:job.part,done:job.done,high:job.high,low:job.low},{part:.95,done:false,high:true,low:false})
 assert.equal(lamp.view(make('bag'),0).job.high,undefined)
})
test('a pause freezes the lamp, the pacer and the finish',()=>{
 const g=make('bag'),{lamp,clock}=box(g,{until:50000,pace:800})
 lamp.view(g,clock+1000)
 const before=lamp.view(g,clock+2000),after=lamp.view(g,clock+90000)
 for(const k of ['line','lit','white','gold','dawn','room'])assert.equal(after[k],before[k],k)
 assert(Math.abs(after.fill-before.fill)<1e-9)
 assert.deepEqual(lamp.cues(g,clock+90000),[])
})
test('light rises within a tenth of a second and never overtakes the work done',()=>{
 const g=make('bag'),{lamp,clock}=box(g,{until:3000})
 for(let t=clock;t<clock+400;t+=16)lamp.view(g,t)
 const t=clock+416,from=lamp.view(g,t).fill
 lamp.see({type:'punch',at:3100,decision:{counted:true}},t)
 const goal=lamp.stars.fill
 assert(goal>from)
 let shown=from
 for(let k=16;k<=100;k+=16){const next=lamp.view(g,t+k).fill;assert(next>=shown&&next<=goal);shown=next}
 assert(shown-from>.9*(goal-from))
})
test('a new star empties the lamp and drops into its own place',()=>{
 const g=make('bag'),lamp=new Lamp({kind:'bag',seconds:120,history:()=>[]})
 let t=1000
 for(;lamp.stars.count<2;t+=500){lamp.see({type:'punch',at:t,decision:{counted:true}},t);lamp.view(g,t)}
 t-=500
 const v=lamp.view(g,t+100)
 assert.equal(v.lit,2);assert(v.fill<.1)
 assert.equal(v.since[1],100);assert(v.since[0]>5000)
 assert(v.room>.2&&v.room<.4)
 assert.equal(lamp.view(g,t+3000).room,.4)
})
test('what is saved can be read back as his usual for the next round of the same kind',()=>{
 const lamp=new Lamp({kind:'spar',seconds:120,history:k=>k===starKey('spar',120)?[306]:[]})
 assert.equal(lamp.stars.usual,306)
 lamp.see({type:'dodge',at:1},1)
 assert.deepEqual(lamp.result({reason:'bell'}),{key:starKey('spar',120),work:4,lit:0,white:0,part:16})
 assert.equal(lamp.result({reason:'knockout'}).lit,5)
})
