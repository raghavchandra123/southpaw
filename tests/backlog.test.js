import test from 'node:test'
import assert from 'node:assert/strict'
import {Backlog} from '../backlog.js'

const played=(lag=60,n=60)=>{const b=new Backlog();for(let i=0;i<n;i++)assert.equal(b.see(lag+i%7,i*33,true),false);return b}
test('after a hole play waits for fresh pictures, not for the first ones',()=>{
 for(const usual of [30,320]){
  const b=played(usual);let t=4000
  for(let lag=usual+950;lag>=usual+200;lag-=60,t+=33)assert.equal(b.see(lag,t,false),true,usual+' '+lag)
  assert.equal(b.see(usual+120,t,false),false)
 }
})
test('a link that simply became slower holds play for a second and a half at most',()=>{
 const b=played(60);let t=4000
 for(;t<5500;t+=40)assert.equal(b.see(600,t,false),true)
 for(;t<7000;t+=40)assert.equal(b.see(600,t,false),false)
})
test('a first picture without a date waits a moment for one that has it',()=>{
 const b=played(60);assert.equal(b.see(null,4000,false),true)
 for(let t=4010,lag=985;t<4200;t+=10,lag-=20)assert.equal(b.see(lag,t,false),true,'the old ones follow at once')
 assert.equal(b.see(90,4210,false),false)
 const c=played(60);let t=4000
 for(;t<4150;t+=30)assert.equal(c.see(null,t,false),true)
 for(;t<6000;t+=30)assert.equal(c.see(null,t,false),false,'no date is no reason to keep him waiting')
})
test('a round that has only just begun never holds play',()=>{
 assert.equal(new Backlog().see(null,0,false),false)
 assert.equal(new Backlog().see(900,0,false),false)
 assert.equal(played(60,4).see(900,4000,false),false)
})
