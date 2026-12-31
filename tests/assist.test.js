import test from 'node:test'
import assert from 'node:assert/strict'
import {trainingMap} from '../equipment.js'
import {snapshot,restore} from '../map-log.js'
import {toRing} from '../strikes.js'
import {focusContact} from '../career/contact.js'
import {drawContact} from '../review-round.js'

const kinds=['pads','pair','ladder']
const times=[0,3900,6850,12500,38001,82281]
const top=map=>Math.min(...map.gloves.map(g=>g.y-g.ry))
const each=fn=>{
 for(const kind of kinds)for(const width of [380,735,1600])for(const time of times)for(const pattern of [0,3,7]){
  const map=trainingMap(width,time,{kind,time,pattern})
  for(const g of map.gloves)fn(map,g,Math.min(1,width/735))
 }
}
test('a near miss lands inside the pad on the side the punch came from',()=>{
 each((map,g,s)=>{
  const hand=g.id?'right':'left',side=g.id?1:-1
  for(const [dx,dy] of [[0,-(g.ry+45*s)],[side*(g.rx+25*s),0],[side*30*s,-(g.ry+30*s)],[0,g.ry+Math.max(14,18*s)]]){
   const hit=map.hit(g.x+dx,g.y+dy,12,hand)
   assert.equal(hit.pad,g.id)
   assert.equal(hit.assisted,true)
   assert.equal(hit.zone,map.zone(g.y))
   assert(Math.hypot((hit.x-g.x)/g.rx,(hit.y-g.y)/g.ry)<=.61)
   assert(hit.distance>12*s)
   assert.deepEqual(map.resolve(hit.anchor),{x:g.x+hit.anchor.u,y:g.y+hit.anchor.v})
  }
 })
})
test('a true hit is not marked as assisted and keeps its place',()=>{
 each((map,g)=>{
  const hit=map.hit(g.x+9,g.y-14,12,'left')
  assert.equal(hit.assisted,undefined)
  assert.deepEqual([hit.x,hit.y,hit.pad],[g.x+9,g.y-14,g.id])
 })
})
test('low pads forgive a fist that reads high more than high pads do',()=>{
 const reach=(map,g)=>{let d=0;while(map.hit(g.x,g.y-g.ry-d,12,g.id?'right':'left').zone!=='miss')d++;return d}
 for(const kind of kinds){
  const spare={}
  for(let time=0;time<60000;time+=500){
   const map=trainingMap(1600,time,{kind,time})
   for(const g of map.gloves)(spare[map.zone(g.y)]??=[]).push(reach(map,g))
  }
  assert(Math.min(...spare.body)>Math.max(...spare.head)+25,kind)
 }
})
test('a punch between the pads that is too far from its own side takes the other pad',()=>{
 const map=trainingMap(1600,5000,{kind:'pads',time:5000})
 const [a,b]=map.gloves,high=a.y<b.y?a:b,low=high===a?b:a
 assert(low.y-high.y>250)
 const hit=map.hit(low.id?18:-18,high.y,12,low.id?'right':'left')
 assert.equal(hit.pad,high.id)
 assert.equal(hit.zone,'head')
})
test('a wild punch still misses and the bag gets no assist',()=>{
 each((map,g,s)=>{
  assert.equal(map.hit(g.x,top(map)-170*s,12,'left').zone,'miss')
  assert.equal(map.hit((g.id?1:-1)*400*s,g.y,12,'left').zone,'miss')
  assert.equal(map.hit(NaN,g.y,12,'left').zone,'miss')
 })
 const bag=trainingMap(1600,0,{kind:'bag'})
 assert.equal(bag.equipment.v,3)
 assert.equal(bag.hit(0,60,12,'left').zone,'miss')
})
test('assisted maps replay the same way and older maps never gain an assist',()=>{
 each((map,g,s)=>{
  assert.equal(snapshot(map).v,6)
  const copy=restore(JSON.parse(JSON.stringify(snapshot(map))))
  assert.deepEqual(copy.gloves,map.gloves)
  for(const hand of ['left','right'])for(const dy of [-60,0,30])
   assert.deepEqual(copy.hit(g.x+7,g.y+dy*s,12,hand),map.hit(g.x+7,g.y+dy*s,12,hand))
  const {kind,time,pattern}=map.equipment
  const old=trainingMap(map.width,time,{v:kind==='pair'?4:3,kind,time,pattern})
  assert.deepEqual(old.gloves,map.gloves)
  assert.equal(restore(snapshot(old)).hit(g.x,g.y-g.ry-45*s,12,g.id?'right':'left').zone,'miss')
 })
 assert.throws(()=>restore({...snapshot(trainingMap(900,0,{kind:'pads'})),kind:'bag'}))
 assert.throws(()=>restore({...snapshot(trainingMap(900,0,{kind:'pads'})),v:5}))
})
function canvas(){
 const points=[]
 const ctx=new Proxy({save(){},restore(){},translate(x,y){points.push([x,y])},arc(x,y){points.push([x,y])},
  createRadialGradient(){return {addColorStop(){}}}},{get:(t,k)=>t[k]??(()=>{}),set:()=>true})
 return {points,width:1600,height:900,getContext:()=>ctx}
}
test('replay and review draw an assisted punch on the pad it scored on',()=>{
 const map=trainingMap(1600,2412,{kind:'pads',time:2412})
 const g=map.gloves[1],aim={x:(g.x+10)/244,y:(g.y-g.ry-50-324)/167}
 const at=toRing(aim,1600),contact={...map.hit(at.x,at.y,12,'right'),displayedAt:map.t,geometry:snapshot(map)}
 assert.equal(contact.assisted,true)
 const e={type:'punch',hand:'right',aim,contact}
 for(const draw of [c=>focusContact(c,map,e),c=>assert(drawContact(c,e))]){
  const c=canvas();draw(c)
  assert(c.points.length>0)
  for(const [x,y] of c.points)assert(Math.hypot(x-contact.x,y-contact.y)<1e-6)
 }
 const miss={...e,missed:true,aim:{x:2,y:1},contact:{...map.hit(488,491,12,'right'),geometry:snapshot(map)}}
 const c=canvas();assert(drawContact(c,miss))
 for(const [x,y] of c.points)assert(Math.hypot(x-488,y-491)<1e-6)
})
test('a punch that reads a little under its pad still lands, one far below does not',()=>{
 const m=trainingMap(1600,0,{kind:'pads',time:0,seq:0})
 const high=m.gloves.slice().sort((a,b)=>a.y-b.y)[0],hand=high.id?'right':'left'
 const near=m.hit(high.x,high.y+high.ry+78,12,hand)
 assert.equal(near.pad,high.id);assert(near.assisted)
 assert.equal(m.hit(high.x+(high.id?120:-120),high.y+high.ry+200,12,hand).zone,'miss')
})
