import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LiveLesson,reasons} from '../tutorial.js'
import {Spar} from '../spar.js'
const ready={valid:true,guard:[true,true]}
const down={valid:true,guard:[false,false]}
const hit=(zone='head',extra={})=>({type:'strike',hand:'left',aim:{x:0,y:zone==='head'?0:1},
 contact:{zone},excursion:.92,reach:.86,elbowTravel:.64,commitment:.63,drive:{score:.98},...extra})
function play(g,ms,pose=ready,shot=null){
 const events=[]
 while(ms>0&&!g.done){
  const dt=Math.min(ms,40)
  g.step(dt,pose,shot?[shot]:[]);ms-=dt;shot=null
  events.push(...g.drain())
 }
 return events
}
test('a sustained camera guard, head shot and return are separate requirements',()=>{
 const g=new LiveLesson()
 assert.equal(g.view().stage,1)
 play(g,500);play(g,300,{guard:[true,false]})
 assert.equal(g.view().title,'Raise your right hand')
 play(g,500);g.resume();play(g,400)
 assert(!g.success)
 play(g,2100)
 assert.equal(g.view().target,'head')
 play(g,1500,down,hit('chest'))
 assert.match(g.view().title,/chest/)
 play(g,1000,down,hit('head',{limit:'reach'}))
 assert.match(g.view().title,/Light/)
 play(g,2700,down,hit())
 assert.equal(g.view().title,'Head hit · back to guard')
 play(g,2750)
 assert.equal(g.view().stage,3)
})
test('the announced brace uses a real head contact, reduces damage and leaves the lower target open',()=>{
 const g=new LiveLesson()
 g.skip();g.skip()
 play(g,800,ready,hit('body'));assert(!g.success)
 play(g,600,ready,hit('head',{contact:{zone:'glove',blocked:true}}));assert(!g.success)
 const shots=play(g,3100,ready,hit()).filter(x=>x.type==='punch')
 assert.equal(shots[0].braceReason,'expectsHead')
 assert(shots[0].braced&&shots[0].damage>0&&shots[0].decision.resistance===.48)
 assert.equal(g.view().target,'chest')
 play(g,600,ready,hit());assert(!g.success)
 play(g,2700,ready,hit('body'))
 assert.equal(g.view().stage,5)
 assert.equal(g.summary().bracedHits,2)
 assert.equal(g.summary().lesson.passed.length,2)
})
for(const dodge of [false,true])test('camera lesson completes after a real '+(dodge?'slip':'block')+' and a timely reply',()=>{
 const g=new LiveLesson()
 play(g,2600);play(g,3000,ready,hit());play(g,3200,ready,hit())
 play(g,2700,ready,hit('chest'))
 assert.equal(g.index,4)
 play(g,3400)
 assert.equal(g.phase,'windup')
 const defense=play(g,600,dodge?{...down,lean:.87}:ready)
 assert(defense.some(e=>e.type===(dodge?'dodge':'block')))
 assert.equal(g.view().title,'Counter now')
 const result=play(g,2600,ready,hit())
 assert(result.some(e=>e.type==='hit'&&e.counter))
 assert.equal(g.reason,'complete')
 assert.equal(g.summary().lesson.passed.length,5)
 assert.equal(g.summary().lesson.skipped.length,0)
})
test('hurt, an expired window, early camera contact and pause never grant a counter',()=>{
 const g=new LiveLesson()
 for(let i=0;i<4;i++)g.skip()
 play(g,4100,down)
 assert.equal(g.hitsTaken,1);assert(!g.bonus)
 for(let k=0;k<240&&!g.bonus;k++)play(g,40)
 assert(g.bonus)
 play(g,50,ready,hit('head',{contact:{zone:'head',mapBasis:'capture',counterWindow:null}}))
 assert(!g.success)
 play(g,980);play(g,500,ready,hit());assert(!g.success)
 for(let k=0;k<240&&!g.bonus;k++)play(g,40)
 assert(g.bonus)
 g.resume();assert(!g.bonus)
 play(g,500,ready,hit());assert(!g.success)
 g.skip()
 assert.equal(g.reason,'practice');assert.equal(g.summary().lesson.passed.length,0)
})
test('unanswered prompts, misses and bursts time out without granting steps or a win',()=>{
 const g=new LiveLesson()
 g.skip()
 play(g,1100,down,hit('miss',{contact:{zone:'miss',missDirection:'High'}}))
 assert.match(g.view().hint,/lower/)
 for(let i=0;i<40;i++)play(g,100,down,hit('miss'))
 play(g,181000,down)
 assert.equal(g.reason,'practice');assert(!g.won)
 assert.equal(g.summary().lesson.passed.length,0)
})
test('varied medium-extension shots with visible shoulder movement escape a low-support sequence',()=>{
 const g=new Spar()
 for(let i=0;i<5;i++)play(g,600,ready,hit(i%2?'chest':'head',{drive:{score:.08}}))
 assert(g.clean.some(x=>x.braceReason==='lowSupport'))
 for(let i=0;i<16;i++){
  const punch=play(g,i%2?850:560,ready,hit(i%2?'chest':'head',{hand:i%2?'right':'left'})).find(x=>x.type==='punch')
  assert(!punch.decision.predictable)
  assert(!punch.braced)
 }
})
test('each braced hit explains what Rook read, even for a repeated full stroke',()=>{
 const g=new Spar()
 for(let i=0;i<5;i++)play(g,400,ready,hit())
 const b=g.clean.filter(q=>q.braced)
 assert.equal(b.length,1)
 assert.equal(b[0].braceReason,'target')
 assert(reasons[b[0].braceReason])
 assert.equal(g.summary().bracedHits,b.length)
})
test('a live guard cue requires a visible low free hand, ignores single frames and never reduces damage',()=>{
 for(const mode of ['visible','obscured','up','short','stale']){
  const g=new LiveLesson()
  g.skip()
  for(const t of [0,40,80,120]){
   const p=[]
   p[0]=[.5,.29,0,1];p[11]=[.48,.42,0,1];p[15]=[.55,.61,0,1]
   p[19]=[.54,.56,0,mode==='obscured'?.2:1]
   if(mode==='short'&&t<100)continue
   g.observe({p,t},{valid:true,ready:true,guard:[mode==='up',false]})
  }
  const a=play(g,40,down,hit('head',{hand:'right',measuredAt:mode==='stale'?300:120}))
  assert.equal(g.freeHand,mode==='visible'?'left':null)
  assert.equal(g.summary().lesson.guardNotes.length,mode==='visible'?1:0)
  assert.equal(a.find(x=>x.type==='punch').damage,2.3)
 }
})
const seen={...ready,legs:{ready:true,room:true}},blind={...ready,legs:{ready:false,room:false}},kick=(hand='left')=>({type:'strike',limb:'foot',hand,contact:{zone:'body'}})
const last=()=>{const g=new LiveLesson({kicks:true});for(let i=0;i<4;i++){g.success={until:0};g.passed.push('step');g.begin(i+1)};g.pass('Counter landed','',0);play(g,40,seen);return g}
test('with kicks on the lesson ends with a kick step, a picture for each leg and one word',()=>{
 const g=last();assert.equal(g.view().name,'Kick');assert.equal(g.view().stage,6);assert.equal(g.view().total,6)
 assert.deepEqual([g.view().title,g.view().hint,g.view().target],['Kick','',undefined])
 const legs=[]
 for(let i=0;i<2;i++){
  for(let k=0;k<60&&!g.kicks.calls.now;k++)play(g,40,seen)
  legs.push(g.kicks.calls.view(g).leg);assert.deepEqual(g.opponentGuard,[true,true]);assert.ok(g.kicks.calls.view(g).left>.9)
  const [e]=play(g,40,seen,kick(legs[i])).filter(e=>e.type==='punch');assert.equal(e.under,true)
 }
 assert.notEqual(legs[0],legs[1]);assert.equal(g.view().tone,'good')
 play(g,3000,seen);assert.equal(g.reason,'complete');assert.deepEqual([g.summary().lesson.passed.at(-1),g.summary().lesson.total],['Kick',6])
})
test('nobody gets stuck on the kick step or fails because of it',()=>{
 for(const [pose,limit] of [[seen,21000],[blind,8000],[ready,8000]]){
  const g=last(),from=g.time;play(g,limit,pose);assert.equal(g.reason,'complete');assert.ok(g.time-from<=limit)
  assert.deepEqual(g.summary().lesson.skipped,[]);assert.equal(g.summary().lesson.total,5,'and it is not counted as missing')
 }
 const skipped=last();skipped.skip();assert.equal(skipped.reason,'complete');assert.deepEqual(skipped.summary().lesson.skipped,[])
 const one=last();play(one,1500,seen);play(one,40,seen,kick());play(one,20000,seen);assert.equal(one.reason,'complete');assert.equal(one.summary().lesson.passed.at(-1),'Kick','one seen kick is enough')
 const late=last();late.time=late.end-300;play(late,1000,seen);assert.equal(late.reason,'complete')
})
test('a kick in another step says nothing, and it may be the counter',()=>{
 const g=new LiveLesson({kicks:true});assert.equal(play(g,4000,seen).filter(e=>e.type==='kickCall').length,0)
 g.success=null;g.begin(1);g.drain()
 for(let i=0;i<4;i++)assert.equal(play(g,700,seen,kick()).filter(e=>e.type.startsWith('lesson')).length,0)
 assert.equal(g.view().title,'One straight to the head')
 g.begin(4);for(let k=0;k<240&&!g.bonus;k++)play(g,40,seen)
 assert.ok(play(g,40,seen,kick('right')).some(e=>e.type==='lessonPass'))
})
test('with kicks off the lesson has its five steps and never asks',()=>{
 const g=new LiveLesson();assert.equal(g.kicks,null);assert.equal(g.view().total,5);assert.equal(g.summary().lesson.total,5)
})
