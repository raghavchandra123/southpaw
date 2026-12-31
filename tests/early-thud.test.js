import test from 'node:test'
import assert from 'node:assert/strict'
import {EarlyThud,landingMs} from '../early-thud.js'

function setup(delay=20){
 const played=[]
 const audio={delay,play(name,power,wait){
  const s={name,power,wait,stopped:false,stop(){this.stopped=true}}
  played.push(s);return s
 }}
 return {thuds:new EarlyThud(audio),played}
}
const onPad={zone:'chest',distance:0,pad:0}
const reading=(o={})=>({hand:'left',reach:.75,commitment:.6,drive:{score:.7},contact:onPad,timing:{triggerMs:500},...o})
const weak={commitment:.4,drive:{score:0}}
const settled=(o={})=>({hand:'left',timing:{triggerMs:500},...o})

test('the thud starts when the arm is out, less the time the speaker needs',()=>{
 const h=setup(20),due=1000+landingMs(.75)-20
 h.thuds.expect(reading(),{capture:1000,now:due-30})
 assert.equal(h.played.length,1);assert.equal(h.played[0].name,'hit')
 assert(Math.abs(h.played[0].wait-.03)<1e-9)
 assert(landingMs(.6)>landingMs(.9)&&landingMs(1)>=0&&landingMs(.5)<150)
})
test('a signal that comes after the landing thuds at once',()=>{
 const h=setup()
 h.thuds.expect(reading(),{capture:1000,now:1200})
 assert.equal(h.played[0].wait,0)
 assert.equal(h.thuds.settle(settled(),1250),1200)
})
test('the later pictures of a punch never start a second thud or move the first',()=>{
 const h=setup(),due=1000+landingMs(.75)-20
 for(const [i,now] of [due-30,due-14,due+3].entries())h.thuds.expect(reading({reach:.75+.08*i}),{capture:1000+17*i,now})
 assert.equal(h.played.length,1);assert.equal(h.played[0].stopped,false)
 assert.equal(h.thuds.settle(settled(),due+20),due)
})
test('a punch settled before its thud has started gets its exact sound instead',()=>{
 const h=setup(),due=1000+landingMs(.6)-20
 h.thuds.expect(reading({reach:.6}),{capture:1000,now:due-40})
 assert.equal(h.thuds.settle(settled(),due-5),null)
 assert.equal(h.played[0].stopped,true)
})
test('each thud belongs to one punch only',()=>{
 const h=setup()
 h.thuds.expect(reading(),{capture:1000,now:1200})
 assert.equal(h.thuds.settle(settled({hand:'right'}),1250),null)
 assert.equal(h.thuds.settle(settled({timing:{triggerMs:400}}),1250),null)
 h.thuds.expect(reading({timing:{triggerMs:700}}),{capture:1200,now:1400})
 assert.equal(h.thuds.settle(settled({timing:{triggerMs:700}}),1450),1400)
 assert.equal(h.thuds.settle(settled({timing:{triggerMs:700}}),1450),null)
})
test('a pad met at any picture is enough, helped or not, because that punch can no longer miss',()=>{
 const h=setup(),miss={zone:'miss'}
 h.thuds.expect(reading({contact:miss}),{capture:1000,now:1030});assert.equal(h.played.length,0)
 h.thuds.expect(reading({contact:{...onPad,assisted:true,distance:40}}),{capture:1017,now:1047})
 assert.equal(h.played.length,1);assert(Math.abs(h.played[0].wait-(landingMs(.75)-20-47)/1000)<1e-9,'the landing is told by the first picture')
 h.thuds.expect(reading({contact:miss}),{capture:1033,now:1050});assert.equal(h.played[0].stopped,false)
})
test('a punch that looks light thuds as soon as any other, because drills count it in full',()=>{
 const h=setup(),due=1000+landingMs(.75)-20
 h.thuds.expect(reading(weak),{capture:1000,now:due-30});h.thuds.expect(reading(weak),{capture:1017,now:due-10})
 assert.equal(h.played.length,1);assert.equal(h.played[0].stopped,false)
 assert.equal(h.thuds.settle(settled(),due+20),due)
})
test('nothing sounds early when the fist never meets the target or its time is unknown',()=>{
 for(const [e,capture] of [[{contact:{zone:'miss'}},1000],[{contact:undefined},1000],[{},null]]){
  const h=setup()
  for(const now of [1200,1217])h.thuds.expect(reading(e),{capture,now})
  assert.equal(h.played.length,0);assert.equal(h.thuds.settle(settled(),1250),null)
 }
})
test('a muted thud leaves the punch its own sound',()=>{
 const thuds=new EarlyThud({delay:20,play(){}})
 thuds.expect(reading(),{capture:1000,now:1200})
 assert.equal(thuds.settle(settled(),1250),null)
})
