import test from 'node:test'
import assert from 'node:assert/strict'
import {arenaTargets} from '../aim.js'
import {fairContact,reach} from '../fair-contact.js'
import {trainingMap} from '../equipment.js'
import {snapshot,restore} from '../map-log.js'
import {focusContact} from '../career/contact.js'
import {drawContact,describeShot} from '../review-round.js'

// An opponent facing the player. Head centre 0,320, chest 0,520.
function ring({left=[-60,340],right=[60,340],size=1}={}){
 const canvas={width:1600,height:900}
 const at=(x,y,s=1)=>({canvas,getTransform:()=>({a:s,b:0,c:0,d:s,e:800+x,f:y})})
 const map=arenaTargets(canvas,1000)
 map.torso(at(0,520),0);map.head(at(0,320))
 for(const [side,[x,y]] of [[-1,left],[1,right]]){
  const sx=side*170,ex=(sx+x)/2+side*60,ey=Math.max(500,y+60)
  map.arm(at(0,0),{side,sx,sy:470,ex,ey,cuffX:x+side*8,cuffY:y+70,x,y,size,a:0,attack:0})
 }
 return map
}
const down=[-250,760],up=[true,true],none=[false,false]
const judge=(map,x,y,guard,near=reach,hand='right')=>fairContact(map,{x,y},{hand,guard,reach:near})

test('a glove he holds up blocks, the same glove he is not holding up does not',()=>{
 const map=ring()
 assert.equal(map.hit(-60,330,12).hand,'left')
 const held=judge(map,-60,330,up)
 assert(held.blocked);assert.equal(held.zone,'glove')
 const loose=judge(map,-60,330,[false,true])
 assert(!loose.blocked);assert.equal(loose.zone,'head');assert.equal(loose.through,'left')
 assert.equal(loose.anchor.id,'head')
 assert.equal(judge(map,60,330,[false,true]).blocked,true)
})
test('an attacking glove that fills the view still stops the punch',()=>{
 const map=ring({left:[0,330],right:[250,760],size:2.4})
 assert(judge(map,0,320,none).blocked)
})
test('an attacking glove that hides his chest or belly stops a punch thrown there',()=>{
 for(const [y,zone] of [[570,'chest'],[700,'body']]){
  const map=ring({left:[0,y],right:[250,760],size:2.2})
  assert.equal(map.hit(0,y,12,null,l=>!l.block).zone,zone)
  assert.equal(map.hit(0,300).zone,'head')
  const c=judge(map,0,y,none)
  assert(c.blocked,zone);assert.equal(c.hand,'left');assert.equal(c.through,undefined)
  assert.equal(judge(map,0,240,none).zone,'head')
 }
})
test('a lowered glove in front of his chest or belly lets the punch through',()=>{
 for(const [y,zone] of [[500,'chest'],[650,'body']]){
  const map=ring({left:[-90,y],right:[250,760]})
  assert(map.hit(-90,y,12).blocked)
  const c=judge(map,-90,y,none)
  assert.equal(c.zone,zone);assert.equal(c.through,'left')
  assert(judge(map,-90,y,[true,false]).blocked)
 }
})
test('a lowered arm with nothing behind it stays a block, never a miss',()=>{
 const map=ring({left:[-330,800],right:[330,800]})
 assert.equal(map.hit(-330,810,12).blocked,true)
 const c=judge(map,-330,810,none)
 assert(c.blocked);assert.equal(c.through,undefined)
})
test('a punch on a lowered arm beside him stays on that arm, it is not pulled onto his body',()=>{
 const map=ring({left:down,right:[250,760]}),body=l=>!l.block
 let x=-250
 while(map.closest(x,740,body).distance>40)x++
 assert.equal(map.hit(x,740,12,null,body).zone,'miss')
 assert.equal(map.hit(x,740,12).hand,'left')
 const c=judge(map,x,740,none)
 assert(c.blocked);assert.equal(c.hand,'left');assert(!c.assisted&&!c.through)
})
test('a punch that reads just past him lands on the nearest part of him, a wide one still misses',()=>{
 const map=ring({left:down,right:[250,760]})
 const top=Math.min(...map.layers.find(l=>l.id==='head').points.map(p=>p[1]))+320
 const near=judge(map,0,top-50,none)
 assert.equal(near.zone,'head');assert(near.assisted&&!near.blocked)
 assert(Math.abs(near.y-top)<12)
 for(const [x,y] of [[0,top-90],[190,300],[-210,280],[420,500]]){
  const c=judge(map,x,y,none)
  assert.equal(c.zone,'miss');assert(!c.assisted)
 }
 assert.equal(judge(map,0,top-50,none,30).zone,'miss')
 const true_=judge(map,0,320,none)
 assert(!true_.assisted);assert.deepEqual([true_.x,true_.y],[0,320])
})
test('a punch that reads just past a raised glove meets that glove',()=>{
 const map=ring({left:[-150,300],right:[250,760]})
 let edge=-150
 while(map.hit(edge,300).hand==='left')edge--
 assert.equal(map.hit(edge-30,300,12).zone,'miss')
 const c=judge(map,edge-30,300,[true,false])
 assert(c.blocked&&c.assisted);assert.equal(c.hand,'left')
})
test('a near miss does not reach round a glove that hides his face',()=>{
 const map=ring({left:[0,330],right:[250,760],size:2.4})
 let top=330
 while(map.hit(0,top).hand==='left')top--
 const c=judge(map,0,top-30,none)
 assert(c.blocked&&c.assisted);assert.equal(c.hand,'left')
})
test('pads and the bag keep their own rule',()=>{
 for(const kind of ['pads','pair','ladder','bag']){
  const map=trainingMap(1600,0,{kind,time:0})
  for(const [x,y] of [[-80,330],[90,600],[300,400],[-500,200]])assert.deepEqual(judge(map,x,y,none),map.hit(x,y,12,'right'))
 }
})
function canvas(){
 const points=[]
 const ctx=new Proxy({save(){},restore(){},translate(x,y){points.push([x,y])},arc(x,y){points.push([x,y])},
  createRadialGradient(){return {addColorStop(){}}}},{get:(t,k)=>t[k]??(()=>{}),set:()=>true})
 return {points,width:1600,height:900,getContext:()=>ctx}
}
test('replay and review mark a helped punch where it landed, and older recordings as they were judged',()=>{
 const map=ring({left:down,right:[250,760]}),y=165,aim={x:0,y:(y-324)/167}
 const saved=restore(snapshot(map))
 const contact={...judge(map,0,y,none),guard:none,displayedAt:1000,geometry:snapshot(map)}
 assert(contact.assisted)
 const e={type:'punch',hand:'right',aim,contact}
 for(const draw of [c=>focusContact(c,{...saved,t:1000},e),c=>assert(drawContact(c,e))]){
  const c=canvas();draw(c)
  assert(c.points.length>0)
  for(const [px,py] of c.points)assert(Math.hypot(px-contact.x,py-contact.y)<1e-6)
 }
 const old={...e,missed:true,contact:{...map.hit(0,y,12,'right'),displayedAt:1000,geometry:snapshot(map)}}
 assert.equal(old.contact.zone,'miss')
 const c=canvas();focusContact(c,{...saved,t:1000},old)
 assert(c.points.length>0)
 for(const [px,py] of c.points)assert(Math.hypot(px,py-y)<1e-6)
 const {advice}=describeShot({punch:{...e,number:1,at:900,zone:'head'}})
 assert.match(advice,/close/i);assert.doesNotMatch(advice,/pad/)
})
test('the review never says a helped punch counted when it did nothing',()=>{
 const weak={number:1,at:900,hand:'right',zone:'head',weak:true,contact:{zone:'head',assisted:true},decision:{weakReasons:['lowCommitment']}}
 assert.equal(describeShot({punch:weak}).advice,'The arm did not travel far enough.')
 assert.match(describeShot({punch:{...weak,drill:true}}).advice,/counts/)
})
