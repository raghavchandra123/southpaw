import test from 'node:test'
import assert from 'node:assert/strict'
import {Crowd} from '../crowd.js'

test('a hall answers a huge punch, not every solid one, and never talks over itself',()=>{
 const fx={ctx:{currentTime:20}},crowd=new Crowd(fx),played=[]
 crowd.size=.5;crowd.sound={};crowd.play=(...a)=>played.push(a)
 const hit={type:'hit',combo:1,damage:6}
 crowd.react(hit)
 assert.equal(played.length,0)
 crowd.react(hit,true)
 assert.equal(played.length,1)
 fx.ctx.currentTime=24;crowd.react(hit,true)
 assert.equal(played.length,1)
 fx.ctx.currentTime=28;crowd.react(hit,true)
 assert.equal(played.length,2)
})
