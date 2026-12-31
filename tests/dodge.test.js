import assert from 'node:assert/strict'
import test from 'node:test'
import {Spar} from '../spar.js'

const open={guard:[false,false],duck:false,lean:0}
const wide=hand=>({type:'strike',hand,style:'straight',strength:.8,contact:{zone:'miss'}})
function straight(){
 for(let seed=400;seed<520;seed++){
  const r=new Spar({seed});r.step(r.until,open);r.drain()
  if(r.attackKind==='straight')return r
 }
}
function hold(r,ms,pose=open){const end=r.time+ms;while(r.time<end)r.step(Math.min(40,end-r.time),pose)}
// The trunk swings away from the punching hand just after a straight.
function throwing(before,hand='right'){
 const r=straight(),swing=hand==='right'?-.9:.9
 hold(r,r.until-r.time-before)
 r.step(20,open,[wide(hand)])
 hold(r,80,open);hold(r,160,{...open,lean:swing});hold(r,120)
 return r
}

test('a duck or slip straight after an own punch counts even though the punch tilted the body',()=>{
 for(const hand of ['left','right'])for(const move of [{duck:true},{lean:.9},{lean:-.9}]){
  const r=throwing(900,hand)
  hold(r,200,{...open,...move})
  hold(r,r.until-r.time+20)
  assert.equal(r.evades,1,hand+' '+JSON.stringify(move))
  assert.equal(r.hitsTaken,0)
 }
})
test('the body turn of a punch still counts as movement, once, and never as often as real ones',()=>{
 const r=throwing(560)
 hold(r,r.until-r.time+20)
 assert.equal(r.evades,1)
 const q=throwing(1000)
 q.step(20,open,[wide('right')]);hold(q,120,{...open,lean:-.9})
 hold(q,q.until-q.time+20)
 assert.equal(q.evades,0);assert(q.hitsTaken>0)
})
