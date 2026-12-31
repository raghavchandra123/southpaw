import test from 'node:test'
import assert from 'node:assert/strict'
import {OnTheWay} from '../on-the-way.js'
import {trainingMap} from '../equipment.js'
import {snapshot} from '../map-log.js'
import {toRing} from '../strikes.js'
import {focusContact} from '../career/contact.js'

const on={zone:'chest',pad:0,distance:0,anchor:{id:0}},off={zone:'miss',anchor:null,missDirection:'High'}
const seen=(y,contact,o={})=>({hand:'left',aim:{x:-.2,y},measuredAt:500+y,timing:{triggerMs:500},contact,...o})

test('a fist seen on the pad and read past it a moment later has hit the pad',()=>{
 const way=new OnTheWay()
 way.see(seen(.9,{...on,pad:1}));way.see(seen(.6,on));way.see(seen(.1,off))
 const end=seen(-.4,off,{measuredAt:560,reach:.95}),hit=way.land(end)
 assert.deepEqual(hit.contact,{...on,passed:end.aim});assert.deepEqual(hit.aim,{x:-.2,y:.6})
 assert.equal(hit.measuredAt,560);assert.equal(hit.reach,.95)
 assert.deepEqual(end.contact,off)
})
test('a punch that ends on the target is judged where it ended',()=>{
 const way=new OnTheWay(),end=seen(.2,{...on,zone:'head'})
 way.see(seen(.8,on));assert.equal(way.land(end),end)
})
test('a punch that never met the target still misses, and nothing carries over to another punch',()=>{
 const way=new OnTheWay(),miss=seen(-.4,off)
 way.see(seen(.1,off));assert.equal(way.land(miss),miss)
 way.see(seen(.8,on));assert.equal(way.land({...miss,hand:'right'}).contact,off)
 assert.equal(way.land({...miss,timing:{triggerMs:900}}).contact,off)
 way.see(seen(.8,on));assert.equal(way.land(miss).contact.zone,'chest');assert.equal(way.land(miss),miss)
 for(const e of [{type:'recover',hand:'left'},{...miss,timing:undefined},{...miss,contact:undefined}])assert.equal(way.land(e),e)
})
test('the review marks the pad where the fist met it',()=>{
 const map=trainingMap(1600,5000,{kind:'pads',time:5000}),pad=map.gloves[0]
 const read=y=>{const aim={x:pad.x/244,y:(y-324)/167},at=toRing(aim,map.width);return {hand:'left',type:'punch',aim,timing:{triggerMs:1},contact:{...map.hit(at.x,at.y,12,'left'),displayedAt:map.t,geometry:snapshot(map)}}}
 const way=new OnTheWay();way.see(read(pad.y+10))
 const e=way.land(read(-900)),marks=[]
 const c=new Proxy({},{get:(o,k)=>k==='canvas'?o:k==='translate'?(x,y)=>marks.push([x,y]):()=>({addColorStop(){}}),set:()=>true})
 focusContact({width:1600,height:900,getContext:()=>c},map,e)
 assert.equal(e.contact.pad,pad.id);assert(Math.abs(marks[0][0]-pad.x)<1&&Math.abs(marks[0][1]-pad.y-10)<1,String(marks))
})
