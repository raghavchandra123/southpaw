import test from 'node:test'
import assert from 'node:assert/strict'
import {takeTurns} from '../pair-turn.js'

const settle=()=>new Promise(r=>setTimeout(r,5))
// Web Locks, as far as stealing goes.
function lockManager(){
 let held=null
 return {request(name,{steal},run){
  assert.equal(steal,true)
  held?.lose(Object.assign(Error('stolen'),{name:'AbortError'}))
  return new Promise((done,lose)=>{
   const mine=held={lose}
   queueMicrotask(async()=>{await run();if(held===mine)held=null;done()})
  })
 }}
}
function tab(locks,{hidden=false}={}){
 const view=new EventTarget(),page=new EventTarget(),log=[]
 page.hidden=hidden
 const turns=takeTurns('screen',{start:()=>log.push('start'),stop:()=>log.push('stop'),locks,view,page})
 return {view,page,log,turns,
  show(){page.hidden=false;page.dispatchEvent(new Event('visibilitychange'))},
  hide(){page.hidden=true;page.dispatchEvent(new Event('visibilitychange'))},
  leave(){view.dispatchEvent(new Event('pagehide'))},
  return(){view.dispatchEvent(new Event('pageshow'))},
  use(){view.dispatchEvent(new Event('focus'))}}
}
const holders=(...tabs)=>tabs.filter(t=>t.log.at(-1)==='start').length

test('the page in use has the phone, and it changes hands once per use, never back by itself',async()=>{
 const locks=lockManager(),a=tab(locks);await settle()
 assert.deepEqual(a.log,['start'])
 const b=tab(locks);await settle()
 assert.deepEqual([a.log,b.log],[['start','stop'],['start']])
 await settle();await settle()
 assert.equal(holders(a,b),1)
 a.use();await settle()
 assert.deepEqual([a.log,b.log],[['start','stop','start'],['start','stop']])
 a.use();a.show();await settle()
 assert.equal(a.log.length,3)
})
test('a tab opened in the background waits until somebody looks at it',async()=>{
 const locks=lockManager(),a=tab(locks),b=tab(locks,{hidden:true});await settle()
 assert.deepEqual([a.log,b.log],[['start'],[]])
 a.hide();await settle()
 assert.deepEqual(a.log,['start'],'looking at something else keeps the phone')
 b.show();await settle()
 assert.deepEqual([a.log,b.log],[['start','stop'],['start']])
})
test('leaving the page lets go at once, and coming back takes it again',async()=>{
 const locks=lockManager(),a=tab(locks);await settle()
 a.leave()
 assert.deepEqual(a.log,['start','stop'])
 a.return();await settle()
 assert.deepEqual(a.log,['start','stop','start'])
})
test('three tabs used in turn always have exactly one holder, the last one used',async()=>{
 const locks=lockManager(),tabs=[tab(locks),tab(locks),tab(locks)]
 await settle()
 for(const i of [0,1,2,1,1,0,2,0,1]){
  tabs[i].use();await settle()
  assert.equal(holders(...tabs),1)
  assert.equal(tabs[i].log.at(-1),'start')
 }
 for(const t of tabs)t.log.forEach((x,i)=>assert.equal(x,i%2?'stop':'start'))
})
