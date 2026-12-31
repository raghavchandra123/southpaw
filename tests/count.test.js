import test from 'node:test'
import assert from 'node:assert/strict'
import {WorkoutRound} from '../career/round.js'
import {Bout} from '../rivals.js'
import {down,floored,countState} from '../career/count.js'

const shell={guard:[true,true],lean:0,duck:false}
const punch=hand=>({type:'strike',hand,aim:{x:0,y:.15},strength:.95,commitment:.95,speed:.9,style:'straight',contact:{zone:'head',blocked:false}})
const round=(opts={})=>new WorkoutRound({rival:'rook',kind:'fight',seed:7,seconds:120,...opts})
const run=(r,ms,events=()=>[])=>{
 const out=[],end=r.time+ms
 for(let i=0;r.time<end&&!r.done;i++){r.step(Math.min(33,end-r.time),shell,events(i));out.push(...r.drain())}
 return out
}
const drop=(r,at=9000)=>{
 run(r,at)
 r.lives=r.maxLives;r.count=null
 r.hp=.1;r.opponentGuard=[false,false]
 r.step(33,shell,[punch('left')])
 return r.drain()
}

test('a knockdown puts him down for about four and a half seconds and he comes up slow',()=>{
 const r=round(),seen=drop(r)
 assert(seen.some(e=>e.type==='knockdown'&&e.for&&!e.out))
 assert.equal(r.dropsFor,1)
 assert(r.count.his)
 const from=r.time
 while(r.count)run(r,33)
 const lasted=r.time-from
 assert(lasted>=4000&&lasted<=5000,'count lasted '+lasted)
 assert.equal(r.phase,'stagger')
 assert(r.groggy>.9)
 assert.equal(r.hp,r.maxhp)
 const back=run(r,3000)
 assert(!back.some(e=>e.type==='hurt'))
 run(r,9000)
 assert.equal(r.groggy,0)
})
test('punches during the count do nothing and cost nothing',()=>{
 const r=round()
 drop(r)
 r.stamina=40
 const before=JSON.stringify([r.thrown,r.landed,r.missed,r.blocked,r.score,r.card,r.hp,r.dropsFor,r.streak])
 const out=run(r,4000,i=>i%6?[]:[punch(i%12?'left':'right')])
 assert.deepEqual(out.filter(e=>['punch','hit','miss','blocked'].includes(e.type)),[])
 assert.equal(JSON.stringify([r.thrown,r.landed,r.missed,r.blocked,r.score,r.card,r.hp,r.dropsFor,r.streak]),before)
 assert(r.stamina>90)
 while(r.count)run(r,33)
 run(r,33,()=>[punch('left')])
 assert.equal(r.thrown,JSON.parse(before)[0]+1)
})
test('the health bar stays empty through the count and fills as he rises',()=>{
 const r=round();drop(r)
 run(r,600)
 assert.equal(r.shownHealth,0)
 run(r,2500)
 assert.equal(r.shownHealth,0)
 while(r.count)run(r,33)
 assert.equal(r.shownHealth,1)
})
test('the clock and the length of the round do not change',()=>{
 const r=round();drop(r)
 const t=r.time
 run(r,3000)
 assert(Math.abs(r.time-t-3000)<1)
 while(!r.done)run(r,500)
 assert.equal(r.time,120000)
 assert.equal(r.reason,'bell')
})
test('when the player goes down the opponent waits and the round is live again within three seconds',()=>{
 const r=round()
 run(r,9000)
 r.lives=.1;r.count=null
 while(!r.count){r.step(33,{guard:[false,false],lean:0,duck:false});if(r.time>60000)break}
 const seen=r.drain()
 assert(seen.some(e=>e.type==='knockdown'&&!e.for))
 assert(!r.count.his)
 assert.equal(r.lives,r.maxLives)
 const from=r.time,events=[]
 while(r.count)events.push(...run(r,33))
 assert(r.time-from<=3000)
 assert(!events.some(e=>['windup','hurt'].includes(e.type)))
 assert(!run(r,900).some(e=>e.type==='hurt'))
})
test('a knockout stands only in the second half of the last round of a fight',()=>{
 const early=round({final:true});drop(early,20000)
 assert(!early.count.out)
 while(early.count)run(early,33)
 assert(!early.done)
 const late=round({final:true}),seen=drop(late,70000)
 assert(seen.some(e=>e.type==='knockdown'&&e.out))
 assert(late.count.out&&!late.done)
 const at=late.time,end=run(late,6000)
 assert(late.done)
 assert(late.time-at>3500&&late.time-at<=5000)
 assert.equal(late.reason,'knockout')
 assert(late.won&&end.at(-1).type==='end'&&end.at(-1).won)
 assert.equal(late.shownHealth,0)
 assert(late.summary().won)
 const other=round();drop(other,70000)
 while(other.count)run(other,33)
 assert(!other.done)
})
test('a long last round can only be cut short in its last minute',()=>{
 for(const [seconds,early,late] of [[60,28,32],[90,43,47],[120,58,62],[150,88,92],[180,118,122]]){
  const before=round({final:true,seconds});drop(before,early*1000)
  assert(!before.count.out,seconds+' at '+early)
  const after=round({final:true,seconds});drop(after,late*1000)
  assert(after.count.out,seconds+' at '+late)
 }
})
test('putting him down in a defence drill counts for the attack it stopped',()=>{
 for(const kind of ['guard','counter']){
  const [standing,dropped]=[90,.1].map(hp=>{
   const r=round({kind});run(r,9000)
   r.hp=hp;r.opponentGuard=[false,false];r.step(33,shell,[punch('left')])
   return r
  })
  assert.deepEqual([standing.dropsFor,dropped.dropsFor],[0,1])
  assert.equal(dropped.achieved,standing.achieved+1,kind)
  assert.equal(dropped.task.value,standing.task.value+1,kind)
 }
 const mine=round({kind:'guard'}),before=mine.achieved
 mine.lives=0;mine.finish('stopped')
 assert.equal(mine.achieved,before)
})
test('the bell cannot save him from a knockout, and cuts any other count short',()=>{
 const late=round({final:true});drop(late,118500)
 run(late,5000)
 assert.equal(late.reason,'knockout')
 const r=round();drop(r,118500)
 run(r,5000)
 assert.equal(r.reason,'bell')
 assert.equal(r.time,120000)
 assert(r.won)
})
test('free sparring still ends on the spot',()=>{
 const f=new Bout({rival:'rook',seed:3,seconds:90})
 f.hp=0;f.finish('knockout')
 assert(f.done&&f.won&&f.reason==='knockout')
})
test('he falls at once, comes to a knee, and the fingers count one to five in order',()=>{
 const beats=[],falls=[]
 for(let at=0;at<=4700;at+=20){
  const v=down(at,4700)
  falls.push(v.fall)
  if(v.n&&v.n!==beats.at(-1))beats.push(v.n)
 }
 assert.deepEqual(beats,[1,2,3,4,5])
 assert.equal(down(0,4700).fall,0)
 assert(down(450,4700).fall>.98)
 assert(down(3000,4700).fall>.5&&down(3000,4700).fall<.75)
 assert(down(4700,4700).fall<.01)
 for(let i=1;i<falls.length;i++)assert(Math.abs(falls[i]-falls[i-1])<.13)
 assert(down(4700,4700,true).fall>.98)
})
test('the player sees the lights, three fingers, and is up again',()=>{
 const beats=new Set()
 for(let at=0;at<=2700;at+=20)beats.add(floored(at,2700).n)
 assert.deepEqual([...beats],[0,1,2,3])
 assert(floored(400,2700).tilt>.95&&floored(300,2700).lids>.7)
 const end=floored(2700,2700)
 assert(end.tilt<.01&&end.lids<.01)
})
test('the picture gets a fall, fingers or a tilt from the count, and nothing once it is over',()=>{
 const r=round();drop(r);run(r,1000)
 const his=countState(r)
 assert(his.fall>.98&&his.fingers.n===1&&his.hp===0&&!his.floor)
 while(r.count)run(r,33)
 const up=countState(r)
 assert(!('fall' in up)&&!up.fingers&&up.groggy>.9&&up.hp<.34)
 run(r,9000);r.groggyFrom=-Infinity
 assert.deepEqual(countState(r),{groggy:0,hp:r.shownHealth})
 r.lives=0;r.count=null;r.finish('stopped');run(r,700)
 const mine=countState(r)
 assert(mine.floor.tilt>.95&&mine.fingers.n===1&&!('fall' in mine))
 const free=new Bout({rival:'rook',seed:3,seconds:90})
 free.hp=free.maxhp/2
 assert(Math.abs(countState(free).hp-.5)<.01)
})
test('the counting hand gives way to the three, two, one after a pause',()=>{
 const r=round();drop(r);run(r,1500)
 assert(countState(r).fingers.n>0)
 const waiting=countState(r,false)
 assert(!waiting.fingers)
 assert.equal(waiting.fall,countState(r).fall)
 const mine=round();mine.lives=0;mine.finish('stopped');run(mine,1000)
 assert(countState(mine).fingers&&!countState(mine,false).fingers&&countState(mine,false).floor)
})
test('my own bar empties when I go down and fills as I get up',()=>{
 const r=round()
 r.lives=r.maxLives/2
 assert.equal(r.shownLives,.5)
 r.lives=0;r.finish('stopped');run(r,300)
 assert.equal(r.shownLives,0)
 run(r,2000)
 assert(r.shownLives>0&&r.shownLives<1)
 while(r.count)run(r,33)
 assert.equal(r.shownLives,1)
})
