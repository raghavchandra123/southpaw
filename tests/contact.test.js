import test from 'node:test'
import assert from 'node:assert/strict'
import {contactFrame,focusContact} from '../career/contact.js'
import {trainingMap} from '../equipment.js'
import {snapshot,restore} from '../map-log.js'
import {RingHistory} from '../ring-history.js'
import {SparWork} from '../career/camp.js'
import {WorkoutRound} from '../career/round.js'
import {levelOf,nights} from '../career/calendar.js'
import {toRing} from '../strikes.js'

test('a redraw gap preserves the scored picture, with strict limits on exposure and history',()=>{
 const h=new RingHistory(),a={width:1170},b={width:1170},c={width:1170}
 h.paint(a,1400,[])
 h.paint(b,1550,[])
 h.paint(c,1620,[])
 for(const [exposure,now,map] of [[1500,1685,a],[1521,1650,c],[1612,1660,b],[1500,2101,c],[1686,1680,c]]){
  h.sample(now,exposure,now,c)
  assert.equal(h.resolve(now,c).map,map)
 }
 h.paint({width:960},1630,[])
 assert.equal(h.resolve(1685,c).map,c)
})

test('a replay marks the shot on the exact moving target the player faced',()=>{
 const map=trainingMap(1600,2412,{kind:'pair',time:5820,pattern:2})
 const aim={x:-1.2,y:1.05},point=toRing(aim,map.width)
 const contact={...map.hit(point.x,point.y,12),missDirection:map.missDirection(point.x,point.y),displayedAt:map.t}
 assert.equal(contact.zone,'miss')
 const e={type:'punch',missed:true,contact,aim}
 const frames=[{t:2333},{t:2412},{t:2582}]
 assert.equal(contactFrame({e,frames}),frames[1])
 assert.equal(contactFrame({e,frames:frames.slice(-1)}),null)
 assert.equal(contactFrame({e:{type:'hurt'},frames}),null)
 let depth=0,calls=0
 const ctx=new Proxy({save(){depth++},restore(){depth--},stroke(){calls++},
  createRadialGradient(){return {addColorStop(){}}}},{get:(t,k)=>t[k]??(()=>{})})
 const canvas={width:1600,height:900,getContext:()=>ctx}
 focusContact(canvas,{...map,t:2600},e)
 assert.equal(calls,0)
 focusContact(canvas,restore(snapshot(map)),e)
 assert.equal(calls,4)
 assert.equal(depth,0)
 focusContact(canvas,map,{...e,aim:{x:8,y:0}})
 assert.equal(calls,6)
 assert.equal(depth,0)
})

test('new one-two pad geometry round-trips without changing older shots',()=>{
 const seen=new Set()
 for(const v of [2,3,4,6])for(const width of [353,735,1600]){
  for(const time of [0,5533,5800,10059,22099,81191]){
   const m=trainingMap(width,1158,{v,kind:'pair',time,pattern:6})
   const replay=restore(snapshot(m))
   if(!time&&width===1600)seen.add(m.gloves[0].y)
   assert.deepEqual(replay.gloves,m.gloves)
   for(const g of m.gloves)for(const dx of [-28,0,35]){
    const at=[g.x+dx,g.y+.25*g.ry,12]
    assert.deepEqual(replay.hit(...at),m.hit(...at))
   }
  }
 }
 assert.equal(seen.size,2)
 const current=trainingMap(1200,216,{kind:'pair',time:9600})
 assert.equal(snapshot(current).v,6)
 assert.throws(()=>restore({...snapshot(current),kind:'bag'}))
})

test('sparring doubles use the camera interval and a pause clears an unfinished double',()=>{
 for(const fps of [15,18.78,24,30,60])for(const extra of [-1,0,1]){
  const f=1000/fps,g=new SparWork('double'),start=817.1
  const seen={zone:'head',aim:{x:0,y:.1},decision:{counted:true}}
  g.apply('punch',{...seen,at:Math.round(start+f),measuredAt:start})
  g.apply('punch',{...seen,at:Math.round(start+2000+(extra>0?0:2*f)),measuredAt:start+2000+extra*f})
  assert.equal(g.value,Number(extra<=0))
 }
 const g=new WorkoutRound({seconds:90,kind:'spar',focus:'double',rival:'rook',seed:246})
 const at=ms=>({at:ms,zone:'head',aim:{x:0,y:.1},decision:{counted:true}})
 g.spar.apply('punch',at(980))
 g.resume()
 g.spar.apply('punch',at(1200))
 assert.equal(g.achieved,0)
 g.spar.apply('punch',at(2050))
 assert.equal(g.achieved,1)
})

test('adaptive levels distinguish close decisions and one-sided scorecards',()=>{
 const history=(level,delta,night)=>{
  const score=10*nights[night-1].fights
  assert(score>0)
  return {night,level,lane:'pro',result:delta>0?'win':'loss',us:score+Math.min(0,delta),them:score-Math.max(0,delta)}
 }
 const classify=(...records)=>levelOf({history:records,difficulty:'story',episode:24})
 const three=(d)=>[3,5,7].map(n=>history('amateur',d,n))
 assert.equal(classify(...three(1)),'amateur')
 assert.equal(classify(...three(3)),'club')
 assert.equal(classify(history('pro',-1,20)),'pro')
 assert.equal(classify(history('pro',-7,20)),'club')
 assert.equal(classify(history('club',-7,20),...three(3)),'amateur')
 assert.equal(classify(history('club',-7,20),...three(3),history('amateur',3,8)),'club')
 assert.equal(classify(history('pro',-1,20),{lane:'pro',mixed:true,result:'loss'}),'pro')
})
test('a punch over a slow camera link is judged against the picture it was thrown at',()=>{
 for(const lag of [180,240,320,450,590]){
  const ring=new RingHistory(),maps=[]
  for(let i=0;i<=120;i++){const map={width:1200,t:i};maps.push(map);ring.paint(map,1000+i*8.34)}
  const at=1000+120*8.34,capture=at-lag
  const sample=ring.sample(50,capture,at,maps.at(-1))
  assert.equal(sample.basis,'capture',lag+' ms late')
  assert.equal(sample.map,maps[Math.floor((capture-1000)/8.34)])
  assert.equal(ring.resolve(50,maps.at(-1)).map,sample.map)
 }
})
