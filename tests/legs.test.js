import test from 'node:test'
import assert from 'node:assert/strict'
import {withLegs} from '../legs.js'
import {Hands} from '../current.js'
import {KickDetector} from '../kicks.js'
import {stick,kickAt} from './stick-player.js'

class Always{
 constructor(){this.sides=[{last:-Infinity,low:.9},{last:-Infinity,low:.9}];this.kick=-Infinity}
 update({t,arms},_){if(!arms)return -1;this.sides[1].last=t;this.sides[1].low=arms[1].q;return 1}
}
const arms=()=>[{q:.1},{q:.8}],signal=(t,legs)=>({t,arms:arms(),legs})
const up=since=>({ready:true,chamber:{leg:'left',since,kicked:true},landedAt:null})

test('without leg news the policy underneath decides alone',()=>{
 const p=new (withLegs(Always))();p.kick=990
 for(const legs of [undefined,null,{ready:false,chamber:null,landedAt:null}])assert.equal(p.update(signal(1000,legs),[]),1)
 assert.equal(p.kick,990)
 assert.equal(p.update({t:1050},[]),-1)
})
test('an arm swinging while a leg is up is not a punch and costs no cooldown',()=>{
 const p=new (withLegs(Always))()
 assert.equal(p.update(signal(1000,up(700)),[]),-1)
 assert.equal(p.sides[1].last,-Infinity)
 assert.equal(p.sides[1].low,.8)
 assert.equal(p.update(signal(1400,{ready:true,chamber:null,landedAt:1380}),[]),1)
})
test('a lift that was not called a kick never costs a punch',()=>{
 for(const [foot,knee] of [[.36,.06],[.2,.3],[.45,.3]]){
  const legs={ready:true,chamber:{leg:'left',since:500,kicked:false,foot,knee},landedAt:null}
  assert.equal(new (withLegs(Always))().update(signal(1000,legs),[]),1)
 }
})
test('a punch already on its way when the foot leaves the floor still counts',()=>{
 const p=new (withLegs(Always))()
 assert.equal(p.update(signal(1000,up(930)),[]),1)
})
test('right after landing the arm that swung down on the kicking side comes home, the other hand may punch',()=>{
 const low={q:.1,yHead:1.4,xHead:.9},home={q:.8,yHead:.1,xHead:.2},down={ready:true,chamber:null,landedAt:1200}
 const run=(leg,then,at=1300,kicked=true)=>{const p=new (withLegs(Always))();p.update({t:1150,arms:[low,then],legs:{ready:true,chamber:{leg,since:700,kicked,foot:.2,knee:0},landedAt:null}},[]);return p.update({t:at,arms:[low,home],legs:down},[])}
 assert.equal(run('right',low),-1)
 assert.equal(run('left',low),1,'the other hand')
 assert.equal(run('right',home),1,'a hand that stayed at the chin')
 assert.equal(run('right',low,1700),1,'later')
 assert.equal(run('right',low,1300,false),1,'only a step')
})
test('the hand detector ignores the legs until it is told about them',()=>{
 const plain=new Hands(),off=new Hands(),on=new Hands(),kicks=new KickDetector()
 assert.equal(off.legs,null)
 for(let t=0;t<4000;t+=50){
  const frame=stick({t}),a=plain.update(frame);off.legs=null
  assert.deepEqual(off.update(frame),a)
  on.legs=kicks.update(frame);assert.deepEqual(on.update(frame),a)
 }
 let seen=0;for(let t=4000;t<7000;t+=50){const frame=stick({...kickAt(1,5000)(t),t});on.legs=kicks.update(frame);if(on.legs.chamber)seen++;on.update(frame)}
 assert.ok(seen>4)
 on.reset();assert.ok(on.legs)
})
