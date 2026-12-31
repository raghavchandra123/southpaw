import test from 'node:test'
import assert from 'node:assert/strict'
import {words} from '../pair-ui.js'
import {picture,names} from '../pair-art.js'

test('every step has a picture and only a few plain words',()=>{
 for(const [side,steps] of Object.entries(words))for(const [step,[art,say,more]] of Object.entries(steps)){
  assert.ok(names.includes(art),side+' '+step)
  assert.match(picture(art),/^<svg /)
  assert.ok(say.split(' ').length<=6,say)
  assert.ok(more.split(' ').length<=10,more)
  assert.equal(/error|failed|server|webrtc|network|timeout|secret|token/i.test(say+more),false,say+more)
 }
})
test('a link that never opens names both causes, the Wi-Fi and a VPN',()=>{
 for(const side of ['screen','phone'])assert.match(words[side].blocked.join(' '),/Wi-Fi.*VPN/,side)
})
