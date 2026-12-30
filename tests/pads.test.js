import test from 'node:test'
import assert from 'node:assert/strict'
import {padGoal,padInstructions,padProgress,punchGap} from '../career/pads.js'
import {WorkoutRound,resultFor} from '../career/round.js'
import {trainingMap} from '../equipment.js'
import {snapshot,restore} from '../map-log.js'
import {caption} from '../career/tape.js'

const pose={guard:[true,true],lean:0,duck:false}
const round=(kind,seconds=60)=>new WorkoutRound({kind,seconds,rival:'rook',seed:682})
const shot=(zone,y,i,measuredAt)=>({type:'strike',hand:i%2?'right':'left',measuredAt,
  aim:{x:i%2?.22:-.22,y},strength:.85,style:'straight',contact:{zone,pad:i%2,blocked:false}})
function punch(g,zone,y,i,dt=900,measuredAt){
  g.step(dt,pose,[shot(zone,y,i,measuredAt)])
  return g.drain().find(e=>e.type==='training')
}
test('new schedules preserve old replay maps and every settled centre counts at its intended level',()=>{
 for(const v of [2,3])for(const kind of ['pair','ladder','pads'])for(const pattern of [0,2,3,7,12,22]){
  for(const time of [0,6850,12500,38001,82281]){
   const map=trainingMap(1152,time,{v,kind,pattern,time})
   const copy=restore(JSON.parse(JSON.stringify(snapshot(map))))
   assert.equal(copy.equipment.v,v)
   assert.deepEqual(copy.gloves,map.gloves)
   for(const {x,y} of map.gloves)assert.deepEqual(copy.hit(x,y,12),map.hit(x,y,12))
  }
 }
 const old=trainingMap(1600,0,{kind:'pair',time:6050,pattern:2,v:2})
 const live=trainingMap(1600,0,{kind:'pair',time:6050,pattern:2})
 assert.notDeepEqual(old.gloves,live.gloves)
 for(const kind of ['pair','ladder','pads']){
  const levels=[new Set(),new Set()]
  for(let index=0;index<20;index++){
   const period=kind==='pair'?5900:kind==='pads'?4070:3600
   for(const t of [0,620,1580,2100,3000]){
    const map=trainingMap(1600,0,{kind,time:index*period+t})
    for(const pad of map.gloves){
     const y=(pad.y-324)/167,zone=map.zone(pad.y)
     levels[pad.id].add(zone)
     assert(zone==='head'?y<.25:y>.75)
    }
   }
  }
  assert.deepEqual(levels.map(x=>x.size),[3,3])
 }
})
test('only a real change of height counts, even on the frame a pad enters another zone',()=>{
 const g=round('ladder')
 for(let i=0;i<30;i++)punch(g,i%2?'chest':'head',.45,i)
 assert.equal(g.achieved,0)
 assert(!g.pad.qualified)
 assert(!g.summary().won)
})
test('one second applies to camera exposure, with a ring clock fallback after timeline changes',()=>{
 for(const rate of [15,30,60]){
  const frame=1000/rate
  for(const accepted of [true,false]){
   const g=round('pair')
   punch(g,'head',.1,0,300,100)
   punch(g,'chest',.95,1,accepted?1000+frame:1000,accepted?1100:1100+frame)
   assert.equal(g.achieved,accepted?1:0)
  }
 }
 for(const measuredAt of [null,undefined,Infinity,12,99990]){
  assert.equal(punchGap({at:400,measuredAt:8200},{at:1050,measuredAt}),650)
 }
 const g=round('pair')
 punch(g,'head',.1,0)
 g.resume()
 punch(g,'chest',.91,1)
 assert.equal(g.achieved,0)
})
test('pad totals are honest even before qualifying and a win stays earned after experimentation',()=>{
 for(const kind of ['pair','pads','ladder'])for(const seconds of [60,90,120,150,180]){
  const g=round(kind,seconds),spec=padGoal(kind,seconds)
  assert(padInstructions(kind,seconds).includes(spec.minimum+'%'))
  let i=0,cues=0
  const play=(z,y)=>{if(punch(g,z,y,i++,900)?.made)cues++}
  for(let j=0;j<g.goal*2+2;j++)play(j%2?'chest':'body',j%2?.95:1.56)
  assert(g.achieved>=g.goal)
  assert(!g.pad.qualified)
  assert.match(padProgress(g.pad),/High 0/)
  for(let j=0;j<8;j++)play(j%2?'head':'chest',j%2?.06:.95)
  assert(g.pad.qualified)
  assert.equal(cues,1)
  assert.equal(padProgress(g.pad),'Target made')
  for(let j=0;j<i;j++)punch(g,'miss',1,j,225)
  g.finish('bell')
  const r=resultFor(g.summary(),g.end)
  assert(r.won)
  assert.equal(r.pad.qualified,true)
  assert(r.pad.rate<r.pad.minimum)
 }
})
test('an unpaired clean shot can complete the accuracy goal without adding another pair',()=>{
 const g=round('pair')
 for(let i=0;i<9;i++)punch(g,'miss',1,i)
 for(let i=0;i<8;i++)punch(g,i%2?'head':'chest',i%2?.1:.95,i)
 assert.equal(g.achieved,g.goal)
 assert(!g.pad.qualified)
 let e
 // After nine misses, sixteen clean contacts only reach 64%.
 for(let i=0;i<8;i++)e=punch(g,'chest',.95,0)
 assert.equal(g.pad.rate,64)
 assert(!g.pad.qualified)
 e=punch(g,'chest',.95,0)
 assert.equal(g.pad.rate,65)
 assert(e.made&&!e.credited)
 assert.equal(g.achieved,g.goal)
})
test('a replay gives one actionable cue per miss or light punch',()=>{
 const e={type:'punch',at:620,number:2,hand:'left'}
 const left=caption({...e,missed:true,contact:{missDirection:'Left'}})
 assert.match(left.tip,/right/)
 const weak=caption({...e,weak:true,decision:{weakReasons:['rushed','shortSeries','tired','slow']}})
 assert(weak.tip.split(/\s+/).length<=9)
})
