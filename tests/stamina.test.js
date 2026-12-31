import test from 'node:test'
import assert from 'node:assert/strict'
import {Spar} from '../spar.js'
import {Bout,roster} from '../rivals.js'
import {WorkoutRound} from '../career/round.js'
import {LiveLesson} from '../tutorial.js'
import {price,force,LOW,spare} from '../stamina.js'

const shell={guard:[true,true],lean:0,duck:false}
const down={guard:[false,false],lean:0,duck:false}
const full={observations:3,visibility:.9,commitment:.9,excursion:1.8,elbowTravel:1.2,reach:.95}
const heights={head:.1,chest:.9,body:1.6}
const strike=(hand,zone='head',opts={})=>({type:'strike',hand,style:zone==='body'?'body':'straight',strength:.9,
 aim:{x:hand==='left'?-.15:.15,y:heights[zone]},contact:{zone,pad:+(hand==='right'),blocked:false},...full,...opts})
const go=(g,ms,events=[],pose=shell)=>{g.step(ms,pose,events);return g.drain()}
const drills=['bag','pads','pair','ladder','guard','counter']
const round=(kind,opts={})=>new WorkoutRound({kind,seconds:120,rival:'reece',seed:77,...opts})
function work(g,perMinute,ms,zone=i=>['head','chest','head','body'][i%4],pose=shell){
 const gap=60000/perMinute,end=g.time+ms,events=[]
 for(let i=0;g.time+gap<=end&&!g.done;i++)events.push(...go(g,gap,[strike(i%2?'right':'left',zone(i))],pose))
 return events
}

test('in every drill a punch is never tired, however hard he goes',()=>{
 for(const kind of drills){
  const g=round(kind)
  assert.equal(g.tireless,true)
  const shots=work(g,150,60000).filter(e=>e.type==='punch')
  assert(shots.length>140)
  assert(shots.every(e=>!e.tired&&!e.weak&&(e.damage>0||e.blocked)),kind)
  assert.equal(g.stamina,100)
  assert.equal(g.summary().fatigueShots,0)
 }
 for(const g of [round('spar',{focus:'open'}),round('spar',{focus:'levels'}),round('fight'),new Bout({seed:4})])assert.equal(g.tireless,false)
})
test('a tired punch in a fight still lands, hurts, scores and drains him, only less',()=>{
 const shot=stamina=>{
  const g=round('fight')
  go(g,880);g.stamina=stamina;g.opponentStamina=80
  const events=go(g,20,[strike('left','body')]),p=events.find(e=>e.type==='punch'),hit=events.find(e=>e.type==='hit')
  return {p,hit,wind:80-g.opponentStamina,combo:g.combo}
 }
 const fresh=shot(100),tired=shot(5)
 assert(!fresh.p.tired&&tired.p.tired)
 assert(!tired.p.weak)
 assert.deepEqual(tired.p.decision.weakReasons,[])
 assert(tired.hit.damage>.25*fresh.hit.damage&&tired.hit.damage<.7*fresh.hit.damage)
 assert(tired.hit.delta>0&&tired.hit.delta<fresh.hit.delta)
 assert(tired.wind>0&&tired.wind<fresh.wind)
 assert.equal(tired.combo,1)
})
test('tired punches share out marks, a little less for each bit of tiredness and never nothing',()=>{
 const marks=stamina=>{
  const g=new Bout({seconds:120,seed:3})
  for(let i=0;i<20;i++)g.emit('punch',{number:i,tired:stamina<LOW,decision:{force:force(stamina),intensity:.9,prepared:true,weakReasons:[]}})
  assert.equal(g.card.worked,20)
  return g.card.you
 }
 assert.equal(marks(LOW),40)
 assert(marks(LOW-1)>=36)
 assert(marks(12)<30&&marks(12)>marks(0))
 assert(marks(0)>=7,String(marks(0)))
})
test('forty seconds of all-out punching keeps full power, and beyond that it fades without a cliff',()=>{
 const power=(perMinute,ms)=>{
  const g=new Bout({seconds:120,seed:12})
  g.advance=function(dt,resolve){this.lives=this.maxLives;this.hp=this.maxhp;return Bout.prototype.advance.call(this,dt,resolve)}
  const shots=work(g,perMinute,ms).filter(e=>e.type==='punch')
  return shots.map(e=>e.decision.force)
 }
 assert(power(70,110000).every(f=>f===1))
 assert(power(110,40000).every(f=>f===1))
 const late=power(130,110000).slice(-40)
 assert(Math.min(...late)>.6)
 const flail=power(300,60000).slice(-80)
 assert(Math.max(...flail)<.5)
 for(let s=1;s<=LOW;s++){
  assert(force(s)>force(s-1)&&force(s)-force(s-1)<.05)
  assert(price(s,6)>price(s-1,6))
 }
 assert.equal(force(LOW),1);assert(force(0)>=.2)
})

const stand=(rival,seed,hit,every=1100)=>{
 const g=round('spar',{focus:'open',rival,seed}),log=[]
 let next=900,i=0
 while(!g.done){
  const due=hit&&g.time>=next?[strike(i%2?'right':'left',hit(i++))]:[]
  if(due.length)next=g.time+every
  for(const e of go(g,40,due))log.push({...e,wind:g.opponentStamina,winded:g.winded})
 }
 return {g,log}
}
test('an opponent never punches himself out, so his habits last to the bell',()=>{
 let follow=0,late=0,feints=0
 for(const rival of ['reece','albie','vale','rook'])for(const seed of [1,2,3]){
  const {log}=stand(rival,seed)
  assert(!log.some(e=>e.type==='winded'))
  assert(log.every(e=>e.wind>=25))
  const w=log.filter(e=>e.type==='windup'&&e.follow)
  follow+=w.length;late+=w.filter(e=>e.at>60000).length
  feints+=log.filter(e=>e.type==='feint'&&e.at>60000).length
 }
 assert(follow/12>10,String(follow));assert(late>follow*.35);assert(feints>5)
})
test('body shots or a flurry take his wind, a steady jab does not',()=>{
 const count=(hit,every)=>[1,2,3,4].map(seed=>stand('reece',seed,hit,every).log.filter(e=>e.type==='winded').length)
 assert(count(()=>'head',1000).every(n=>n===0))
 for(const n of count(i=>i%3?'body':'head',900))assert(n>=1&&n<=6,String(n))
 for(const n of count(i=>['head','chest','head','head','chest'][i%5],480))assert(n>=1&&n<=6,String(n))
})
test('on easy one real flurry at the head takes his wind, harder opponents need body shots too',()=>{
 const spells=(level,seed)=>{
  const g=round('spar',{focus:'open',level,rival:'reece',seed})
  let next=900,i=0,n=0
  while(!g.done){
   const flurry=g.time>40000&&g.time<49000,due=g.time>=next?[strike(i++%2?'right':'left','head',{contact:undefined,aim:{x:.1-.2*(i%2),y:.05*(i%5)}})]:[]
   if(due.length)next=g.time+(flurry?520:1250)
   n+=go(g,40,due).filter(e=>e.type==='winded').length
  }
  return n
 }
 for(const seed of [1,2,3,4,5,6]){
  const n=spells('amateur',seed)
  assert(n>=1&&n<=2,String(n))
  assert.equal(spells('pro',seed),0)
 }
})
test('winded is short and visible: hands down, one slow punch at a time, then he gets his breath back',()=>{
 for(const level of ['amateur','club','pro']){
  const g=round('spar',{focus:'open',level})
  go(g,880);g.opponentStamina=3
  const events=go(g,20,[strike('left','body')])
  assert(events.find(e=>e.type==='winded').until>g.time)
  assert(g.winded&&g.opponentStamina<5)
  const start=g.time
  let last=g.opponentStamina,open=0,n=0,swings=0
  while(g.winded){
   for(const e of go(g,40)){assert.notEqual(e.type,'feint');if(e.type==='windup')assert(!e.follow)}
   assert(g.opponentStamina>=last-.01);last=g.opponentStamina
   if(g.time-start>400){n++;swings+=g.phase==='windup';open+=!g.opponentGuard.some(Boolean)}
  }
  assert(g.time-start>=3000&&g.time-start<=6500)
  assert.equal(open,n);assert(swings>0)
  assert(g.opponentStamina>60)
 }
})
test('nothing he throws at a winded opponent is blocked, even when the picture has it on a lowered glove',()=>{
 for(const [zone,y] of [['head',.1],['chest',.9],['body',1.6]]){
  const g=round('spar',{focus:'open'})
  go(g,880);g.opponentStamina=3;go(g,20,[strike('left','body')])
  assert(g.winded)
  const e=go(g,400,[strike('right','head',{aim:{x:.15,y},contact:{zone:'glove',hand:'left',blocked:true}})])
  assert(!e.some(e=>e.type==='blocked'))
  assert.equal(e.find(e=>e.type==='hit').zone,zone)
 }
})
test('taking his wind buys a real opening before he can punch again',()=>{
 for(const rival of ['reece','rook','vale'])for(const seed of [1,2,3]){
  const g=round('spar',{focus:'open',rival,seed})
  go(g,700);g.opponentStamina=3
  assert.equal(g.phase,'stalk')
  go(g,20,[strike('left','body')])
  const start=g.time,seen=[]
  assert(g.winded)
  for(let i=0;i<8;i++)seen.push(...go(g,170,i%2?[strike('left','head',{contact:{zone:'miss'}})]:[strike('right','body')]))
  assert(!seen.some(e=>e.type==='windup'&&e.at-start<1200))
 }
})
test('the second and third punch of a combination hurt less than the first',()=>{
 const taken=follow=>{
  const g=new Bout({level:'amateur',seed:9,rival:'reece'})
  g.step(100,down)
  g.attackSeries=follow;g.attackKind='straight';g.attackHand='left'
  g.phase='windup';g.lives=g.maxLives
  g.defend()
  return g.maxLives-g.lives
 }
 assert(taken(2)<.6*taken(1)&&taken(2)>.25*taken(1))
 assert.equal(taken(3),taken(2))
})
test('the less breath he has, the softer he hits',()=>{
 const taken=wind=>{
  const g=new Bout({level:'amateur',seed:9,rival:'reece'})
  g.step(100,down)
  g.attackKind='straight';g.attackHand='left';g.attackSeries=1
  g.phase='windup';g.lives=g.maxLives;g.opponentStamina=wind
  g.defend()
  return g.maxLives-g.lives
 }
 assert(taken(100)>taken(65)&&taken(65)>taken(spare))
 assert(taken(spare)>.6*taken(100))
 assert.equal(taken(0),taken(spare))
})
// A spent player: he throws at his usual pace but stops only some of the punches.
function leaky(level,stops,rival,seed){
 const g=round('spar',{focus:'open',level,rival,seed})
 let r=seed*7919+47>>>0
 const u=()=>(r=(Math.imul(1664525,r)+1013904223)>>>0)/4294967296
 let next=700,i=0,serial=-1,plan=false
 while(!g.done){
  if(g.phase==='windup'&&g.serial!==serial){serial=g.serial;plan=u()<stops}
  const up=plan&&g.phase==='windup'&&g.until-g.time<420,events=[]
  if(g.time>=next&&!up){
   const zone=['head','head','chest','head','body','head'][i%6],on=zone!=='body'&&g.opponentGuard[i%2]&&u()<.6
   events.push(strike(i++%2?'right':'left',zone,{commitment:.7,excursion:1,elbowTravel:.7,drive:{score:.75,shift:.04,motion:.1},
    contact:u()<.09?{zone:'miss'}:{zone:on?'glove':zone,blocked:on}}))
   next=Math.max(next+60000/47*(.7+.6*u()),g.time+60)
  }
  const body=['body','uppercut'].includes(g.attackKind)
  g.step(17,{guard:[up,up],lean:up&&body&&g.until-g.time<300?.95:0,duck:false,coverage:{tight:up,low:[false,false]}},events)
  g.drain()
 }
 return g
}
test('a tired player who lets punches through is not knocked down while he is winning',()=>{
 for(const [level,stops,least] of [['amateur',.3,95],['club',.5,88]]){
  const all=roster.flatMap(rival=>Array.from({length:20},(_,i)=>leaky(level,stops,rival,(i+1)*1013)))
  const won=all.filter(g=>g.won).length
  assert(won>=least,level+' '+won)
  assert(all.reduce((n,g)=>n+g.hitsTaken,0)/100>15)
 }
})
test('the bag, the pads and the staged lesson never leave anyone winded',()=>{
 for(const kind of ['bag','pads'])assert(!work(round(kind),150,60000,()=>'body').some(e=>e.type==='winded'))
 const t=new LiveLesson({seed:3})
 t.opponentStamina=2
 go(t,300,[strike('left','body')])
 assert(!t.winded)
})
test('relentless flailing with nothing behind it or no guard still loses',()=>{
 const empty={commitment:.2,excursion:.2,elbowTravel:.06,reach:.55}
 for(const level of ['amateur','club','pro'])for(const seed of [5,6,7,8]){
  for(const [shape,pose] of [[empty,shell],[empty,down],[{},down]]){
   const g=new Bout({level,seed,seconds:120,rival:'reece'})
   for(let i=0;!g.done;i++)go(g,50,i%4?[]:[strike(i%8?'left':'right','head',shape)],pose)
   assert(!g.won,level+seed+JSON.stringify(shape))
  }
 }
})
