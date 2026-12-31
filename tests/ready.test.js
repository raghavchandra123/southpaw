import test from 'node:test'
import assert from 'node:assert/strict'
import {Ready} from '../ready.js'
import {referenceView} from '../reference-view.js'

const person=()=>{
 const p=Array.from({length:33},()=>[.5,.5,0,.95])
 const put=(i,x,y)=>{p[i]=[x,y,0,.95]}
 put(0,.5,.30);put(11,.56,.38);put(12,.44,.38);put(13,.58,.47);put(14,.42,.47);put(15,.54,.33);put(16,.46,.33)
 put(23,.54,.56);put(24,.46,.56);put(25,.54,.72);put(26,.46,.72);put(27,.54,.88);put(28,.46,.88)
 return p
}
test('the guard held before a round calibrates the detector on the same picture the round will use',()=>{
 const seen=[],detector={reset(){},update(f){seen.push(f)}}
 const ready=new Ready({detector,node:{},page:{}})
 const wide={p:person(),aspect:.75,zoom:1,source:'webrtc-mac',streamId:'a'}
 for(let t=0;t<200;t+=40)ready.watch({...wide,t},t,true)
 assert.ok(seen.length)
 const want=referenceView(wide)
 assert.equal(seen[0].aspect,want.aspect)
 assert.deepEqual(seen[0].p[11],want.p[11])
 assert.equal(seen[0].at,seen[0].t)
})
