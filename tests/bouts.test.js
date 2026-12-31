import test from 'node:test'
import assert from 'node:assert/strict'
import {Bout,rivals} from '../rivals.js'
import {fighters} from '../fighters.js'
import {signatures,fightPlan,scouting} from '../corner.js'
import {RingMemory} from '../reads.js'
import {WorkoutRound,resultFor} from '../career/round.js'
import {trainingMap} from '../equipment.js'
import {SparWork} from '../career/camp.js'
import {snapshot,restore} from '../map-log.js'
import {clipPosition,describeShot,shotsIn} from '../review-round.js'

const shell={guard:[true,true],lean:0,duck:false}
const open={guard:[false,false],lean:0,duck:false}
const punch=(hand,x=0,y=.15,extra={})=>({type:'strike',hand,aim:{x,y},strength:.85,style:'straight',...extra})
const pad=(hand,pad,zone='head')=>punch(hand,0,({head:.1,chest:.9,body:1.6})[zone],{contact:{zone,pad,blocked:false}})
const bout=(kind='fight',opts={})=>new WorkoutRound({rival:'vex',seed:316,seconds:60,kind,...opts})
const tick=(g,ms,pose=shell,events=[])=>{g.step(ms,pose,events);return g.drain()}

test('each fighter has a look, a corner report and a reproducible but varied fight',()=>{
 const ids=Object.keys(fighters)
 assert.equal(ids.length,33)
 assert.equal(new Set(ids.map(i=>fighters[i].name)).size,ids.length)
 const runs=new Set(),kinds=new Set()
 let feints=0,chains=0
 const run=(rival,seed,level)=>{
  const g=bout('fight',{seed,rival,level})
  const events=[]
  while(!g.done){
   for(const e of tick(g,113)){
    if(e.type==='feint'){feints++;continue}
    if(e.type!=='windup')continue
    assert(e.duration>=(level==='amateur'?765:level==='club'?645:555))
    if(e.follow)chains++
    assert(e.series>=1&&e.series<=3)
    if(level==='amateur')assert.notEqual(e.kind,'uppercut')
    kinds.add(e.kind)
    events.push([e.kind,e.hand,Math.round(e.duration),e.series])
   }
  }
  assert.equal(g.time,60000)
  assert.equal(g.attacks,g.defended+g.hitsTaken)
  assert(events.length>5)
  return JSON.stringify(events)
 }
 for(const id of ids){
  const f=fighters[id]
  assert(signatures[id]&&f.shape&&f.skin&&f.tip&&rivals[f.style])
  const first=run(id,56,'club')
  assert.equal(first,run(id,56,'club'))
  assert.notEqual(first,run(id,57,'club'))
  runs.add(first)
  run(id,56,'amateur')
  run(id,56,'pro')
 }
 assert.equal(runs.size,ids.length)
 assert.equal(kinds.size,4)
 assert(feints>50&&chains>50)
})
test('a predictable combination draws a visible move before impact and a change escapes it',()=>{
 for(const level of ['amateur','club','pro']){
  const memory=new RingMemory(level)
  const hand=i=>i%2?'right':'left'
  const aim=i=>({x:i%2?.12:-.12,y:[.1,.9,1.62][i%3]})
  for(let j=0;j<16;j++){
   if(j<6)assert(!memory.sees(aim(j),hand(j),j*625))
   memory.learn(aim(j),hand(j),j*625)
  }
  const when=16*625
  assert(memory.sees(aim(16),hand(16),when))
  assert(!memory.sees(aim(17),hand(16),when))
  assert(!memory.sees(aim(16),hand(17),when))
  assert(!memory.sees(aim(16),hand(16),when+260))
  assert.equal(memory.move(when-625),0)
  assert(Math.abs(memory.move(when-115))>.65)
  assert.equal(memory.move(when+400),0)
  assert(memory.returnAt(when-300,950))
  memory.learn(aim(17),hand(17),when+4000)
  assert(!memory.next&&!memory.tempo)
 }
})
test('coverage distinguishes a tucked elbow, open high guard, closed guard, slip and duck',()=>{
 function answer(kind,pose,hand='left',hold=190){
  const r=bout('fight',{level:'club'})
  r.attackHand=hand;r.attackKind=kind
  r.change('windup',1000,[false,false])
  tick(r,1000-hold,open);tick(r,1,pose)
  const events=tick(r,hold-1,pose)
  return events.find(e=>['dodge','hurt','block'].includes(e.type))?.type
 }
 const low={guard:[false,true],coverage:{low:[true,false]}}
 const tucked={...shell,coverage:{tight:true}}
 assert.equal(answer('body',shell),'hurt')
 assert.equal(answer('body',low),'block')
 assert.equal(answer('body',low,'right'),'hurt')
 assert.equal(answer('body',low,'left',60),'hurt')
 assert.equal(answer('body',{...shell,duck:true}),'dodge')
 assert.equal(answer('uppercut',shell),'hurt')
 assert.equal(answer('uppercut',tucked),'block')
 assert.equal(answer('uppercut',{...tucked,duck:true}),'hurt')
 assert.equal(answer('uppercut',{...open,lean:1}),'dodge')
 assert.equal(answer('hook',{...open,lean:1}),'hurt')
 assert.equal(answer('hook',{...open,duck:true}),'dodge')
 assert.equal(answer('straight',shell),'block')
})
test('a clean contact scores more than light taps, empty guard, blocks, predictable arm pumping and misses',()=>{
 for(const level of ['amateur','club','pro']){
  const r=new Bout({seconds:60,seed:416,level})
  // The opponent may open behind a guard. Supply the same explicit
  // clean head contact here as the blocked impact in the next fixture.
  const first=tick(r,10,shell,[punch('left',0,.15,{contact:{zone:'head',blocked:false}})]).find(e=>e.type==='punch')
  assert.equal(first.decision.judged,2)
  const cases=[
   punch('left',0,.1,{contact:{zone:'glove',hand:'left',blocked:true}}),
   punch('right',1.43,1.05),punch('left',0,.12,{commitment:.18})]
  for(const e of cases){
   const shot=tick(r,412,shell,[e]).find(e=>e.type==='punch')
   assert.equal(shot.decision.judged,0)
  }
  assert.equal(r.card.you,2)
  r.finish('bell');assert(!r.won)
  for(const seed of [1,2,3,4,5]){
   const b=bout('fight',{seed,level})
   for(let i=0;!b.done;i++){
    tick(b,300,shell,[punch(i%2?'left':'right',0,(i%3)*.79,{commitment:.87,elbowTravel:.03,reach:.5,excursion:.2})])
   }
   assert.equal(b.card.you,0)
   assert.equal(b.hp,b.maxhp)
   assert(!b.summary().won)
  }
 }
 const r=bout()
 r.card={you:18,them:8,clean:9,worked:9,needed:8}
 r.finish('bell')
 assert(r.summary().won)
})
test('knockdowns reset the workout, but a knockout in free sparring ends the fight',()=>{
 const r=bout()
 r.hp=0;r.finish('knockout')
 assert(!r.done)
 assert.equal(r.hp,r.maxhp)
 assert.equal(r.dropsFor,1)
 r.finish('bell')
 assert(r.won)
 const f=new Bout()
 f.hp=0;f.finish('knockout')
 assert(f.done&&f.won)
})
test('camp drills count distinct contacts, misses and height changes while equipment remains passive',()=>{
 const r=bout('pair')
 const tap=(hand,id,dt=300)=>tick(r,dt,shell,[pad(hand,id)])
 tap('left',0)
 tap('left',0)
 assert.equal(r.achieved,0)
 tap('right',1)
 assert.equal(r.achieved,1)
 tap('left',1);tap('right',0,2100)
 assert.equal(r.achieved,1)
 tick(r,50,shell,[punch('left',2,.1)])
 assert.equal(r.achieved,1)
 tick(r,r.end-r.time)
 assert(r.done)
 assert.equal(r.attacks,0)
 const l=bout('ladder')
 for(const [i,zone] of ['head','head','body','chest','head'].entries()){
  tick(l,470,shell,[pad(i%2?'left':'right',0,zone)])
 }
 assert.equal(l.achieved,3)
 tick(l,470,shell,[pad('left',1,'head')])
 assert.equal(l.achieved,4)
 const b=bout('bag')
 tick(b,10,shell,[pad('left',0)])
 assert.equal(b.achieved,1)
 assert(b.velocity>0)
 tick(b,200)
 assert(b.pendulum>0)
 tick(b,12000)
 assert(Math.abs(b.pendulum)<.01)
})
test('a sparring target never awards a missed or unseen combination',()=>{
 const count=new SparWork('double')
 const decision={counted:true,guard:[false,false]}
 const shot={hand:'left',zone:'head',at:250,aim:{x:0,y:.1},decision}
 for(const bad of [{missed:true},{decision:{...decision,counted:false}}]){
  const g=new SparWork('double')
  g.apply('punch',shot);g.apply('punch',{...shot,at:680,...bad})
  assert.equal(g.value,0)
 }
 count.apply('punch',shot)
 count.apply('punch',{...shot,at:680,hand:'right',zone:'body'})
 assert.equal(count.value,1)
 const balance=new SparWork('balance')
 balance.apply('punch',shot);balance.apply('punch',shot)
 assert.equal(balance.value,0)
 balance.apply('punch',{...shot,hand:'right'})
 assert.equal(balance.value,1)
})
test('scouting notes, scorecard pressure and ring memory can change a return match',()=>{
 const win={kind:'fight',won:true},loss={...win,won:false}
 assert.equal(fightPlan([],4),null)
 assert.equal(fightPlan([win,win],4),'press')
 assert.equal(fightPlan([loss,loss],4),'outside')
 assert.equal(fightPlan([win,loss],3),'chase')
 assert.equal(fightPlan([loss,loss],3),'protect')
 const g=bout()
 g.finish('bell')
 const r=resultFor({...g.summary(),clean:Array.from({length:8},()=>({hand:'left',zone:'body'}))},60000)
 assert.equal(r.memory,'left')
 assert(scoringHint({rematch:r.memory}).toLowerCase().includes('left'))
 function scoringHint(spec){return scouting(spec,fighters.rook)}
})
test('the saved contact map replays every bag and mitt location, even on narrow screens',()=>{
 for(const width of [380,720,1600,2140])for(const kind of ['bag','pair','pads','ladder']){
  for(const time of [0,3511,3881,5800,19995]){
   const map=trainingMap(width,1011,{kind,time,swing:72,seq:9,pattern:7})
   const saved=JSON.parse(JSON.stringify(snapshot(map)))
   const replay=restore(saved)
   assert.equal(saved.v,kind==='bag'?3:6)
   for(const glove of map.gloves){
    const point=map.hit(glove.x,glove.y,12)
    assert.equal(point.pad,glove.id)
    assert.notEqual(point.zone,'miss')
    assert.deepEqual(replay.hit(glove.x,glove.y,12),point)
    assert.deepEqual(replay.resolve(point.anchor),{x:glove.x,y:glove.y})
   }
   assert.equal(map.hit(-1200,50).zone,'miss')
   assert.throws(()=>restore({...saved,seq:-3}))
   assert.throws(()=>restore({...saved,kind:'unknown'}))
  }
 }
})
test('shot review joins asynchronous timings across storage pages and seeks by local capture time',()=>{
 const punch={type:'punch',number:2,at:1000,hand:'right',braced:true,braceReason:'sequence',zone:'head',decision:{judged:0},
  contact:{sampleCaptureMs:12000},receiptMs:12130}
 const shots=shotsIn([{events:[{type:'shotTiming',number:2,estimatedOutMs:173,visibleSpeed:2.4},punch]},
  {events:[{type:'recovery',number:2,returnMs:220},{type:'punch',number:1},{type:'shotReceipt',number:2},
   {type:'shotTiming',number:3},{type:'pause'}]}])
 assert.equal(shots.length,2)
 assert.equal(shots[0].punch.number,1)
 const r=describeShot(shots[1])
 assert.equal(r.status,'Braced')
 assert.equal(r.extension,'~170 ms')
 assert(r.speed.includes('2.4'))
 assert.equal(r.recovery,'~220 ms')
 assert.equal(r.marks,0)
 assert(shots[1].receipt)
 const clips=[{startedMs:1000,stoppedMs:8510,bytes:930},{startedMs:9300,stoppedMs:27700,bytes:1069}]
 assert.deepEqual(clipPosition(punch,clips),{index:1,time:2.7})
 assert.deepEqual(clipPosition({receiptMs:3000},clips),{index:0,time:2})
 assert.equal(clipPosition({receiptMs:8800},clips),null)
 assert.equal(clipPosition(punch,[]),null)
})

test('older braced shots never get clean-shot praise or an invented reason',()=>{
 for(const braceReason of [undefined,null,'unrecognised','toString','__proto__']){
  const r=describeShot({punch:{braced:true,counter:true,number:7,at:5000,braceReason}})
  assert.equal(r.status,'Braced')
  assert.match(r.advice,/less damage/)
  assert.doesNotMatch(r.advice,/clean|opening|shoulder|same hand/i)
 }
})

test('a long run at the ribs draws a delayed step and a change of height lets the rival reset',()=>{
 for(const level of ['amateur','club','pro']){
  const m=new RingMemory(level)
  let t=0
  for(const [i,dt] of [712,980,790,1020,1350,760,890].entries()){
   t+=dt
   m.learn({x:i%2?.09:-.16,y:1.5},i%2?'left':'right',t)
   if(i<6)assert.equal(m.move(t+510),0)
  }
  assert.equal(m.move(t),0)
  assert.equal(m.move(t+160),0)
  const position=m.move(t+650)
  if(level==='amateur')assert.equal(position,0)
  else assert(position>.8)
  m.learn({x:.35,y:.25},'left',t+650)
  assert.equal(m.move(t+650),position)
  assert.equal(m.move(t+1200),0)
 }
})

test('the hand indicators share the judge’s timing after a tuck, high guard and punch',()=>{
 const g=bout('fight',{level:'club'})
 const up={guard:[true,true],coverage:{tight:true,low:[false,false]}}
 g.readDefense(up)
 assert(!g.blockWindow().tight)
 g.time=90;g.readDefense(up)
 assert(g.blockWindow().tight&&g.blockWindow().ready)
 g.duck=true
 assert(!g.blockWindow().tight)
 const low={guard:[false,true],coverage:{low:[true,false]}}
 g.readDefense(low)
 assert(!g.blockWindow().ribs[0])
 g.time=185;g.readDefense(low)
 assert(g.blockWindow().ribs[0])
 g.lastThrow=60
 assert(!g.blockWindow().ready)
 g.time=268;g.readDefense(low)
 assert(g.blockWindow().ready)
 g.stamina=8
 assert(!g.blockWindow().ready)
})
