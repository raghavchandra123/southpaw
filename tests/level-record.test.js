import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,begin,settle,preview,closeNight,validSave,resolveChoice,Careers} from '../career/career.js'
import {roundSpec,card,levelOf,levelNames} from '../career/calendar.js'
import {scene,validRoute} from '../career/script/index.js'
import {WorkoutRound,resultFor} from '../career/round.js'
import {roundRow} from '../career/book.js'

function answer(s){
 const {choice}=scene(s)
 if(choice)resolveChoice(s,choice,choice.options[0].cost<=s.cash?0:1)
}
function box(s){
 if(s.phase==='scene'){answer(s);begin(s)}
 const game=new WorkoutRound(roundSpec(s))
 game.finish('bell')
 const report=resultFor(game.summary(),game.end)
 assert.equal(report.level,game.level)
 assert(roundRow(report,s.round).includes(levelNames[game.level]))
 settle(s,{...report,won:true})
}
function thirdContest(){
 const s=fresh(12345)
 while(!(s.episode===6&&s.round===card(s).work.length)){
  if(s.round===card(s).total){answer(s);closeNight(s)}
  else box(s)
 }
 assert(validRoute(s))
 return s
}
function restore(s){
 const storage=new Map()
 const st={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
 const db=new Careers(st,validRoute)
 assert(db.import(JSON.stringify(s),0))
 const loaded=new Careers(st,validRoute).read(0)
 assert(loaded)
 return loaded
}

test('a win across two levels is recorded but cannot promote or demote',()=>{
 let s=thirdContest()
 for(const difficulty of ['amateur','pro','amateur']){
  s.difficulty=difficulty
  box(s)
  s=restore(s)
 }
 answer(s)
 assert.deepEqual(s.reports.slice(-3).map(r=>r.level),['amateur','pro','amateur'])
 assert(preview(s).mixed)
 const result=closeNight(s)
 assert.equal(result.result,'win')
 assert.equal(result.mixed,true)
 assert.equal(result.level,undefined)
 assert.equal(s.record.amateur.w,3)
 s=restore(s)
 s.difficulty='story'
 const without={...s,history:s.history.slice(0,-1)}
 assert.equal(levelOf(s),levelOf(without))
 assert(!validSave({...s,history:[...without.history,{...result,level:'club'}]}))
})
test('warm-ups, interrupted attempts and settings after the bell cannot regrade a fight',()=>{
 let s=thirdContest()
 answer(s);begin(s)
 assert.equal(roundSpec(s).level,'amateur')
 s=restore(s)
 s.difficulty='club'
 while(s.round<card(s).total)box(s)
 answer(s)
 s=restore(s)
 s.difficulty='pro'
 assert.equal(preview(s).level,'club')
 assert.equal(closeNight(s).level,'club')
 assert.equal(levelOf(s),'pro')
 assert.equal(restore(s).history.at(-1).level,'club')
})
test('older level-less rounds remain playable, and partially known bouts do not guess',()=>{
 let s=thirdContest()
 box(s)
 for(const r of s.reports)delete r.level
 delete s.history[0].level
 s=restore(s)
 assert.equal(s.history[0].level,undefined)
 assert.equal(s.history[2].level,'amateur')
 s.difficulty='pro'
 while(s.round<card(s).total)box(s)
 answer(s)
 const row=closeNight(s)
 assert.equal(row.level,undefined)
 assert.equal(row.mixed,undefined)
 assert.equal(restore(s).history.at(-1).level,undefined)
 for(const invalid of ['story','mixed','hard',null,1]){
  s.reports.at(-1).level=invalid
  assert(!validSave(s))
 }
})
