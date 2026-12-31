import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {noPicture} from '../no-picture.js'
import {stopCard} from '../stop-card.js'

const say=(at,heard,over)=>noPicture({at,lastFrame:10000,heard,...over})
test('a phone that answers without sending pictures is not called a lost link',()=>{
 assert.deepEqual(say(10860,10855),{name:'No picture from phone',message:''})
 const c=stopCard({mac:say(10860,10855),linked:true,quiet:860,pose:null,m:null})
 assert.deepEqual([c.title,c.detail],['No picture from phone',''])
})
test('a link that went quiet together with the pictures is still a lost link',()=>{
 for(const heard of [undefined,9400,10020,10250])assert.equal(say(10860,heard),null,heard)
 assert.equal(stopCard({mac:say(10860,9400),linked:true,quiet:860,pose:null,m:null}).title,'Phone link lost')
})
test('a phone that says what it needs, or stays without pictures, is left to the other cards',()=>{
 assert.equal(say(10860,10855,{off:true}),null)
 assert.equal(say(13100,13000),null)
})
test('the page asks the phone as soon as the clock stops, so the first card is right',()=>{
 const page=fs.readFileSync(new URL('../fight.js',import.meta.url),'utf8')
 assert.match(page,/setMode\('lost'\)[^\n]*ping\(\)/)
})
