import test from 'node:test'
import assert from 'node:assert/strict'
import {sessionOf, videoPlan, unchanged} from '../recording-plan.js'

function entry(id, careerId = 'blue', session = 7) {
  const clip = i => ({
    clipId: 'video' + id + i, roundId: id, bytes: 300, chunks: 10,
    complete: true, stoppedMs: 12, startedAt: 'today'
  })
  const settings = {format: 'career', session, careerId, round: 2}
  return {id, finishedAt: 'now', startedAt: 'then', frameCount: 22, settings, clips: [clip(1), clip(2)]}
}
test('workout video removal never selects a second career, session or free bout', () => {
  const a = entry('a'), b = entry('b')
  assert.equal(sessionOf(a), 'blue:7')
  for (const rows of [[], [a,a], [a,entry('c','red')], [a,entry('c','blue',8)],
      [a,{...b,settings:{format:'tutorial'}}], [a,{...b,videoOnly:true,settings:null}]]) {
    assert.throws(() => videoPlan(rows), /workout/)
  }
})
test('partial videos, unfinished rounds and missing tracking stay in storage', () => {
  const a = entry('a'), b = entry('b'), c = entry('c')
  b.clips[0].complete = false
  c.finishedAt = null
  const plan = videoPlan([a,b,c,{...entry('d'),videoOnly:true}])
  assert.deepEqual(plan,{eligible:[a], count:2, bytes:600, kept:6})
})
test('stale or altered selections invalidate a complete video operation', () => {
  const a = entry('a'), clips = a.clips
  assert.ok(unchanged(a,entry('a'),[...clips].reverse()))
  for (const b of [null,entry('b'),entry('a','green'),{...a,frameCount:23},{...a,finishedAt:null}]) {
    assert.equal(unchanged(a,b,clips),false)
  }
  for (const patch of [{bytes:301},{chunks:12},{clipId:'other'},{complete:false},{roundId:'b'},{stoppedMs:2}]) {
    assert.equal(unchanged(a,a,[clips[0],{...clips[1],...patch}]),false)
  }
  assert.equal(unchanged(a,a,[...clips,clips[0]]),false)
})
