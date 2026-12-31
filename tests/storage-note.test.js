import test from 'node:test'
import assert from 'node:assert/strict'
import {saveNote,listNote,patiently} from '../storage-note.js'

const named=name=>Object.assign(Error('x'),{name})
test('a full disk is called a full disk, and what to do first is said',()=>{
 assert.match(listNote(named('QuotaExceededError')),/disk is full.*free some space/i)
 for(const e of [named('UnknownError'),'slow'])assert.match(listNote(e),/disk may be full.*free some space/i)
 assert.match(listNote(named('SecurityError')),/site settings/i)
 for(const e of [named('QuotaExceededError'),named('UnknownError'),'slow'])assert.doesNotMatch(listNote(e),/settings/)
})
test('the corner of the game says disk full only for a full disk',()=>{
 for(const what of ['Tracking','Video']){
  assert.equal(saveNote(what,named('QuotaExceededError')),'Disk full')
  assert.equal(saveNote(what,named('AbortError')),what+' save failed')
  assert.equal(saveNote(what),what+' save failed')
 }
})
test('an answer that never comes is reported in time, and a late answer still counts',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 let answer,slow=0
 const got=patiently(new Promise(r=>{answer=r}),()=>slow++)
 t.mock.timers.tick(7900);assert.equal(slow,0)
 t.mock.timers.tick(200);assert.equal(slow,1)
 answer('rows');assert.equal(await got,'rows')
 const quick=patiently(Promise.resolve(1),()=>slow++)
 assert.equal(await quick,1);t.mock.timers.tick(20000);assert.equal(slow,1)
 await assert.rejects(patiently(Promise.reject(named('UnknownError')),()=>slow++),{name:'UnknownError'})
 t.mock.timers.tick(20000);assert.equal(slow,1)
})
