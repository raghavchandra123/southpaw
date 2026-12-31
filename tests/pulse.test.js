import test from 'node:test'
import assert from 'node:assert/strict'
import {openPulse} from '../pair-pulse.js'

const pause=ms=>new Promise(r=>setTimeout(r,ms))
const quick={beat:15,lost:90,proof:45}
class Line extends EventTarget{
 sent=[]
 send(data){if(this.broken)throw Error('closed');this.sent.push(data);this.onsend?.(data)}
 hear(data='{"type":"beat"}'){this.dispatchEvent(Object.assign(new Event('message'),{data}))}
}
function wire(t){
 const a=new Line(),b=new Line(),ends=[]
 a.onsend=data=>{if(!a.cut)setTimeout(()=>b.hear(data))}
 b.onsend=data=>{if(!a.cut)setTimeout(()=>a.hear(data))}
 const pulses=[a,b].map((line,i)=>openPulse(line,quick,()=>ends.push(i)))
 t.after(()=>pulses.forEach(p=>p.stop()))
 return {a,b,ends,pulses}
}
test('a line stays open while the other side is heard, and ends once when it falls silent',async t=>{
 const {a,ends}=wire(t)
 await pause(250)
 assert.deepEqual(ends,[])
 a.cut=true
 await pause(200)
 assert.deepEqual(ends.sort(),[0,1])
 await pause(150)
 assert.equal(ends.length,2)
})
test('a clock that jumps either way during play changes nothing, and silence is still noticed',async t=>{
 const real=Date.now
 t.after(()=>{Date.now=real})
 for(const jump of [180e3,-180e3]){
  const {a,ends}=wire(t)
  await pause(40)
  Date.now=()=>real()+jump
  await pause(200)
  assert.deepEqual(ends,[],String(jump))
  a.cut=true
  await pause(200)
  assert.equal(ends.length,2)
  Date.now=real
 }
})
test('when it may have slept the other side is asked, and only silence ends the line',async t=>{
 const {a,ends,pulses}=wire(t)
 await pause(30)
 pulses[0].doubt()
 assert.ok(pulses[0].silence>=quick.lost-quick.proof)
 await pause(100)
 assert.deepEqual(ends,[])
 a.cut=true
 const t0=performance.now()
 pulses[0].doubt()
 while(!ends.length&&performance.now()-t0<300)await pause(3)
 assert.equal(ends[0],0)
 assert.ok(performance.now()-t0<quick.proof+25,'much sooner than ordinary silence')
})
test('what was already on its way before a sleep is not taken for an answer',async t=>{
 const {a,ends,pulses}=wire(t)
 await pause(30)
 a.cut=true
 pulses[0].doubt()
 for(let i=0;i<8;i++){a.hear();await pause(8)}
 assert.equal(ends[0],0)
})
test('waking up after a long absence by the wall clock ends the line at once',async t=>{
 const {ends,pulses}=wire(t),real=Date.now
 t.after(()=>{Date.now=real})
 await pause(30)
 Date.now=()=>real()+3600e3
 pulses[0].doubt(true)
 assert.deepEqual(ends,[0])
})
test('a line that can no longer send ends itself',async t=>{
 const line=new Line(),ends=[]
 line.broken=true
 const p=openPulse(line,quick,()=>ends.push(1))
 t.after(()=>p.stop())
 await pause(60)
 assert.deepEqual(ends,[1])
})
