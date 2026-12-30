import test from 'node:test'
import assert from 'node:assert/strict'
import {scripts,scene,validRoute} from '../career/script/index.js'
import {epilogue} from '../career/script/end.js'
import {finding,outcomeO,witness} from '../career/script/threads.js'
import {nights,card,roundSpec} from '../career/calendar.js'
import {fresh,validSave,begin,settle,resolveChoice,closeNight,rememberPage,Careers,purchase,playTime} from '../career/career.js'
import {context,places,cast,read} from '../career/script/page.js'
import {WorkoutRound,resultFor} from '../career/round.js'
import {fighters} from '../fighters.js'
import {readingMs} from '../career/interval.js'

function emptyReport(s){
 const r=new WorkoutRound(roundSpec(s))
 r.finish('bell')
 return resultFor(r.summary(),s.seconds*1000)
}
const storage=()=>{
 const data=new Map()
 return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
function check(lines){
 assert(lines.length)
 for(const {text,who} of lines){
  assert(Object.hasOwn(cast,who))
  assert(text.trim()&&text.length<500)
  assert(!/undefined|NaN|null|\[object|\$\{/.test(text))
 }
}
test('default programme is forty workouts, with free fights and workout breaks accounted for',()=>{
 const s=fresh()
 assert.equal(nights.length,40)
 assert.equal(scripts.length,40)
 assert.equal(nights.reduce((n,k)=>n+k.total,0),400)
 assert.equal(nights.reduce((n,k)=>n+k.fights,0),152)
 assert.equal(nights.filter(e=>e.fights>0).length,25)
 assert.equal(new Set(nights.map(e=>e.act)).size,9)
 assert.equal(nights.reduce((n,k)=>n+k.total*s.seconds+(k.total-1)*s.rest,0),69600)
 assert.equal(nights.reduce((n,k)=>n+k.total*(s.seconds+3)+(k.total-1)*s.rest,0),70800)
})
test('winning, losing, alternating and mixed careers have complete scripts and reachable decisions',()=>{
 const ids=new Set(),picks=new Set(),rooms=new Set(),opponents=new Set(),routes=new Set()
 const outcomes=[new Set(),new Set(),new Set()],results=new Set(),kinds=new Set()
 const rows=new Set(),ends=new Set(),memories=new Set(),spar=new Set()
 for(let k=0;k<24;k++){
  const s=fresh(831+k)
  let seed=143287*(k+1),duration=0
  const bit=()=>((seed=(1664525*seed+1013904223)>>>0)>>>31)
  for(let i=0;i<scripts.length;i++){
   const total=card(s).total
   assert.equal(scripts[i](context(s)).length,total+1)
   for(let j=0;j<=total;j++){
    const page=scene(s)
    assert.equal(page.answered,false)
    assert(places[page.where])
    rooms.add(page.where)
    check(page.lines)
    if(k===0)rows.add(page.lines.map(l=>l.text).join('|'))
    const list=[...page.lines]
    const q=page.choice
    if(q){
     ids.add(q.id)
     assert.equal(q.options.length,2)
     assert.notEqual(q.options[0].value,q.options[1].value)
     let side=k<2?k:k===3?Number(q.id==='rival'):bit()
     if(q.options[side].cost>s.cash)side=1-side
     const answer=resolveChoice(s,q,side)
     picks.add(q.id+'='+answer.value)
     assert(s.cash>=0)
     assert.throws(()=>resolveChoice(s,q,1-side))
     const resume=scene(s)
     assert.equal(resume.choice,null)
     assert.equal(resume.answered,true)
     assert.deepEqual(resume.lines,read(answer.reply))
     check(resume.lines)
     list.push(...resume.lines)
    }
    rememberPage(s,page.where,list,q?page.lines.length:null)
    rememberPage(s,page.where,page.lines)
    assert.equal(s.journal.at(-1).lines.length,list.length)
    const reading=list.reduce((t,l)=>t+readingMs(l),0)
    duration+=j===total?reading+800:Math.max(j?s.rest*1000:0,reading+4650)
    if(j===total){assert.equal(roundSpec(s),null);break}
    begin(s)
    const spec=roundSpec(s)
    assert(Object.hasOwn(fighters,spec.rival))
    if(spec.kind==='fight')opponents.add(spec.rival)
    if(spec.focus)spar.add(spec.focus)
    kinds.add(spec.kind)
    const score=emptyReport(s)
    score.won=k===0||k===2&&j%2===0||k>3&&!!bit()
    if(k>2&&k%3===0&&score.kind==='fight')score.dropsFor=Number(score.won&&!!bit())
    settle(s,score)
   }
   const row=closeNight(s)
   results.add(row.result)
   if(k<3)assert(validSave(s))
   assert.equal(s.history.length,i+1)
   assert.equal(s.round,0)
   assert.equal(epilogue(s).length,i<39?0:10)
  }
  assert(validSave(s))
  assert(validRoute(s))
  assert.equal(s.journal.length,440)
  assert.equal(s.choices.length,84)
  assert.equal(s.reports.length,400)
  assert.equal(playTime(s),48000000)
  assert.equal(s.phase,'complete')
  assert.equal(scene(s),null)
  assert.throws(()=>begin(s))
  assert.throws(()=>closeNight(s))
  const pages=epilogue(s)
  for(const p of pages){check(p.lines);assert(places[p.where])}
  const totalHours=(duration+playTime(s)+s.reports.length*3000)/3600000
  assert(totalHours>19.65&&totalHours<22)
  routes.add(s.history.map(r=>r.vs).join('.'))
  ends.add(pages.map(p=>p.lines.map(l=>l.text)).join('|'))
  memories.add(s.history.at(-1).lane+'/'+s.history.at(-1).vs)
  ;[finding,outcomeO,witness].forEach((fn,i)=>outcomes[i].add(fn(s.flags)))
  const text=JSON.stringify(s)
  assert(Buffer.byteLength(text)<700000)
  const slots=new Careers(storage())
  assert(slots.import(text,0))
  assert.deepEqual(slots.read(0).journal,s.journal)
  assert.deepEqual(epilogue(slots.read(0)),pages)
 }
 assert.equal(ids.size,85)
 assert.equal(picks.size,170)
 assert.equal(rooms.size,12)
 assert.equal(rows.size,440)
 assert.equal(results.size,3)
 assert.equal(spar.size,8)
 assert.equal(kinds.size,8)
 assert(opponents.size>=26)
 assert(ends.size>=20)
 assert(routes.size>=15)
 assert.equal(memories.size,3)
 assert.deepEqual(outcomes.map(o=>o.size),[4,3,3])
})
test('a round reload retries its exact seed, without awarding a purse or a second completion',()=>{
 const st=storage(),a=new Careers(st),s=fresh(322)
 assert(a.write(0,s))
 const spec=roundSpec(s)
 assert.throws(()=>settle(s,emptyReport(s)))
 begin(s);assert(a.write(0,s))
 const b=new Careers(st),retry=b.read(0)
 assert.deepEqual(roundSpec(retry),spec)
 assert.equal(retry.phase,'round')
 assert.equal(retry.cash,220)
 assert.throws(()=>begin(retry))
 assert.throws(()=>closeNight(retry))
 const r=emptyReport(retry)
 assert.throws(()=>settle(retry,{...r,reason:'retired'}))
 assert.throws(()=>settle(retry,{...r,kind:'fight'}))
 settle(retry,r)
 assert.throws(()=>settle(retry,r))
 assert(b.write(0,retry))
 assert.equal(new Careers(st).read(0).round,1)
})
test('local saves preserve the newer tab and never recreate a deleted slot',()=>{
 const st=storage(),a=new Careers(st),s=fresh()
 assert(a.write(0,s))
 const b=new Careers(st),other=b.read(0)
 other.cash=37;assert(b.write(0,other))
 assert.equal(a.write(0,s),false)
 assert(a.warning(0))
 assert.equal(a.remove(0),false)
 assert.equal(new Careers(st).read(0).cash,37)
 const c=new Careers(st),third=c.read(0)
 assert(b.remove(0))
 assert.equal(c.write(0,third),false)
 assert.equal(new Careers(st).read(0),null)
 const alt=fresh()
 assert(b.write(0,alt))
 assert.equal(a.remove(0),false)
 assert.equal(new Careers(st).read(0).id,alt.id)
})
test('backup slots, purchase cost, readable errors and safe recovery from corrupt storage',()=>{
 const st=storage(),a=new Careers(st),s=fresh()
 assert(!purchase(s,'absent'))
 assert(!purchase(s,'gold'))
 assert(purchase(s,'blue'))
 assert.equal(s.cash,40)
 assert(purchase(s,'rust'))
 assert(purchase(s,'blue'))
 assert.equal(s.cash,40)
 assert(a.write(0,s))
 const backup=JSON.stringify(s)
 assert(!a.import(backup,0))
 assert(!a.import('broken',1))
 assert(a.import(backup,1))
 assert.notEqual(a.read(1).id,s.id)
 assert.equal(a.read(1).kit,'blue')
 const key=[...st.data.keys()][0]
 st.setItem(key,'not JSON')
 const freshTab=new Careers(st)
 assert.equal(freshTab.read(0),false)
 assert(freshTab.warning(0))
 assert(freshTab.read(1))
 assert(!freshTab.warning(1))
 st.setItem(key,backup)
 assert(!freshTab.remove(0))
 st.setItem(key,'not JSON')
 assert(freshTab.remove(0))
 assert(freshTab.import(backup,0))
 const blocked=new Careers({...st,setItem(){throw Error('full')}})
 assert.equal(blocked.write(2,fresh()),false)
 assert(blocked.warning(2))
 assert(blocked.read(2))
 assert.equal(st.data.size,2)
})
test('bad imported slot contents cannot enter the story',()=>{
 const s=fresh()
 const r=emptyReport(s)
 begin(s);settle(s,r)
 assert(validSave(s))
 for(const patch of [
  {phase:'complete'},{episode:45},{record:{...s.record,bad:{}}},{choices:[null]},
  {reports:[{...r,judgeThem:'zero'}]},{reports:[{...r,focus:[]}]},{trust:{}},{flags:{other:true}},
  {round:0},{journal:[{round:12,episode:6,lines:[]}]},{journal:[{}]},{camera:{} ,kit:'unknown'},
  {rest:-30},{rank:0},{difficulty:'hidden'},{seed:NaN},{cash:-1},{seconds:0}
 ])assert(!validSave({...s,...patch}))
})
