import test from 'node:test'
import assert from 'node:assert/strict'
import {Score} from '../career/sound.js'

test('the music drops under a count and comes back to where it was',()=>{
 const levels=[],score=new Score({mode:'fx',ctx:{currentTime:0}},{get:(k,d)=>d})
 score.playing={gain:{gain:{setTargetAtTime:v=>levels.push(v)}}}
 score.level()
 score.duck(true);score.duck(true)
 score.duck(false)
 assert.equal(levels.length,3)
 assert(levels[1]<.35*levels[0]&&levels[1]>0)
 assert.equal(levels[2],levels[0])
})
