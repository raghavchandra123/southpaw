import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {breathless,heave} from '../winded.js'
import {cornerAdvice} from '../career/interval.js'

const brush=()=>{
 const seen=[]
 return {seen,start(){},end(){},c:{globalAlpha:1},oval:(...a)=>seen.push(a)}
}
test('an opponent with his breath is drawn exactly as before',()=>{
 const p=brush()
 breathless(p,1234,0)
 assert.equal(p.seen.length,0)
 assert.equal(heave(1234,0),0)
})
test('a winded opponent heaves and breathes hard, and never leaves the frame',()=>{
 for(let t=0;t<4000;t+=70){
  const p=brush()
  breathless(p,t,1)
  assert(p.seen.length>10)
  assert(p.seen.every(([x,y,a,b])=>[x,y,a,b].every(Number.isFinite)&&a>0&&b>0))
  assert(heave(t,1)>=0&&heave(t,1)<40)
 }
})
test('losing his wind is heard, and his bar does not look like his health',()=>{
 const page=readFileSync(new URL('../fight.js',import.meta.url),'utf8'),sounds=readFileSync(new URL('../corner-audio.js',import.meta.url),'utf8')
 const played=page.match(/e\.type==='winded'\)audio\.play\('(\w+)'\)/)?.[1]
 assert(played);assert(sounds.includes("case '"+played+"'"))
 assert.match(page,/\$\('tire'\)\.style\.background=game\.winded\?windedColour:''/)
})
test('the breath and sweat clear his own gloves, above and beside the head',()=>{
 for(let t=0;t<3000;t+=90){
  const p=brush()
  breathless(p,t,1)
  assert(p.seen.filter(([x,y])=>y<-70).length>=4)
  assert(p.seen.some(([x,y,a])=>Math.abs(x)>90&&y<20&&a>30))
 }
})
test('the corner and the screen never scold him for working hard',()=>{
 const r={kind:'spar',won:true,thrown:180,lowGas:90,miss:5,touches:0,braced:0,landed:120,blocked:40,taken:3,guarded:9}
 assert.doesNotMatch(cornerAdvice(r),/shorter|refill|low/i)
 const page=readFileSync(new URL('../fight.js',import.meta.url),'utf8')
 assert.doesNotMatch(page,/Low stamina|shorter bursts|return 'Tired'/)
})
