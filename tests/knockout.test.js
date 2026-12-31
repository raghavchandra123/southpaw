import test from 'node:test'
import assert from 'node:assert/strict'
import {scene,validRoute} from '../career/script/index.js'
import {card,roundSpec} from '../career/calendar.js'
import {fresh,validSave,begin,settle,resolveChoice,closeNight,preview,scorecard} from '../career/career.js'
import {ruling} from '../career/judging.js'
import {WorkoutRound,resultFor} from '../career/round.js'

function report(s,{won=false,knockout=false}={}){
 const r=new WorkoutRound(roundSpec(s))
 r.finish('bell')
 return {...resultFor(r.summary(),s.seconds*1000),won,...(knockout?{reason:'knockout',won:true,dropsFor:1,ms:80000}:{})}
}
function answer(s,side){
 const q=scene(s).choice
 if(!q)return
 const pick=q.options[side].cost>s.cash?1-side:side
 resolveChoice(s,q,pick)
}
function season(side,visit,end){
 const s=fresh(77+side)
 while(card(s)){
  const e=card(s)
  while(s.round<e.total){
   answer(s,side)
   const last=!!e.fights&&s.round===e.total-1
   assert.equal(!!roundSpec(s).final,last)
   begin(s)
   settle(s,report(s,last?end:{won:!e.fights}))
  }
  visit(s,e)
  answer(s,side)
  closeNight(s)
 }
 return s
}

test('a knockout in the last round wins the fight, whatever the cards said, and the saved career stays valid',()=>{
 let fights=0
 const s=season(0,(s,e)=>{
  if(!e.fights)return
  fights++
  assert.equal(scorecard(s).result,'win')
  assert.equal(preview(s).result,'win')
  assert.equal(ruling(s.reports.at(-1)),'Knockout')
 },{knockout:true})
 assert.equal(fights,25)
 assert(validSave(s)&&validRoute(s))
 assert.equal(s.history.filter(h=>h.vs&&h.result!=='win').length,0)
})
test('after a knockout nobody reads out scorecards',()=>{
 for(const side of [0,1])season(side,(s,e)=>{
  if(!e.fights)return
  const said=scene(s).lines.map(l=>l.text).join(' ')
  assert(said.includes('Knockout'),'session '+e.n)
  assert(!/\d+ to \d+|decision|on the cards|on points|single point/i.test(said),'session '+e.n+': '+said.slice(0,140))
 },{knockout:true})
})
test('fights that go to the bell are read as before',()=>{
 season(1,(s,e)=>{
  if(!e.fights)return
  const {us,them,result}=preview(s)
  assert.equal(result,us>them?'win':us<them?'loss':'draw')
  assert(scene(s).lines.some(l=>l.text.includes(us+' to '+them)))
 },{})
})
