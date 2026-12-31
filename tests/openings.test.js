import test from 'node:test'
import assert from 'node:assert/strict'
import {RingHistory} from '../ring-history.js'
import {HeadRhythm} from '../footwork.js'
import {Bout} from '../rivals.js'

test('isolated dips, reactions to windups and changes of cadence do not give away a read',()=>{
 const a=new HeadRhythm(),b=new HeadRhythm(),c=new HeadRhythm()
 for(let n=0;n<6;n++){
  a.see(1000*n,false)
  b.see(1000*n,true)
  c.see(1000*n+(n===3?450:0),false)
  if(n<5)assert.equal(a.plan(n*1000,970,645,1630),null)
 }
 assert.equal(b.plan(5000,970,645,1630),null)
 assert.equal(c.plan(5000,970,645,1630),null)
 const result=a.plan(5000,970,645,1630)
 assert.equal(result.period,1000)
 assert(result.duration>=645&&result.duration<970)
 assert.equal(a.plan(7000,970,645,1630),null)
 a.see(8000,false)
 assert.equal(a.moves.length,1)
})

test('an opponent can anticipate a repeated dip but never retime an attack in progress',()=>{
 const g=new Bout({seed:22,rival:'vex',level:'pro'})
 for(let i=0;i<7;i++){
  g.time=i*1030;g.readDefense({duck:true})
  g.time+=145;g.readDefense({duck:false})
 }
 g.windup()
 const e=g.drain().find(e=>e.type==='windup')
 assert(e.readMove)
 assert(e.duration>=555)
 const at=g.until
 for(let i=0;i<5;i++)g.step(40,{duck:i%2===1},[])
 assert.equal(g.until,at)
 g.resume()
 assert.equal(g.motionBeat.moves.length,0)
})

function opening(type='block'){
 const game=new Bout({seed:32,rival:'atlas'})
 const duration=type==='block'?840:1160
 const h=new RingHistory()
 const before={width:1600},first={width:1600},late={width:1600}
 h.paint(before,3800,[],game)
 game.time=1600
 game.fromDodge=type==='dodge'
 game.counterUntil=game.time+duration
 h.defended({type,at:game.time})
 game.time+=40
 h.paint(first,4000,[],game)
 const send=(sample,time=game.time)=>{
  game.time=time
  game.motion({type:'strike',hand:'left',style:'straight',strength:1,
   aim:{x:0,y:.16},contact:{zone:'head',mapBasis:sample.basis,
    counterBasis:sample.counter!==undefined?'capture':'decision',counterWindow:sample.counter}})
  return game.drain().find(e=>e.type==='punch')
 }
 return {game,duration,h,first,before,late,send}
}

for(const type of ['block','dodge']){
 test(type+' opening uses the first visible defence and disappears after a clean counter',()=>{
  const {game,duration,h,first,late,send}=opening(type)
  assert.equal(h.opening(game,4000),1)
  assert.equal(h.opening(game,4000+duration/2),.5)
  assert.equal(h.opening(game,4000+duration),0)
  h.paint(first,4000+duration-130,[],game)
  h.paint(late,4000+duration+45,[],game)
  h.sample(0,4000+duration-1,4000+duration+75,late)
  const last=h.resolve(0,late)
  assert.equal(last.basis,'latest')
  assert.equal(last.map,late)
  assert.equal(last.counter.remainingMs,1)
  const shot=send(last,game.counterUntil+68)
  assert(shot.counter)
  assert.equal(shot.decision.counterBasis,'capture')
  assert.equal(h.opening(game,4100),0)
  assert(!send(last,game.time+231).counter)
 })
 test(type+' cannot pay an early or late bonus just because rendering stalled',()=>{
  for(const early of [true,false]){
   const {game,duration,h,first,late,send}=opening(type)
   const at=4000+(early?-11:duration)
   if(!early)h.paint(late,at+50,[],game)
   h.sample(1,at,at+70,early?first:late)
   const picked=h.resolve(1,early?first:late)
   assert.equal(picked.basis,'latest')
   assert.equal(picked.counter,null)
   assert(game.bonus)
   assert(!send(picked).counter)
  }
 })
}
test('missing clocks cannot fabricate a capture time and resize clears stored windows',()=>{
 const {game,h,first}=opening()
 for(const invalid of [null,undefined,NaN,Infinity,3490,4101]){
  h.sample(7,invalid,4100,first)
  assert.equal(h.resolve(7,first).counter,undefined)
 }
 h.sample(8,4010,4090,first)
 assert(h.resolve(8,first).counter)
 h.paint({width:1280},4110,[],game)
 assert.equal(h.resolve(8,first).counter,undefined)
})
test('the displayed keyboard opening runs on active game time only',()=>{
 const h=new RingHistory()
 const game={time:380,counterUntil:800}
 assert.equal(h.opening(game,1223),.5)
 assert.equal(h.opening(game,93000),.5)
 game.time=808
 assert.equal(h.opening(game,93500),0)
})
