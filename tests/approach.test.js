import test from 'node:test'
import assert from 'node:assert/strict'
import {Bout} from '../rivals.js'
import {fighters} from '../fighters.js'
import {scouting} from '../corner.js'
import {HandChoice,Interval,briefingMs,speakChoices} from '../career/interval.js'

test('openings are reproducible, move with the style and never skip a visible windup',()=>{
 let feints=0,body=0,open=0
 for(const [i,f] of Object.values(fighters).entries()){
  const guards=new Set(),positions=new Set()
  for(let trial=1;trial<=40;trial++){
   const spec={rival:f.id,level:'club',seed:Math.imul(trial+52*i,1208663)>>>0}
   const g=new Bout(spec)
   assert.deepEqual(g.opening,new Bout(spec).opening)
   assert(g.until>=1190&&g.until<=2700)
   assert(Math.abs(g.stepX)<=150)
   guards.add(g.opponentGuard.join())
   positions.add(Math.round(g.stepX))
   if(!g.opponentGuard.some(Boolean))open++
   while(g.phase!=='windup'&&g.time<9000)g.step(50,{guard:[true,true]},[])
   const events=g.drain()
   const first=events.find(e=>e.type==='windup')
   assert(first&&first.duration>=645)
   if(events.some(e=>e.type==='feint'))feints++
   if(first.kind==='body')body++
  }
  assert(guards.size>=2)
  assert(positions.size>=12)
 }
 assert(feints>100&&body>60&&open>25)
})
test('first workout has a clear setup and no opening feint or low attack',()=>{
 for(const f of Object.values(fighters)){
  const g=new Bout({rival:f.id,seed:12086,intro:true})
  assert(!g.bait&&!g.openLow&&g.until>=1660)
  while(g.phase!=='windup'&&g.time<9000)g.step(22,{guard:[true,true]},[])
  assert(['straight','hook'].includes(g.attackKind))
 }
})
test('first briefing introduces the actual fighter and later advice rotates with the contest',()=>{
 for(const fighter of Object.values(fighters)){
  const notes=[...Array(10)].map((_,i)=>scouting({
   fightRound:i+1,rematch:'high',plan:i===9?'chase':i>1?'press':null},fighter))
  assert.equal(notes[0],fighter.tip)
  assert.match(notes[1],/elbows/)
  assert.match(notes.at(-1),/needs this round/)
  for(let i=1;i<notes.length;i++)assert.notEqual(notes[i],notes[i-1])
 }
})
const sample=(left,right=.52,confidence=.93,streamId=1)=>{
 const p=[]
 p[0]=[.5,.25,0,.99]
 p[11]=[.6,.42,0,.97]
 p[12]=[.4,.42,0,.97]
 p[15]=[.61,left,0,confidence]
 p[16]=[.39,right,0,.98]
 return {p,aspect:1,streamId}
}
test('a brief confidence dip supplies no hold time and cannot select the other answer',()=>{
 const m=new HandChoice()
 for(let t=0;t<1280;t+=40){
  const answer=m.update(t<240?sample(.52):sample(.1,.55,t===720?.51:.97),t,false)
  assert.equal(answer,null)
 }
 assert.equal(m.update(sample(.1),1280,false),null)
 assert.equal(m.update(sample(.1),1320,false),0)
 for(const bad of [sample(.1,.1,.51),sample(.6,.1,.5),sample(.1,.52,.30),sample(.1,.52,.97,2)]){
  for(let t=0;t<960;t+=40)m.update(t<240?sample(.52):sample(.1),t,false)
  assert.equal(m.update(bad,960,false),null)
  assert(!m.armed)
  for(let t=1000;t<2100;t+=40)assert.equal(m.update(sample(.1),t,false),null)
 }
})
test('longer corner advice gets reading time and a slow voice is bounded after a replay',()=>{
 const tail=briefingMs('Try clean pairs.', 'You have time. '.repeat(8))
 assert(tail>8300)
 const i=new Interval({lines:[]},{seconds:30,tail})
 i.tick(16800)
 i.speechUntil=i.offset+19200
 i.tick(15000,true)
 assert(i.ready)
 i.tick(4500,true)
 assert(i.ended)
 const read=speakChoices([{label:'Wait here.',cost:130},{label:'Keep walking',effects:{cash:50}}],70)
 assert.match(read,/Left. Wait here. Unavailable. Right. Keep walking. Pays 50 pounds./)
})
test('resting hands together or on the crown cannot accept a dialogue shortcut',()=>{
 for(const kind of ['together','cross','crown','brow']){
  const c=new HandChoice()
  const both=kind!=='brow'
  for(let t=0;t<=3600;t+=40){
   const p=sample(.52,.51)
   if(t>=520){
    p.p[15]=[kind==='cross'?.4:kind==='together'?.51:.55,.124,0,.97]
    if(both)p.p[16]=[kind==='cross'?.6:kind==='together'?.49:.45,.124,0,.97]
    if(kind==='crown'||kind==='brow'){
     p.p[13]=[.72,.34,0,.97];p.p[14]=[.28,.34,0,.97]
    }
   }
   assert.equal(c.update(p,t,both,both),null,kind)
  }
 }
})
test('raising one hand first does not swallow a deliberate two-hand shortcut',()=>{
 const c=new HandChoice(),actions=[]
 for(let t=0;t<5600;t+=40){
  const p=sample(t<450?.52:.10,t<2000?.55:.11)
  const a=c.update(p,t,true,true)
  if(a!==null)actions.push([a,t])
 }
 assert.deepEqual(actions,[[2,3360]])
})
