import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {playerNote,returnWait,missingLimit,awaySince} from '../player-note.js'

const p=[[.5,.3,0,1]],empty={ready:false,note:'Show your head and shoulders'}
test('the words on screen match what the camera actually sees',()=>{
 const say=(search,over={})=>playerNote({p:null,search,...over},empty)[0]
 assert.equal(say({state:'looking'}),'Step into view')
 assert.equal(say(null),'Step into view')
 assert.equal(say({state:'other'}),'Step into view')
 for(const state of ['settling','zoom'])assert.equal(say({state}),'Got you')
 assert.equal(say({state:'off',reason:'no memory'}),'Step closer')
 assert.equal(say({state:'off',reason:'no memory',unsure:true}),'Step into view')
 assert.equal(playerNote({p},{ready:false,note:'Finding your stance'})[0],'Finding your stance')
 assert.equal(playerNote({p},{ready:true,note:'Tracking'})[0],'Ready')
 assert.equal(playerNote(null,null)[0],'Step into view')
 assert.deepEqual(playerNote({p},{ready:false,note:'Show your head and shoulders'},'turned'),['Face the camera',''])
 assert.deepEqual(playerNote({p},{ready:false,note:'Show your head and shoulders'},'low'),['Stand up',''])
 for(const s of ['looking','settling','zoom','other','off','starting'])for(const line of playerNote({p:null,search:{state:s}},empty))assert(line.length<=28,line)
})
test('play picks up by itself, at once after a short miss and after one beat after a long one',()=>{
 assert.equal(returnWait(900),0)
 assert.equal(returnWait(5000),1000)
 assert.equal(returnWait(5000,true),3000)
 assert.equal(returnWait(0,true),3000)
})
test('a frozen picture counts once towards the time away, whether or not its first frame is good',()=>{
 for(const gap of [710,840,1300])for(const ready of [0,80,140]){
  const at=5000+gap,since=awaySince({now:at,lastFrame:at,lastGood:ready?5000:at},gap)
  assert.equal(since,5000);assert.equal(returnWait(at+ready-since),0)
 }
 assert.equal(returnWait(9000-awaySince({now:9000,lastFrame:9000,lastGood:9000},4000)),1000)
 assert.equal(awaySince({now:9000,lastFrame:8950,lastGood:8100}),8100)
 assert.equal(awaySince({now:9000,lastFrame:7000,lastGood:7000}),7000)
})
test('the clock waits a little longer before announcing a loss while the player is already being picked up again',()=>{
 assert.equal(missingLimit({p,search:null}),800)
 assert.equal(missingLimit({p:null,search:{state:'looking'}}),800)
 for(const state of ['settling','zoom','back'])assert.equal(missingLimit({p:null,search:{state}}),1400)
 assert.equal(missingLimit(null),800)
})
test('the search result reaches the round log on every camera route',()=>{
 const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8')
 for(const f of ['pose-engine.js','pixel-receiver.js','mac.js','phone.js'])assert.match(read(f),/search:/,f)
})
