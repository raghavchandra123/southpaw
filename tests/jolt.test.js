import test from 'node:test'
import assert from 'node:assert/strict'
import {snap,Nudge,sway} from '../jolt.js'

test('the snap of a huge hit arrives at once, holds for a few frames and is gone before the next exchange',()=>{
 assert.equal(snap(-1),0)
 assert(snap(30)>.95)
 const held=Array.from({length:60},(_,i)=>i*5).filter(t=>snap(t)>.95)
 assert(held.at(-1)-held[0]>=60,'held '+(held.at(-1)-held[0]))
 assert.equal(snap(320),0)
 assert.equal(snap(NaN),0)
})
test('the bag rocks once and settles without ringing on',()=>{
 const path=Array.from({length:120},(_,i)=>sway(i*10))
 assert(Math.max(...path)>.9)
 assert(Math.min(...path)>-.45)
 assert(Math.abs(sway(1200))<.02)
 assert.equal(sway(-5),0)
})
test('the camera kick is small, single and never stacks',()=>{
 const calls=[],el={animate:(frames,options)=>calls.push({frames,options})}
 let still=false
 const kick=new Nudge(()=>still)
 kick.hit(el,1,1000);kick.hit(el,-1,1300)
 assert.equal(calls.length,1)
 kick.hit(el,-1,1800)
 assert.equal(calls.length,2)
 const {frames,options}=calls[0]
 assert(options.duration<=320)
 assert.equal(frames[0].transform,'none');assert.equal(frames.at(-1).transform,'none')
 for(const f of frames.slice(1,-1)){
  const [,x,scale]=f.transform.match(/translateX\((-?[\d.]+)%\) scale\(([\d.]+)\)/)
  assert(+scale<=1.03)
  assert(Math.abs(+x)<(+scale-1)*50,'the edge of the picture shows')
 }
 still=true
 kick.hit(el,1,5000)
 assert.equal(calls.length,2)
})
