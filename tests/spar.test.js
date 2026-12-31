import test from 'node:test'
import assert from 'node:assert/strict'
import {Spar,levels} from '../spar.js'

const guard={guard:[true,true],duck:false,lean:0}
const open={guard:[false,false],duck:false,lean:0}
const punch=(hand,style='straight',strength=.8)=>({type:'strike',hand,style,strength})
const back=(hand,outMs=182)=>({type:'recover',hand,outMs,returnMs:296,samples:6,gapMs:63})
const press=(round,t,pose=guard,...events)=>{round.step(t,pose,events);return round.drain()}
function telegraph(seed=411,species=''){
 for(let n=seed;n<seed+90;n++){
  const r=new Spar({seed:n})
  press(r,r.until)
  if(species===''||r.attackKind===species){
   assert.equal(r.phase,'windup')
   return r
  }
 }
 throw Error('No '+species+' attack found')
}
function advance(r,ms,pose=guard){
 const target=r.time+ms
 while(!r.done&&r.time<target)r.step(Math.min(target-r.time,50),pose)
 return r.drain()
}

for(const hand of ['left','right'])test('opening '+hand+' lands immediately, no recovery or prompt required',()=>{
 const r=new Spar()
 const e=press(r,0,open,punch(hand))
 assert.deepEqual(e.map(e=>e.type),['punch','hit'])
 assert.ok(r.score>0&&r.hp<r.maxhp)
 const hp=r.hp,score=r.score
 press(r,300,open,{type:'reject',hand,reason:'late'})
 assert.equal(r.landed,1);assert.equal(r.thrown,1)
 assert.equal(r.hp,hp);assert.equal(r.score,score)
})
test('simultaneous hands, quick alternation and same-side followups all leave the glove',()=>{
 const r=new Spar({seed:98})
 const events=[...press(r,20,guard,punch('right'),punch('left')),
   ...press(r,140,guard,punch('right','hook')),
   ...press(r,161,guard,punch('right','uppercut'),punch('left','body',.16))]
 const outgoing=events.filter(e=>e.type==='punch')
 assert.deepEqual(outgoing.map(e=>e.hand),['right','left','right','right','left'])
 assert.deepEqual(outgoing.map(e=>e.style),['straight','straight','hook','uppercut','body'])
 assert.equal(outgoing.at(-1).strength,.16)
 assert.equal(r.thrown,5);assert.equal(r.landed+r.blocked,5)
 assert.equal(events.filter(e=>e.type==='hit'||e.type==='blocked').length,5)
 assert(!events.some(e=>e.type==='miss'||e.type==='cue'))
})
test('separate hand recovery associates with that hand and cannot add damage',()=>{
 const r=new Spar()
 press(r,100,open,punch('right'),punch('left'))
 const hp=r.hp,score=r.score
 const e=press(r,380,guard,back('left',210),back('right',175),back('right',320))
 assert.deepEqual(e.map(x=>x.type),['recovery','recovery'])
 assert.deepEqual(r.clean.map(x=>x.outMs),[175,210])
 assert.equal(hp,r.hp);assert.equal(score,r.score)
})
test('punching the guarded side has impact feedback and can wear down a cover',()=>{
 const r=telegraph()
 const i=r.opponentGuard.indexOf(true),hand=i?'right':'left'
 const before=r.opponentStamina
 const e=press(r,80,guard,punch(hand))
 assert.deepEqual(e.map(x=>x.type),['punch','blocked'])
 assert(r.opponentStamina<before)
 assert(r.hp<r.maxhp);assert.equal(r.blocked,1);assert.equal(r.landed,0)
 const b=press(r,180,guard,punch(hand,'body'))
 assert(b.some(e=>e.type==='hit'&&e.style==='body'))
 assert.equal(r.landed,1)
})
test('clean preemptive hit interrupts an attack and opens a follow-up',()=>{
 const r=telegraph()
 const e=press(r,300,guard,punch(r.attackHand))
 assert(e.some(x=>x.type==='interrupt'))
 assert.equal(r.phase,'stagger');assert.equal(r.interrupts,1)
 assert.equal(r.action,'open')
 press(r,255,open,punch('left','hook'))
 assert.equal(r.combo,2)
 assert.equal(r.landed,2)
 assert.equal(r.attacks,0)
})
test('a late punch still lands even if the opponent connects',()=>{
 const r=telegraph()
 const e=press(r,r.until-r.time+27,open,punch(r.attackHand))
 assert(e.some(x=>x.type==='hit'))
 assert(e.some(x=>x.type==='hurt'))
 assert.equal(r.landed,1)
 assert.equal(r.hitsTaken,1)
 assert.equal(r.interrupts,0)
})
for(const kind of ['straight','hook'])test('cover, duck or trade with a '+kind+' and counter freely',()=>{
 for(const control of ['hold','duck','drop']){
  const r=telegraph(234,kind)
  advance(r,r.until-r.time-390,control==='hold'?guard:open)
  const end=advance(r,390,{...(control==='hold'?guard:open),duck:control==='duck'})
  assert.equal(end.at(-1).type,{hold:'block',duck:'dodge',drop:'hurt'}[control])
  assert.equal(r.attacks,1)
  assert.equal(r.defended+r.hitsTaken,1)
  if(control==='duck')assert.equal(r.lives,r.maxLives)
  assert.equal(r.phase,'recover')
  const e=press(r,210,guard,punch('right'))
  assert.equal(e.at(-1).type,'hit')
  assert.equal(e.at(-1).counter,control!=='drop')
 }
})
test('a timely slip avoids a straight; leaning permanently cannot defeat every strike',()=>{
 for(const lean of [-.86,.86]){
  const r=telegraph(400,'straight'),p={...open,lean}
  advance(r,r.until-r.time-310,open)
  advance(r,310,p)
  assert.equal(r.slips,1)
  advance(r,9000,p)
  assert.equal(r.slips,1);assert(r.hitsTaken>0)
 }
})
test('pause and resume cannot clear a telegraph or player credit',()=>{
 const r=telegraph()
 press(r,100,open,punch(r.attackHand==='left'?'right':'left'))
 const {hp,thrown,time,attackKind,attackHand}=r
 r.resume()
 assert.equal(r.hp,hp);assert.equal(r.thrown,thrown);assert.equal(r.time,time)
 assert.equal(r.phase,'windup');assert.equal(r.progress,0)
 assert.equal(r.attackHand,attackHand);assert.equal(r.attackKind,attackKind)
 advance(r,r.until-r.time,guard)
 assert.equal(r.defended,1)
})
test('rapid spam loses power and guarding restores it without a cooldown lock',()=>{
 const r=new Spar()
 for(let k=0;k<16;k++)press(r,82,open,punch(k%2?'left':'right'))
 assert.equal(r.thrown,16)
 assert.equal(r.landed+r.blocked,16)
 assert(r.stamina<10);assert(r.staminaHits>0)
 advance(r,5200,guard)
 assert(r.stamina>65)
 assert(press(r,50,guard,punch('right')).some(e=>e.type==='punch'&&!e.weak))
})
test('time and results are final after bell, retirement or knockout',()=>{
 for(const reason of ['bell','retired','knockout','stopped']){
  const r=new Spar({seconds:60})
  if(reason==='bell')advance(r,60000)
  else r.finish(reason)
  assert.equal(r.reason,reason);assert.equal(r.won,reason==='knockout')
  const first=structuredClone(r.summary())
  r.drain()
  r.step(1200,open,[punch('left')]);r.finish('retired')
  assert.deepEqual(first,r.summary());assert.deepEqual(r.drain(),[])
 }
})
for(const level of Object.keys(levels))test(level+' at 15 to 60 fps. Every registered punch is resolved and every round finishes',()=>{
 for(const fps of [15,19,30,60]){
  const r=new Spar({level,seed:2843,seconds:60})
  let n=0,out=0,resolved=0
  for(let frame=0;frame<fps*61&&!r.done;frame++){
   const p=frame%Math.round(fps*.32)===0&&r.remaining>1000/fps
   const events=press(r,1000/fps,p?open:guard,...(p?[punch(n++%2?'right':'left')]:[]))
   out+=events.filter(e=>e.type==='punch').length
   resolved+=events.filter(e=>e.type==='hit'||e.type==='blocked').length
   assert(!events.some(e=>e.type==='cue'||e.type==='miss'))
  }
  assert(r.done);assert.equal(r.thrown,n)
  assert.equal(out,n);assert.equal(resolved,n)
  assert.equal(r.thrown,r.landed+r.blocked);assert.equal(r.attacks,r.defended+r.hitsTaken)
 }
})
test('defending without attacking, idle and relentless flailing do not win',()=>{
 for(const level of Object.keys(levels))for(const seed of [29,748,345295,45249,1104])for(const style of ['idle','block','flail']){
  const r=new Spar({level,seed,seconds:60})
  for(let i=0;i<1202&&!r.done;i++){
   r.step(50,style==='block'?guard:open,style==='flail'&&i%4===0?[punch(i%8?'left':'right')]:[])
  }
  assert(r.done);assert(!r.won)
 }
})
test('a tactical fighter can win by reading the opponent at each level',()=>{
 for(const level of Object.keys(levels)){
  const r=new Spar({level,seed:7802,seconds:60})
  let next=500
  for(let i=0;i<1202&&!r.done;i++){
   const t=r.time
   const moves=[]
   const dodge=r.phase==='windup'&&r.progress>.5
   if(t>=next&&r.phase!=='windup'&&r.stamina>27&&!r.opponentGuard.every(Boolean)){
    const hand=r.opponentGuard[0]?'right':'left'
    moves.push(punch(hand));next=t+560
   }
   r.step(50,{...guard,duck:dodge},moves)
  }
  assert(r.done);assert(r.won)
  assert(r.counters>3)
 }
})

const measured=(fields={})=>({type:'strike',hand:'left',style:'straight',
 aim:{x:-.10,y:.09},visibility:.9,sampled:true,speed:.68,commitment:.80,...fields})
test('weak or uncertain strikes always animate, yet cannot drain health',()=>{
 for(const [data,light] of [
   [{visibility:.249},true],[{visibility:.25},true],[{visibility:.449},true],[{visibility:.45},false],[{speed:.169},true],[{speed:.17},false],
   [{limit:'push'},true],[{limit:'reach'},true],[{limit:'spike'},true],
   [{sampled:false,speed:.13},true],[{sampled:false,speed:.57},false],[{commitment:.349},true],[{commitment:.35},false],
   [{commitment:.55,speed:.239},true],[{commitment:.56,speed:.239},false],
   [{commitment:.55,speed:.24},false],[{commitment:.1,speed:1},true]
 ]){
  const r=new Spar({seed:12})
  const events=press(r,10,guard,measured(data))
  assert.deepEqual(events.map(e=>e.type),['punch','hit'])
  for(const e of events)assert.equal(e.light,light,JSON.stringify(data))
  assert.equal(r.hp===r.maxhp,light)
  assert.equal(r.score===0,light)
  assert.equal(r.summary().lightHits,Number(light))
  assert.equal(r.summary().cleanHits,Number(!light))
  assert.equal(r.summary().headHits,1)
 }
})
test('contact follows the drawn zone and a missed punch still gets a visible swing and recovery',()=>{
 const r=new Spar({seed:885})
 for(const zone of ['head','chest','body','miss']){
  const events=press(r,270,guard,measured({contact:{zone,blocked:false}}))
  const [swing,impact]=events
  assert.equal(swing.type,'punch')
  assert.equal(impact.type,zone==='miss'?'miss':'hit')
  assert.equal(impact.zone,zone)
  assert.equal(impact.damage===0,zone==='miss')
  const [recovery]=press(r,40,guard,back('left'))
  assert.equal(recovery.landed,zone!=='miss')
 }
 const s=r.summary()
 assert.equal(s.missed,1);assert.equal(s.thrown,4);assert.equal(s.landed,3)
 assert.deepEqual([s.headHits,s.torsoHits,s.bodyHits],[1,1,1])
})
test('lowered arms and forearms never turn into scoring blows when the defender is exhausted',()=>{
 for(const [zone,up] of [['arm',true],['forearm',true],['glove',false]]){
  const r=new Spar({seed:3005})
  r.opponentGuard=[up,false];r.opponentStamina=0
  const contact={zone,blocked:true,hand:'left'}
  const e=press(r,35,guard,measured({style:'uppercut',contact}))
  assert.equal(e[1].type,'blocked')
  assert.equal(r.guardBreaks,0);assert.equal(r.landed,0)
 }
})
test('a genuine guard break cannot repeat on the very next shot',()=>{
 const r=new Spar({seed:3006})
 r.opponentGuard=[true,false];r.opponentStamina=0
 const shot=measured({contact:{zone:'glove',blocked:true,hand:'left'}})
 const first=press(r,10,guard,shot)
 assert(first[1].guardBreak)
 assert(r.winded)
 const open=press(r,400,guard,shot)
 assert.equal(open[1].type,'hit')
 assert(!open[1].guardBreak)
 r.windedUntil=r.time;r.opponentStamina=5;r.opponentGuard=[true,false]
 const guarded=press(r,400,guard,shot)
 assert.equal(guarded[1].type,'blocked')
 assert.equal(r.guardBreaks,1)
})
test('repeated placement lets a defender brace without cancelling any shot',()=>{
 const r=new Spar({level:'pro',seed:401})
 const shot=measured({contact:{zone:'head',blocked:false}})
 const hits=Array.from({length:5},()=>press(r,235,guard,shot).find(e=>e.type==='hit'))
 assert.deepEqual(hits.map(x=>x.braced),[false,false,false,false,true])
 assert(hits[4].damage<hits[3].damage*.4)
 assert(!hits[4].light)
 const body=press(r,235,guard,measured({aim:{x:.1,y:1.7},contact:{zone:'body',blocked:false}}))
 assert(!body[1].braced);assert.equal(r.landed,6)
})
test('a lone opening jab or continuous punches plus rapid duck toggles cannot win',()=>{
 for(const level of Object.keys(levels))for(const spam of [false,true]){
  const r=new Spar({level,seed:149,seconds:60})
  for(let n=0;!r.done&&n<1201;n++){
   const moves=n===0||spam&&n%2===0?[measured({hand:n%4?'right':'left'})]:[]
   press(r,50,{...guard,duck:n%6<3},...moves)
  }
  assert(r.done);assert(!r.won)
  assert(r.evades<r.attacks)
 }
})
test('varying the target or pace breaks a repeated high-low pattern',()=>{
 const r=new Spar({level:'club',seed:271})
 const shot=(i,wait=225)=>press(r,wait,guard,measured({
  hand:i%2?'right':'left',aim:{x:i%2?.13:-.13,y:i%2?1.65:.06},
  contact:{zone:i%2?'body':'head',blocked:false}
 }))[1]
 const events=Array.from({length:6},(_,i)=>shot(i))
 assert.deepEqual(events.map(e=>e.braced),[false,false,false,false,false,true])
 assert.equal(shot(6,391).braced,false)
 assert.equal(r.thrown,7)
})
test('a well-timed dodge preserves the counter against a familiar target',()=>{
 const r=new Spar({level:'pro',seed:822})
 const shot=measured({contact:{zone:'head',blocked:false}})
 for(let i=0;i<5;i++)press(r,215,guard,shot)
 advance(r,r.until-r.time)
 assert.equal(r.phase,'windup')
 advance(r,r.until-r.time-300)
 advance(r,300,{...open,duck:true})
 assert.equal(r.evades,1)
 const hit=press(r,150,guard,shot)[1]
 assert.equal(hit.counter,true)
 assert.equal(hit.braced,false)
})
