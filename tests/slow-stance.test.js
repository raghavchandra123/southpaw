import test from 'node:test'
import assert from 'node:assert/strict'
import {Hands} from '../current.js'

const person=()=>{
 const p=Array.from({length:33},()=>[.5,.5,0,.95])
 const put=(i,x,y)=>{p[i]=[x,y,0,.95]}
 put(0,.5,.30);put(11,.56,.38);put(12,.44,.38);put(13,.58,.47);put(14,.42,.47);put(15,.54,.33);put(16,.46,.33)
 put(23,.54,.56);put(24,.46,.56);put(25,.54,.72);put(26,.46,.72);put(27,.54,.88);put(28,.46,.88)
 return p
}
const readyAfter=(...times)=>{
 const d=new Hands()
 return times.findIndex(t=>d.update({t,at:t,p:person(),world:null,aspect:.5625}).ready)
}
const every=(ms,n)=>Array.from({length:n},(_,i)=>i*ms)

test('the stance is learned at a normal picture rate',()=>assert.ok(readyAfter(...every(40,40))>0))
test('the stance is learned even when pictures come only twice or three times a second',()=>{
 for(const ms of [290,333,463])assert.ok(readyAfter(...every(ms,12))>0,`one picture every ${ms} ms`)
})
test('a real gap still starts the stance again',()=>{
 const before=every(40,16),after=every(40,17).map(t=>t+before.at(-1)+1000)
 assert.equal(readyAfter(...before,...after),-1)
})
