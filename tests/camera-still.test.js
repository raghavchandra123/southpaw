import test from 'node:test'
import assert from 'node:assert/strict'
import {Still,within} from '../camera-still.js'

test('one moving counter proves that the camera is alive',()=>{
 const s=new Still()
 for(let t=0;t<3000;t+=200)assert.equal(s.look(t,t<1000?t:1000,undefined,Math.min(t,2000)),Math.max(0,t-2000))
})
test('a page that stood still for a while does not blame the camera',()=>{
 const s=new Still()
 s.look(0,5);s.look(200,5)
 assert.equal(s.look(9000,5),0)
 assert.equal(s.look(9200,5),200)
})
test('without any counter nothing is known, so nothing is blamed',()=>{
 const s=new Still()
 for(let t=0;t<5000;t+=200)assert.equal(s.look(t,undefined,undefined),0)
})
test('an answer in time is passed on, one that is late is handed back',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 assert.equal(await within(Promise.resolve(7),100),7)
 await assert.rejects(within(Promise.reject(Error('busy')),100),/busy/)
 let give;const late=[],p=within(new Promise(r=>{give=r}),100,v=>late.push(v)),failed=assert.rejects(p,{name:'TimeoutError'})
 t.mock.timers.tick(100);await failed
 give('stream');await new Promise(setImmediate)
 assert.deepEqual(late,['stream'])
})
