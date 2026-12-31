import test from 'node:test'
import assert from 'node:assert/strict'
import {Feet} from '../feet.js'
import {trainingMap} from '../equipment.js?v=49'
import {WorkoutRound} from '../career/round.js?v=50'
import {shotsIn,describeShot,drawContact} from '../review-round.js?v=50'
import {RoundTape,caption} from '../career/tape.js?v=50'
import {contactFrame} from '../career/contact.js?v=49'
import {cornerAdvice} from '../career/interval.js?v=49'

const punch={type:'punch',number:1,hand:'left',at:1000,zone:'head',aim:{x:0,y:.1},decision:{judged:1}}
const foot=(o={})=>({type:'punch',limb:'foot',kick:1,hand:'right',at:1500,zone:'body',damage:6.9,braced:false,aim:{x:.1,confidence:.5},decision:{judged:2,counted:true},...o})
test('saved kicks sit among the punches in the review, in the order they came',()=>{
 const late={...punch,number:2,at:2000}
 const shots=shotsIn([{events:[punch,foot(),{...foot(),type:'hit'},{type:'shotReceipt',limb:'foot',kick:1},late]}])
 assert.deepEqual(shots.map(s=>s.punch.at),[1000,1500,2000]);assert.ok(shots[1].hit&&shots[1].receipt)
 const d=describeShot(shots[1])
 assert.equal(d.hand,'Right leg');assert.equal(d.status,'Clean');assert.equal(d.marks,2)
 assert.match(d.label,/^Kick/);assert.doesNotMatch(d.label+d.advice,/undefined/)
 assert.doesNotMatch(describeShot({punch:foot({braced:true})}).advice,/undefined/)
})
test('the review draws where a kick landed',()=>{
 const arcs=[],ctx=new Proxy({arc:(x,y)=>arcs.push([x,y])},{get:(o,k)=>o[k]??(()=>{}),set:()=>true}),canvas={width:410,height:410,getContext:()=>ctx}
 const g=new WorkoutRound({kind:'bag',seconds:60,rival:'rook',seed:9,level:'amateur',kicks:true}),strike=new Feet().strike('left',trainingMap(1600,0,g.equipment))
 assert.equal(drawContact(canvas,foot({contact:strike.contact})),true);assert.deepEqual(arcs[0],[strike.contact.x,strike.contact.y])
})
test('a kick can be a highlight and the replay stops on the picture it landed on',()=>{
 const contact={displayedAt:900,x:3,y:500,zone:'body',anchor:{id:0,u:0,v:0}},e=foot({contact})
 assert.equal(contactFrame({e,frames:[{t:860},{t:900},{t:940}]}).t,900)
 const c=caption(e,undefined,'fight');assert.match(c.headline,/^Kick/);assert.doesNotMatch(c.headline+c.tip+c.label,/undefined|glove|NaN/)
 const tape=new RoundTape();tape.recents=Array.from({length:8},(_,i)=>({t:1000+i*20}));tape.last=1140
 tape.record(e,1150);assert.ok(tape.picks.has('kick'))
 tape.picks.get('kick').frames.push({t:1350});const {clips}=tape.review([],'fight');assert.equal(clips[0].key,'kick')
})
test('a round of kicks alone is not a round where nothing came through',()=>{
 const r={kind:'bag',thrown:0,kicks:20,miss:0,lowGas:0,touches:0,braced:0,landed:0,blocked:0,taken:0,guarded:0,counters:0,clean:0,evades:0,won:true}
 assert.doesNotMatch(cornerAdvice(r),/No punches/);assert.match(cornerAdvice({...r,kicks:0}),/No punches/)
 const {kicks,...old}=r;assert.match(cornerAdvice(old),/No punches/)
})
