import test from 'node:test'
import assert from 'node:assert/strict'
import {Bout} from '../rivals.js'
import {WorkoutRound} from '../career/round.js'

const shell={guard:[true,true],lean:0,duck:false}
const real={observations:4,visibility:.95,commitment:.85,excursion:1.7,elbowTravel:1.1,reach:.94}
const faint={...real,commitment:.2,excursion:.2,elbowTravel:.06,reach:.55}
const strike=(hand,more={})=>({type:'strike',hand,style:'straight',aim:{x:0,y:.1},contact:{zone:'head',blocked:false},...real,...more})
// Runs a body shot into him, with something done this long before it lands.
function belly({level='amateur',before=1000,act,pose=shell,kind='body'}={}){
 const g=new Bout({level,seed:12,rival:'rook',seconds:120})
 const set=(phase,until)=>{g.phase=phase;g.start=g.time;g.until=until;g.adaptAt=Infinity}
 set('stalk',1e6)
 while(g.time<12000-before)g.step(40,shell)
 act?.(g);g.drain()
 set('stalk',1e6)
 while(g.time<11000)g.step(40,shell)
 g.attackKind=kind;g.attackHand='left';g.attackSeries=1;set('windup',12000)
 while(g.time<12010)g.step(20,typeof pose==='function'?pose(g):pose)
 return g.drain().find(e=>['hurt','block','dodge'].includes(e.type))
}
const punch=(more,hand='right')=>g=>g.step(20,shell,[strike(hand,more)])
test('on easy both fists up stop a body shot for a player who is working',()=>{
 assert.equal(belly({act:punch()}).type,'block')
 assert.equal(belly({act:punch(),before:2600}).type,'block')
 for(const move of [{lean:.9},{duck:true}])assert.equal(belly({before:2000,act:g=>{g.step(40,{...shell,...move});g.step(400,shell)}}).type,'block')
})
test('standing still behind the guard, or only twitching, leaves the ribs open',()=>{
 assert.equal(belly().type,'hurt')
 assert.equal(belly({act:punch(),before:4000}).type,'hurt')
 assert.equal(belly({act:punch(faint)}).type,'hurt')
 for(const guard of [[true,false],[false,true],[false,false]])assert.equal(belly({act:punch(),pose:{...shell,guard}}).type,'hurt')
})
const short={commitment:.31,excursion:.6}
// Punches at these times before the body shot lands, each full or read short by the camera.
const series=list=>g=>{for(const [before,more] of list){while(g.time<12000-before-20){g.until=1e6;g.step(20,shell)}g.until=1e6;g.step(20,shell,[strike('left',more)])}}
test('a real punch the camera reads as weak still counts as working, a run of them does not',()=>{
 const full=[[4800,{}],[4300,{}],[3800,{}]]
 assert.equal(belly({before:5000,act:series(full)}).type,'hurt')
 const seen=belly({before:5000,act:series([...full,[2000,short]])})
 assert.equal(seen.type,'block');assert(seen.decision.idleMs<=2020)
 assert.equal(belly({before:9000,act:series([...full.map(([t])=>[t+4000,{}]),...[7000,6200,5400,4600,3800,3000,2200,1400].map(t=>[t,short])])}).type,'hurt')
})
test('a camera dropout during a body shot does not run out his time',()=>{
 const g=new WorkoutRound({kind:'fight',level:'amateur',seed:5,rival:'rook',seconds:120})
 const set=(phase,until)=>{g.phase=phase;g.start=g.time;g.until=until;g.adaptAt=Infinity}
 set('stalk',1e6)
 while(g.time<8000)g.step(20,shell)
 g.step(20,shell,[strike('right')]);set('stalk',1e6)
 while(g.time<9300)g.step(20,shell)
 g.attackKind='body';g.attackHand='left';set('windup',g.time+1100)
 while(g.progress<.8)g.step(20,shell)
 g.drain();g.resume()
 let end
 while(!(end=g.drain().find(e=>['hurt','block'].includes(e.type))))g.step(20,shell)
 assert.equal(end.type,'block')
})
test('a punch reported just before impact does not open a guard that is seen up on easy',()=>{
 const late=(level,kind,after)=>{
  let done=false
  return belly({level,kind,pose:g=>{if(!done&&g.time>=11900){done=true;punch()(g)}return done?after:shell}}).type
 }
 for(const kind of ['straight','hook']){
  assert.equal(late('amateur',kind,shell),'block',kind)
  assert.equal(late('amateur',kind,{...shell,guard:[true,false]}),'hurt',kind)
  for(const level of ['club','pro'])assert.equal(late(level,kind,shell),'hurt',level+' '+kind)
 }
})
test('a body shot on the guard moves him a little, a covered rib or a duck does not',()=>{
 const high=belly({act:punch()}),low=belly({act:punch(),pose:{guard:[false,true],lean:0,duck:false,coverage:{low:[true,false]}}})
 assert(high.damage>0&&high.damage<1)
 assert.equal(low.type,'block');assert.equal(low.damage,0)
})
test('club and pro body shots still go under a high guard',()=>{
 for(const level of ['club','pro'])assert.equal(belly({level,act:punch()}).type,'hurt')
})
test('on easy a fist that is back up covers at once, whatever the camera thought it threw',()=>{
 for(const [level,type] of [['amateur','block'],['club','hurt'],['pro','hurt']]){
  for(const more of [faint,{contact:{zone:'miss',blocked:false}}]){
   let done=false
   const pose=g=>{if(!done&&g.time>=11800){done=true;punch(more,'left')(g)}return shell}
   assert.equal(belly({level,kind:'straight',pose}).type,type,level)
  }
 }
})
test('a fist that is still out after a punch does not cover on easy',()=>{
 let done=false
 const pose=g=>{if(!done&&g.time>=11800){done=true;punch()(g)}return done?{...shell,guard:[true,false]}:shell}
 assert.equal(belly({kind:'hook',pose}).type,'hurt')
})
test('the count after a knockdown is not held against him',()=>{
 for(const his of [true,false]){
  const g=new WorkoutRound({kind:'fight',level:'amateur',rival:'rook',seed:12,seconds:120})
  while(g.time<9000)g.step(40,shell)
  g.goDown(his)
  while(g.count)g.step(40,shell)
  assert(g.blockWindow().shell)
 }
})
// Whole rounds: what a player who only holds both fists up goes through.
function still(kind,rival,seed,level='amateur',every=0){
 const g=new WorkoutRound({kind,rival,seed,level,seconds:120,...(kind==='spar'?{focus:'open'}:{})}),log=[]
 let next=every||Infinity,i=0
 while(!g.done){
  const due=g.time>=next?[strike(i++%2?'left':'right')]:[]
  if(due.length)next=g.time+every
  g.step(40,shell,due);log.push(...g.drain())
 }
 const n=t=>log.filter(e=>e.type===t).length
 return {hurt:n('hurt'),attacks:n('hurt')+n('block')+n('dodge'),won:g.summary().won}
}
test('holding both fists up all round keeps getting touched and never wins, working behind them is nearly safe',()=>{
 const rounds=[]
 for(const kind of ['spar','fight','guard'])for(const rival of ['rook','atlas','reece','gate'])for(const seed of [1,2,3])
  rounds.push([still(kind,rival,seed),still(kind,rival,seed,'amateur',1300)])
 const hits=i=>rounds.reduce((n,r)=>n+r[i].hurt,0)/rounds.length
 assert(hits(0)>=3,String(hits(0)))
 assert(hits(1)<.15*hits(0),hits(1)+' '+hits(0))
 assert(!rounds.some(r=>r[0].won))
})
