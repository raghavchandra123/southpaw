import assert from 'node:assert/strict'
import test from 'node:test'
import {Hands as Model} from '../current.js'
function source(j){
 const p=Array.from({length:33},()=>[.5,.5,0,.99])
 p[0]=[.5,.22,-.1,.99]
 p[7]=[.55,.22,-.04,.99];p[8]=[.45,.22,-.04,.99]
 for(let i=0;i<2;i++){
  const k=i?-1:1
  const phase=(j+16*i)%32
  const r=Math.max(0,1-Math.abs(phase-17)/5)
  p[11+i]=[.5+k*.12,.37,-.12*r,.99]
  p[13+i]=[.5+k*.13,.55-.23*r,-.15-.12*r,.99]
  p[15+i]=[.5+k*(.065+.16*r),.29-.09*r,-.17-.34*r,.99]
  for(const n of [17,19,21])p[n+i]=[p[15+i][0]+k*.01,p[15+i][1]-.04,-.2-.34*r,.99]
  p[23+i]=[.5+k*.09,.74,0,.99]
  p[25+i]=[.5+k*.11,.96,0,.99]
 }
 const world=p.map(([x,y,z])=>[x-.5,y-.74,z])
 return {t:j*50,p,world,aspect:1}
}
function replay(fs){
 const d=new Model()
 const events=[]
 for(const f of fs){
  const r=d.update(f)
  assert(Array.isArray(r.events))
  for(const e of r.events){
   if(e.type==='strike')assert(Number.isFinite(e.confidence))
   if(e.type==='recover')assert(Number.isFinite(e.returnMs)&&e.returnMs>=0)
   events.push({...e,t:f.t})
  }
 }
 return events
}
const frames=Array.from({length:400},(_,i)=>source(i))

test('live detector is causal and repeated capture frames never produce duplicate events',()=>{
 const a=replay(frames)
 assert.deepEqual(a.filter(e=>e.t<=frames[199].t),replay(frames.slice(0,200)))
 assert.deepEqual(a,replay(frames.flatMap(f=>[f,f])))
})
test('missing frames, dropped video and absent world points cannot corrupt output',()=>{
 replay(frames.filter((_,i)=>i%5))
 replay(frames.map((f,i)=>({...f,world:null,p:i%10?f.p:null})))
})
test('stationary hands, including a held extension, cannot generate repeated strikes',()=>{
 const still=frames.map((f,i)=>({...source(i<30?0:17),t:f.t}))
 assert.equal(replay(still).filter(e=>e.t>2000&&e.type==='strike').length,0)
})
test('fresh reset clears both motion state and classifier history',()=>{
 const d=new Model()
 for(const f of frames)d.update(f)
 d.reset()
 const events=frames.flatMap(f=>d.update(f).events.map(e=>({...e,t:f.t})))
 assert.deepEqual(events,replay(frames))
})
