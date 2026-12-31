import test from 'node:test'
import assert from 'node:assert/strict'
import {Effort} from '../career/effort.js'
import {Heights,padGoal,padInstructions,padProgress,outstanding} from '../career/pads.js'
import {WorkoutRound,resultFor} from '../career/round.js'
import {SparWork} from '../career/camp.js'
import {Bout} from '../rivals.js'
import {ruling} from '../career/judging.js'
import {cornerAdvice} from '../career/interval.js'
import {roundRow} from '../career/book.js'
import {describeShot} from '../review-round.js'
import {caption} from '../career/tape.js'
import {stations} from '../career/round.js'
import {work} from '../career/camp.js'

const shell={guard:[true,true],lean:0,duck:false}
const down={guard:[false,false],lean:0,duck:false}
const make=(kind,opts={})=>new WorkoutRound({kind,seconds:60,rival:'rook',seed:682,...opts})
const zones=[['head',.1],['chest',.9],['body',1.5]]
const strike=(hand,opts={})=>{
 const {pad=hand==='left'?0:1,zone='head',y=zones.find(z=>z[0]===zone)[1],...rest}=opts
 return {type:'strike',hand,style:'straight',strength:.85,aim:{x:pad?.22:-.22,y},contact:{zone,pad,blocked:false},...rest}
}
const faint={observations:3,visibility:.9,commitment:.2,excursion:.1,elbowTravel:.1,reach:.9}
const full={observations:3,visibility:.9,commitment:.9,excursion:1.8,elbowTravel:1.2,reach:.95}
const go=(g,ms,events=[],pose=shell)=>{g.step(ms,pose,events);return g.drain()}

test('one poorly seen punch among full ones counts, a run of them does not',()=>{
 const reasons=k=>({weak:!!k,decision:{weakReasons:k?[k]:[]}})
 const run=list=>{const e=new Effort();return list.map(k=>e.counts(reasons(k)))}
 assert.deepEqual(run(['','','lowCommitment','','shortStroke']),[true,true,true,true,true])
 assert.deepEqual(run(Array(6).fill('lowCommitment')),Array(6).fill(false))
 assert.deepEqual(run(['','','spike','spike','spike']),[true,true,true,true,false])
 assert.deepEqual(run(['tired','rushed','push']),[true,true,true])
})
test('tired, rushed and one half-seen punch all count in a drill, a miss does not',()=>{
 const g=make('bag')
 go(g,400,[strike('left',full)]);go(g,400,[strike('right',full)])
 const e=go(g,400,[strike('left',faint)])
 assert(e.find(e=>e.type==='punch').weak)
 assert.equal(e.find(e=>e.type==='punch').decision.counted,true)
 assert.equal(g.achieved,3)
 go(g,90,[strike('right',full)])
 assert.equal(g.achieved,4)
 g.stamina=3
 const late=go(g,400,[strike('left',full)]).find(e=>e.type==='punch')
 assert(!late.weak&&!late.tired&&late.damage>0)
 assert.equal(g.achieved,5)
 go(g,400,[strike('right',{...full,contact:{zone:'miss',pad:undefined}})])
 assert.equal(g.achieved,5)
})
test('a low mark is a hit clearly lower than your own recent high ones, wherever the camera puts them',()=>{
 for(const base of [-1.1,-.4,.2,.8]){
  const g=make('pads')
  go(g,500,[strike('left',{y:base})]);go(g,500,[strike('left',{y:base+.1})])
  assert.equal(g.pad.high,2)
  const e=go(g,500,[strike('right',{zone:'body',y:base+.2})])
  assert.equal(g.pad.low,0);assert.equal(e.find(e=>e.type==='punch').mark,undefined)
  const low=go(g,500,[strike('right',{zone:'body',y:base+.5})]).find(e=>e.type==='punch')
  assert.equal(g.pad.low,1)
  assert.equal(low.mark,'low');assert.equal(low.markBasis,'height')
 }
})
test('height that never reads lower still earns the low mark on every third low pad hit',()=>{
 const g=make('pads')
 go(g,500,[strike('left',{y:-.3})])
 const marks=[]
 for(let i=0;i<6;i++)marks.push(go(g,500,[strike('right',{zone:'chest',y:-.3})]).find(e=>e.type==='punch').markBasis)
 assert.deepEqual(marks,[undefined,undefined,'count',undefined,undefined,'count'])
 assert.equal(g.pad.low,2)
})
test('pads clear on hits and both heights, never on a clean percentage',()=>{
 for(const kind of ['pads','pair','ladder'])for(const seconds of [60,90,120,180]){
  const g=make(kind,{seconds}),spec=padGoal(kind,seconds)
  assert.equal(spec.minimum,0)
  assert.equal(spec.needed,seconds>=90&&kind!=='ladder'?2:1)
  assert(!/%/.test(padInstructions(kind,seconds)+padProgress(spec)+outstanding({...spec,high:2})))
  const gap=Math.min(1100,g.end/(g.goal*4+20))
  let made=0
  for(let i=0;!g.pad.qualified&&!g.done;i++){
   if(i%2)go(g,gap/2,[strike('left',{contact:{zone:'miss'}})])
   const z=i%2?'head':'body'
   made+=go(g,gap,[strike(i%2?'left':'right',{zone:z,pad:i%2?0:1})]).filter(e=>e.made).length
  }
  assert(g.pad.qualified,kind+seconds)
  assert.equal(made,1)
  g.finish('bell');assert(resultFor(g.summary(),1).won)
 }
 const g=make('pads')
 for(let i=0;i<g.goal+3;i++)go(g,400,[strike(i%2?'left':'right',{zone:'head'})])
 assert(!g.pad.qualified)
 assert.match(outstanding(g.pad),/Low pad/)
})
test('a one-two is two hands, or two pads, inside two seconds and survives a punch that did not land',()=>{
 const pair=(a,b,gap,between=[])=>{
  const g=make('pair')
  go(g,300,[a]);for(const e of between)go(g,gap/4,[e])
  go(g,gap-between.length*gap/4,[b])
  return g.achieved
 }
 const l=strike('left'),r=strike('right')
 assert.equal(pair(l,r,1900),1)
 assert.equal(pair(l,r,2100),0)
 assert.equal(pair(l,strike('right',{pad:0}),700),1)
 assert.equal(pair(l,strike('left',{pad:1}),700),1)
 assert.equal(pair(l,strike('left'),700),0)
 assert.equal(pair(l,r,1200,[strike('right',{contact:{zone:'miss'}})]),1)
})
test('a change of level is another pad or another height, however the punch height reads',()=>{
 const g=make('ladder')
 go(g,400,[strike('left',{pad:0,zone:'head',y:.2})])
 go(g,400,[strike('left',{pad:1,zone:'body',y:.2})]);assert.equal(g.achieved,1)
 go(g,400,[strike('left',{pad:1,zone:'chest',y:.2})]);assert.equal(g.achieved,2)
 go(g,400,[strike('right',{pad:1,zone:'chest',y:.9})]);assert.equal(g.achieved,2)
})
const defend=(g,pose)=>{
 while(!g.done&&g.phase!=='recover')go(g,Math.min(60,Math.max(1,g.until-g.time)),[],g.phase==='windup'&&g.progress>.725?pose:shell)
}
test('defence clears on blocks plus punches when the camera never sees a slip',()=>{
 for(const reply of [false,true]){
  const g=make('guard',{seconds:120})
  while(!g.done){
   defend(g,shell);if(g.done)break
   go(g,200,reply?[strike('left',{...full,contact:{zone:'glove',blocked:true,hand:'left'}})]:[])
   if(!g.done)go(g,Math.max(1,g.until-g.time))
  }
  assert(g.defended>=g.goal)
  assert.equal(g.evades,0)
  assert.equal(g.won,reply)
  const r=resultFor(g.summary(),g.time)
  assert.equal(r.won,reply)
  assert.equal(r.moves>=r.needMoves,reply)
 }
})
test('stopping his punch with your own counts as defending it',()=>{
 const g=make('guard')
 while(g.phase!=='windup'||g.progress<.3)go(g,20)
 const e=go(g,10,[strike('left',full)])
 assert(e.some(e=>e.type==='interrupt'))
 assert.equal(g.defended,0);assert.equal(g.achieved,1)
 assert.equal(g.replies,0);assert.equal(g.moves,1)
 assert.equal(make('guard',{seconds:120}).needMoves,30)
 assert.equal(resultFor(g.summary(),g.time).guarded,0)
})
test('one reply per opening counts, blocked, braced or half seen, but a miss does not',()=>{
 const reply=(...shots)=>{
  const g=make('counter',{seed:3})
  go(g,150,[strike('left',full)]);go(g,300,[strike('right',full)])
  defend(g,shell)
  assert(g.bonus)
  for(const s of shots)go(g,160,[s])
  return g.achieved
 }
 assert.equal(reply(strike('left',full)),1)
 assert.equal(reply(strike('left',{...full,contact:{zone:'glove',blocked:true,hand:'left'}}),strike('right',{...full,contact:{zone:'glove',blocked:true,hand:'left'}})),1)
 assert.equal(reply(strike('left',faint)),1)
 assert.equal(reply(strike('left',{...full,contact:{zone:'miss'}})),0)
})
test('camp drills reward skill twice and never require the camera to see it',()=>{
 const shot=(o={})=>({hand:'left',zone:'head',aim:{x:0,y:.1},at:100,...o,decision:{counted:true,guard:[false,false],...o.decision}})
 const value=(focus,...list)=>{const w=new SparWork(focus);for(const [type,e] of list)w.apply(type,e);return w.value}
 const p=o=>['punch',shot(o)]
 assert.equal(value('outside',p(),p({decision:{guard:[false,true]}})),3)
 assert.equal(value('balance',p({blocked:true}),p({hand:'right',braced:true})),1)
 assert.equal(value('double',p(),p({at:2000,hand:'right'})),1)
 assert.equal(value('double',p(),p({at:2200,hand:'right'})),0)
 assert.equal(value('levels',p({aim:{x:0,y:-.9}}),p({aim:{x:0,y:-.4}}),p({aim:{x:0,y:-.9}})),5)
 assert.equal(value('middle',p({aim:{x:0,y:-.9}}),p({aim:{x:0,y:-.4}}),p({zone:'chest',aim:{x:0,y:.8}})),5)
 assert.equal(value('move',p({reply:'block'}),p({reply:'dodge'}),p()),3)
 assert.equal(value('draw',['dodge',{}],['block',{}],p({reply:'block'}),p()),3)
 for(const focus of ['balance','levels','double','move','middle','outside','draw'])
  assert.equal(value(focus,p({missed:true,reply:'dodge'}),p({decision:{counted:false},reply:'dodge'})),0,focus)
})
test('a bout needs punches that touch him, not clean ones, and neither standing still nor ten a minute wins',()=>{
 for(const throws of [0,3,20,28]){
  const b=new Bout({seconds:120,seed:8})
  assert.equal(b.card.needed,24)
  for(let i=0;i<throws;i++)go(b,500,[strike(i%2?'left':'right',{...full,contact:{zone:'glove',blocked:i%3>0,hand:'left',...(i%3?{}:{zone:'head'})}})])
  b.card.you+=20
  b.hp=b.maxhp*.7;b.lives=b.maxLives
  b.finish('bell')
  assert.equal(b.card.worked,throws)
  assert.equal(b.won,throws===28)
 }
 const r={kind:'fight',minimum:15,worked:9,won:false,clean:4,judgeYou:9,judgeThem:4,dropsFor:0,dropsAgainst:0}
 assert.match(ruling(r),/9 of 15/)
 assert.match(ruling({...r,worked:undefined,minimum:5}),/4 of 5 clean/)
})
test('height reads against recent high punches only',()=>{
 const h=new Heights()
 assert.equal(h.lower(2),false)
 for(const y of [-.8,-.6,-.7])h.saw(y)
 assert.equal(h.lower(-.4),false);assert.equal(h.lower(-.25),true)
 for(let i=0;i<9;i++)h.saw(.3)
 assert.equal(h.lower(.2),false)
})
test('a half-seen punch that counts on the pads is reviewed as a hit, not as a mistake',()=>{
 const g=make('pads')
 go(g,400,[strike('left',full)]);go(g,400,[strike('right',full)])
 const e=go(g,400,[strike('left',faint)]).find(e=>e.type==='punch')
 assert(e.weak&&e.drill)
 assert.equal(describeShot({punch:e}).status,'Hit')
 assert.match(caption(e,null,'pads').headline,/Hit/)
 assert.equal(describeShot({punch:{...e,drill:undefined}}).status,'Light')
 assert.match(describeShot({punch:{...e,contact:{...e.contact,assisted:true}}}).advice,/close/i)
})
test('any light punch a drill counts is shown and reviewed as a hit, and one it does not count stays light',()=>{
 const run=(kind,focus,setup=()=>{})=>{
  const g=make('spar',{kind,focus,seed:3})
  go(g,150,[strike('left',full)]);go(g,300,[strike('right',full)])
  setup(g)
  const e=go(g,300,[strike('left',faint)])
  return {g,punch:e.find(e=>e.type==='punch'),hit:e.find(e=>e.type==='hit')}
 }
 for(const [kind,focus] of [['spar','balance'],['spar','levels'],['spar','double'],['spar','middle'],['spar','outside'],['bag'],['pads']]){
  const {punch,hit}=run(kind,focus)
  assert(punch.weak&&punch.decision.counted,focus)
  assert.equal(punch.drill,true,focus);assert.equal(hit.drill,true,focus)
  assert.equal(describeShot({punch}).status,'Hit')
  assert.doesNotMatch(caption(punch,null,kind).tip,/guard between|Extend/)
 }
 for(const [kind,focus] of [['spar','move'],['spar','draw'],['guard'],['counter']]){
  const plain=run(kind,focus)
  assert.equal(plain.punch.drill,undefined);assert.equal(plain.hit.drill,undefined)
  const reply=run(kind,focus,g=>defend(g,shell))
  assert.equal(reply.punch.reply,'block')
  assert.equal(reply.punch.drill,true);assert.equal(reply.hit.drill,true)
 }
 for(const [kind,focus] of [['spar','open'],['fight']]){
  const {punch,hit}=run(kind,focus)
  assert.equal(punch.drill,undefined);assert.equal(hit.drill,undefined)
  assert.equal(describeShot({punch}).status,'Light')
 }
})
test('a counter in a drill still reads as a counter',()=>{
 const e={type:'punch',number:3,hand:'left',at:900,zone:'head',drill:true,decision:{weakReasons:[]}}
 assert.match(describeShot({punch:{...e,counter:true}}).advice,/clean reply/)
 assert.match(describeShot({punch:{...e,guardBreak:true}}).advice,/broke through/)
 assert.equal(describeShot({punch:e}).advice,'It counts.')
})
test('screens say what the new rules ask for and still explain rounds saved under the old ones',()=>{
 const saved={kind:'guard',won:false,goal:16,value:18,evades:1,needMoves:3,thrown:20,clean:4,head:4,chest:0,body:0,guarded:18,attacks:20}
 assert.match(roundRow(saved,0),/1 \/ 3 evades/)
 assert.match(roundRow({...saved,moves:4,needMoves:13},0),/4 \/ 13 moves/)
 assert.match(cornerAdvice({...saved,moves:4,needMoves:13}),/punch/)
 assert.match(padProgress({high:3,low:0,needed:2,rate:45,minimum:55,qualified:false}),/need 55%/)
 const {open,...camp}=work,{spar,fight,...drills}=stations
 for(const {goal} of [...Object.values(drills),...Object.values(camp)])assert.doesNotMatch(goal,/clean|centre|second|%/i)
})
test('what to do fits on one line of the countdown',()=>{
 for(const {label,goal} of [...Object.values(stations),...Object.values(work)])assert(goal.split(/\s+/).length<=12,label+': '+goal)
})
