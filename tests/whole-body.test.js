import test from 'node:test'
import assert from 'node:assert/strict'
import {Hands} from '../current.js'
import {WholeBody,Steady,roomToKick} from '../whole-body.js'
import {stick,kickAt,bump} from './stick-player.js'

const run=(body,ms,motion,{fps=20,...player}={})=>{
 const rows=[]
 for(let t=0;t<ms;t+=1000/fps){const frame=stick({...player,...motion(t),t});rows.push({t,frame,pose:body.update(frame)})}
 return rows
}
const kicking=()=>{const b=new WholeBody();b.watchLegs(true);return b}

test('with kicks off the pose is exactly what the hand detector gives',()=>{
 const plain=new Hands(),body=new WholeBody()
 for(let t=0;t<5000;t+=50){const f=stick({...kickAt(1,2500)(t),lean:.1*bump(t,2500,200,100,200),t});assert.deepEqual(body.update({...f}),plain.update({...f}))}
 assert.equal(body.legs,null)
})
test('with kicks on and both feet down the pose only gains the legs',()=>{
 const plain=new Hands(),body=kicking()
 for(let t=0;t<4000;t+=50){
  const f=stick({lean:.05*Math.sin(t/300),t}),{legs,...rest}=body.update({...f})
  assert.deepEqual(rest,plain.update({...f}))
  if(t>1500)assert.equal(legs.ready,true)
 }
})
test('a kick arrives once in the pose, with the leg, and is never a slip, a duck or a dropped guard',()=>{
 for(const i of [0,1]){
  const swing=bump,rows=run(kicking(),5000,t=>({...kickAt(i,2500)(t),lean:(i?-1:1)*.2*swing(t,2520,220,60,260),hip:.2*swing(t,2520,220,60,260)}))
  const kicks=rows.flatMap(r=>r.pose.legs?.events??[]).filter(e=>e.type==='kick')
  assert.equal(kicks.length,1);assert.equal(kicks[0].leg,i?'right':'left')
  const late=rows.filter(r=>r.t>2650)
  assert.ok(late.every(r=>Math.abs(r.pose.lean)<=.68),'lean '+Math.max(...late.map(r=>Math.abs(r.pose.lean))))
  assert.ok(late.every(r=>!r.pose.duck))
 }
})
const flat={ready:true,valid:true,lean:0,duck:false,guard:[true,true]},up=(t,since,kicked=true)=>({ready:true,events:[],chamber:{leg:'left',since,kicked,foot:.6,knee:.4},landedAt:null}),down=landedAt=>({ready:true,events:[],chamber:null,landedAt})
const steady=()=>{const s=new Steady();return (t,pose,legs)=>s.hold({...flat,...pose},legs,t)}
test('a foot that leaves the floor without a kick takes no slip and no duck away',()=>{
 const at=steady();at(0,{},down(null))
 for(const [t,pose] of [[50,{lean:.4}],[100,{lean:.9}],[150,{lean:.9,duck:true}],[200,{lean:-.8}]]){
  const p=at(t,pose,up(t,40,false));assert.equal(p.lean,pose.lean);assert.equal(p.duck,!!pose.duck);assert.equal(p.footUp,t-40);assert.equal('kicking' in p,false)
 }
 assert.deepEqual(at(250,{lean:.9},down(null)),{...flat,lean:.9,footUp:210});assert.deepEqual(at(500,{lean:.5},down(null)),{...flat,lean:.5})
})
test('once a kick is known the pose from before it stands in until the foot is down',()=>{
 const at=steady();at(0,{},down(null));at(100,{lean:.1},down(null));at(300,{lean:.5},down(null))
 let p=at(400,{lean:.9,duck:true,guard:[false,true]},up(400,350,false))
 assert.equal(p.duck,true);assert.equal(p.lean,.9);assert.deepEqual(p.guard,[true,true])
 for(let t=500;t<950;t+=50){p=at(t,{lean:.9,duck:true,guard:[false,false]},up(t,350));assert.equal(p.duck,false);assert.equal(p.lean,.1);assert.equal(p.kicking,t-350);assert.deepEqual(p.guard,[true,true])}
 p=at(1000,{lean:.9,duck:true},down(910));assert.equal(p.lean,.1,'the lean of the kick is still going');assert.equal(p.duck,false);assert.equal('kicking' in p,false);assert.equal(p.footUp,650)
 p=at(1050,{lean:.2,guard:[false,true]},down(910));assert.equal(p.lean,.2);assert.deepEqual(p.guard,[true,true],'the arms come home a little later')
 p=at(1200,{lean:.2},down(910));assert.equal('footUp' in p,false,'he stands again')
 p=at(1550,{lean:.9,guard:[false,true]},down(910));assert.equal(p.lean,.9);assert.deepEqual(p.guard,[false,true])
})
test('a slip or a duck that starts as the foot lands is his at once',()=>{
 const at=steady();for(let t=0;t<=300;t+=50)at(t,{},down(null))
 for(let t=350;t<=800;t+=50)at(t,{lean:.3},up(t,340))
 at(850,{lean:.4},up(850,340));at(900,{lean:.5},up(900,340))
 const p=at(960,{lean:.9,duck:true},down(850));assert.equal(p.lean,.9);assert.equal(p.duck,true)
})
test('a kick that begins out of a duck or a slip stands him upright, and does not hold him down',()=>{
 const at=steady()
 for(let t=0;t<=300;t+=50)at(t,{lean:1,duck:true},down(null))
 let p
 for(let t=350;t<=900;t+=50){p=at(t,{lean:1,duck:true},up(t,340));assert.equal(p.duck,false);assert.equal(p.lean,.3)}
 for(let t=950;t<=1300;t+=50){p=at(t,{lean:.1},down(940));assert.equal(p.duck,false);assert.equal(p.lean,.1)}
})
test('a hand that comes up during the kick counts, and a guard that was down stays down',()=>{
 const at=steady()
 for(let t=0;t<400;t+=50)at(t,{guard:[false,false]},down(null))
 assert.deepEqual(at(450,{guard:[false,true]},up(450,350)).guard,[false,true])
 assert.deepEqual(at(500,{guard:[false,false]},up(500,350)).guard,[false,true],'and now swings')
})
test('a guard is only lent for a moment, however many kicks follow each other',()=>{
 const at=steady();for(let t=0;t<400;t+=50)at(t,{},down(null))
 const held=[];for(let t=400;t<6000;t+=50){const since=400+500*Math.floor((t-400)/500);if(at(t,{guard:[false,false]},t-since<400?up(t,since,t-since>150):down(since+350)).guard[0])held.push(t)}
 assert.ok(held.length>5);assert.ok(held.at(-1)<=350+1500,String(held.at(-1)))
 const step=steady();for(let t=0;t<400;t+=50)step(t,{},down(null))
 let last;for(let t=400;t<2000;t+=50)if(step(t,{guard:[false,false]},up(t,390,false)).guard[0])last=t
 assert.ok(last<=390+400,'less without a kick: '+last)
})
test('standing on one leg does not hold him for ever, and letting go is not a slip',()=>{
 const at=steady();at(0,{},down(null))
 let p;for(let t=50;t<4000;t+=50)p=at(t,{lean:.9,duck:true},up(t,0))
 assert.equal(p.lean,0);assert.equal(p.duck,false)
 at(4050,{lean:.4},up(4050,0));p=at(4100,{lean:.9,duck:true},up(4100,0));assert.equal(p.lean,.9);assert.equal(p.duck,true)
})
test('a pose lost in the middle of a kick is not a lost player, but only for a while',()=>{
 const at=steady();at(0,{},down(null));at(500,{},up(500,300))
 const gone={ready:false,valid:false,guard:[false,false]},nothing={ready:false,events:[],chamber:null,landedAt:null}
 assert.equal(at(550,gone,nothing).footUp,250)
 assert.equal('footUp' in at(1900,gone,nothing),false)
})
test('there is room to kick only with both feet in the picture and some distance to the camera',()=>{
 const at=(o={})=>roomToKick(stick({floor:1.45,...o}))
 assert.equal(at(),true)
 assert.equal(at({floor:1.75}),false,'toes at the edge')
 assert.equal(at({leg:.62,floor:1.6}),false,'too close')
 assert.equal(at({x:.05}),false,'at the side')
 assert.equal(at({seen:.2}),false,'feet hidden')
 assert.equal(roomToKick({p:null,aspect:1}),false)
 const cropped=stick({floor:1.45});assert.equal(roomToKick({...cropped,edges:[0,1,.0,.8]}),false,'the true picture ends above his feet')
})
test('how near he may stand does not depend on how wide the lens is',()=>{
 const wide=[-.5,1.5,-.5,1.5],at=(o,edges)=>roomToKick({...stick({floor:1.45,...o}),edges})
 assert.equal(at({},wide),true)
 for(const edges of [undefined,wide])assert.equal(at({leg:.62,floor:1.6},edges),false,'too close, however small he looks in a wide picture')
})
test('room has to last before a kick is asked for, and a lost foot takes it back at once',()=>{
 const body=kicking(),rows=run(body,5000,t=>({seen:t>4000?.1:.99}))
 const first=rows.find(r=>r.pose.legs?.room).t
 assert.ok(first>=700&&first<=1500,String(first))
 assert.equal(rows.at(-1).pose.legs.room,false)
})
test('the hand detector starting afresh does not lose a kick, a new picture starts the legs afresh',()=>{
 const body=kicking(),kicks=[]
 for(let t=0;t<4000;t+=50){if(t===2600)body.reset();if(t===2650)body.clear();kicks.push(...body.update(stick({...kickAt(1,2500)(t),t})).legs.events.filter(e=>e.type==='kick'))}
 assert.equal(kicks.length,1)
 assert.ok(body.kicks.sizes.length>6)
 body.update({...stick({t:4100}),streamId:'other'});assert.equal(body.kicks.sizes.length,1)
 for(let t=4150;t<5000;t+=50)body.update({...stick({t}),streamId:'other'})
 body.update({...stick({t:10}),streamId:'other'});assert.equal(body.kicks.sizes.length,1,'the clock went back')
 body.watchLegs(false);assert.equal(body.legs,null)
})
test('the game asks for a kick only through asked',()=>{
 const body=kicking(),seen=[];const real=body.kicks.update.bind(body.kicks)
 body.kicks.update=(f,o)=>{seen.push(o.expected);return real(f,o)}
 body.update(stick({t:0}));body.asked=true;body.update(stick({t:50}))
 assert.deepEqual(seen,[false,true])
 assert.equal(body.kicks.constructor.name,'KickDetector')
})
