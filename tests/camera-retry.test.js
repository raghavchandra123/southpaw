import test from 'node:test'
import assert from 'node:assert/strict'
import {CameraRetry} from '../camera-retry.js'
import {words} from '../pair-ui.js'

// A camera held by another app until `freeAt`. Returns when each try was made.
function run(freeAt,{until=120000,act}={}){
 let t=0,due=null,id=0
 const tries=[],states=[]
 const retry=new CameraRetry({start:()=>open(),now:()=>t,set:(f,ms)=>{due={f,at:t+ms,id:++id};return id},clear:x=>{if(due?.id===x)due=null}})
 const open=()=>{tries.push(t);if(t>=freeAt)retry.works();else states.push(retry.later())}
 open()
 for(;t<until;t+=50){act?.(t,retry);if(due&&t>=due.at){const {f}=due;due=null;f()}}
 return {tries,states}
}
test('a camera freed soon after the page returns is picked up without a tap',()=>{
 for(const freeAt of [400,1500,5000,20000]){
  const {tries}=run(freeAt)
  assert.ok(tries.at(-1)>=freeAt&&tries.length<=6,JSON.stringify(tries))
 }
})
test('the gaps grow and the tries end',()=>{
 const {tries,states}=run(Infinity),gaps=tries.slice(1).map((t,i)=>t-tries[i])
 assert.ok(gaps.length>=4&&gaps.length<=6)
 assert.ok(gaps.every((g,i)=>!i||g>gaps[i-1]),gaps.join())
 assert.deepEqual([...new Set(states.slice(0,-1))],[true]);assert.equal(states.at(-1),false)
})
test('a tap or leaving the page stops the tries',()=>{
 assert.equal(run(Infinity,{act:(t,r)=>{if(t===2000)r.stop()}}).tries.length,2)
})
test('a camera that dies again at once does not start the tries afresh',()=>{
 let t=0,due
 const r=new CameraRetry({start(){},now:()=>t,set:(f,ms)=>{due=ms;return 1},clear(){}})
 const gaps=[]
 for(let i=0;i<8;i++){if(r.later())gaps.push(due);t+=due;r.works();t+=300}
 assert.ok(gaps.length<8)
 t+=60000;assert.ok(r.later())
})
test('the phone says that it is trying again by itself',()=>{
 assert.match(words.phone.retry.join(' '),/busy.*trying again/i)
 assert.match(words.phone.busy.join(' '),/tap/)
})
