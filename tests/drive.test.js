import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Spar} from '../spar.js'
import {bodyFrame,bodyDrive} from '../drive.js'
function strike(g,{score=.08,gap=420,hand='left',zone='head',missing=false,...rest}={}){
 g.time+=gap
 g.stamina=100
 const e={hand,style:'straight',type:'strike',aim:{x:0,y:zone==='body'?1.6:.08},
  contact:{zone,blocked:false},excursion:.94,elbowTravel:.71,reach:.91,visibility:.97,
  commitment:.96,observations:4,sampled:true,drive:missing?null:{score},...rest}
 g.motion(e)
 const x=g.drain().find(s=>s.type==='punch')
 assert(x)
 return x
}
test('in Club support controls damage, not recognition, and never amplifies the ordinary arm score',()=>{
 const fire=score=>strike(new Spar({seed:17,level:'club'}),{score})
 const a=fire(0),b=fire(.5),c=fire(1)
 assert(a.damage>0&&a.damage<b.damage&&b.damage<c.damage)
 assert.equal(fire(3).damage,c.damage)
 assert.equal(fire(NaN).damage,c.damage)
 assert.equal(strike(new Spar({seed:17}),{score:1,limit:'push'}).damage,0)
})
test('a mixed-level light sequence remains readable across a short rest or an opposite tap',()=>{
 for(const rest of [2900,4799,4801,5000]){
  const g=new Spar({seed:17})
  for(let i=0;i<6;i++)strike(g,{hand:i%2?'left':'right',zone:i%2?'body':'head'})
  assert.equal(strike(g,{hand:'right',limit:'push'}).damage,0)
  const late=strike(g,{gap:rest,zone:'body'})
  assert(late.decision.predictable&&late.braced)
  assert(late.damage<.6)
  const newShot=strike(g,{hand:'right',score:1})
  assert(!newShot.decision.predictable)
 }
})
test('a genuine opening remains effective after repeated jabs',()=>{
 const g=new Spar({seed:17})
 for(let i=0;i<5;i++)strike(g,{hand:'left'})
 g.counterUntil=g.time+1000
 g.fromDodge=true
 const counter=strike(g,{zone:'body',score:1,hand:'right'})
 assert(counter.counter&&!counter.braced&&counter.damage>2)
})
test('isolated incomplete tracking preserves arm scoring, persistent repeat attacks remain readable',()=>{
 const g=new Spar({seed:17})
 const x=strike(g,{missing:true})
 assert(!x.braced&&x.damage>2.5)
 let r=x
 for(let i=0;i<12;i++)r=strike(g,{missing:true,zone:i%2?'body':'head',gap:i%3?380:2700})
 assert(r.braced&&r.decision.predictable)
 assert.equal(bodyFrame({p:null}),undefined)
 assert.equal(bodyDrive([],0,{timing:{triggerMs:80},sampled:true}),null)
})

test('easy rewards a committed open strike, missing or weak torso evidence earns no bonus',()=>{
 const fire=(score,options={})=>strike(new Spar({seed:17}),{score,...options})
 const solid=fire(1),arm=fire(.1),missing=fire(NaN),unknown=fire(1,{missing:true})
 assert.equal(solid.damage,8.5)
 assert(arm.damage<missing.damage&&missing.damage<solid.damage)
 assert.equal(unknown.damage,missing.damage)
 assert.equal(unknown.decision.surge,0)
 assert.equal(fire(1,{commitment:.8}).decision.surge,0)
 assert.equal(fire(1,{limit:'reach'}).damage,0)
 assert.equal(fire(1,{contact:{zone:'miss'}}).damage,0)
 assert.equal(fire(1,{contact:{zone:'glove',blocked:true}}).decision.surge,0)
 assert.equal(fire(1,{contact:{zone:'glove',blocked:true}}).damage,
   fire(NaN,{contact:{zone:'glove',blocked:true}}).damage)
 const g=new Spar({seed:25})
 for(let i=0;i<5;i++)strike(g,{score:1})
 const read=strike(g,{score:1})
 assert(read.braced)
 assert.equal(read.decision.surge,0)
})
test('an easy body turn can support a clean extension but cannot reward a weak wrist, braced repeat or miss',()=>{
 const value=(shift,extra={})=>strike(new Spar({seed:33}),{commitment:.84,drive:{score:.88,shift},...extra})
 assert(value(.075).damage>value(0).damage)
 assert.equal(value(.075,{visibility:.25}).damage,0)
 assert.equal(value(.075,{commitment:.30}).damage,0)
 assert.equal(value(.075,{contact:{zone:'miss'}}).damage,0)
 assert.equal(value(.075,{contact:{zone:'glove',blocked:true}}).decision.surge,0)
 assert.equal(value(NaN).damage,value(0).damage)
 assert.equal(value(Infinity).damage,value(0).damage)
})
