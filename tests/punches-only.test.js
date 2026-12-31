import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {WorkoutRound} from '../career/round.js'
import {Bout} from '../rivals.js'
import {script} from './made-up-round.js'

// The digests were taken before the game knew about kicks. They may only
// change when a punch rule is meant to change.
const pinned={
 bag:'dcecb304b8aa1e29a5573762',
 pads:'da6dbb28f220059ba769fc0c',
 pair:'2a3c8404e368d4fd6acaee6d',
 ladder:'415a6b7e01b402e05534198d',
 guard:'8a1b85aaad7839c5b9ba64df',
 counter:'8a3c2e73915637b79e671851',
 spar:'30332496e9c89da358aeb94b',
 move:'05e97c78a51cdef4c9840f3c',
 fight:'e7f90cbc84cef23811160ebf',
 free:'0d3c040af1e3b6c8d92b31bd'
}
const tidy=(k,v)=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*1e6)/1e6:v
const digest=r=>createHash('sha256').update(JSON.stringify([r.events,r.summary,r.stars,r.report],tidy)).digest('hex').slice(0,24)

for(const kind of Object.keys(pinned))test('a round of '+kind+' with punches only plays exactly as it did before kicks',()=>{
 const make=kind==='free'?()=>new Bout({rival:'vex',seconds:60,level:'amateur',seed:7}):
  kind==='move'?()=>new WorkoutRound({kind:'spar',focus:'move',seconds:60,rival:'atlas',seed:41}):undefined
 const r=script(kind,{make})
 assert(r.summary.thrown>40,kind+' threw '+r.summary.thrown)
 assert.equal(digest(r),pinned[kind])
})
