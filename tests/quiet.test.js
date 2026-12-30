import test from 'node:test'
import assert from 'node:assert/strict'
import {stretched} from '../quiet.js'
const row=(t,...arms)=>({t,w:.1,arms:[0,1].map(i=>({x:.07,reach:.95,...arms[i]}))})
const wide=row(100),turned=row(300,{x:-.1},{x:.03})
test('Both arms stay straight after a wide stance',()=>{
 assert(stretched([wide,row(200),turned]))
 assert(!stretched([turned]))
 assert(!stretched([row(-150),turned]))
 assert(!stretched([row(250),turned]))
 assert(!stretched([row(100,{x:.01}),turned]))
})
test('A hand in guard or an arm retracted during the swing stays eligible',()=>{
 for(const i of [0,1]){
  const bent=Array(2).fill(undefined)
  bent[i]={reach:.63}
  assert(!stretched([wide,row(200,...bent),turned]))
  assert(!stretched([wide,row(200),row(300,...bent)]))
 }
})
