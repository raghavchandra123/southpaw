import test from 'node:test'
import assert from 'node:assert/strict'
import {Bout} from '../rivals.js'

const shell={guard:[true,true],lean:0,duck:false}
const strike=(hand,more={})=>({type:'strike',hand,style:'straight',aim:{x:0,y:.1},contact:{zone:'head',blocked:false},
 observations:4,visibility:.95,commitment:.85,excursion:1.7,elbowTravel:1.1,reach:.94,...more})
test('the left of a fast right-left is a punch, not a push',()=>{
 const pair=(first,second,gap,limit='push')=>{
  const g=new Bout({seed:4,rival:'rook'})
  g.step(600,shell)
  g.step(20,shell,[strike(first)]);g.drain()
  g.step(gap,shell,[strike(second,{limit})])
  return g.drain().find(e=>e.type==='punch')
 }
 for(const [a,b] of [['right','left'],['left','right']])for(const gap of [170,240,380]){
  const p=pair(a,b,gap)
  assert(!p.weak&&p.damage>0,gap+' '+p.decision.weakReasons);assert(!p.limit)
 }
 for(const p of [pair('left','left',240),pair('right','left',900),pair('right','left',90),pair('right','left',240,'reach')])assert(p.weak&&p.damage===0)
 assert.equal(pair('right','left',900).limit,'push')
})
