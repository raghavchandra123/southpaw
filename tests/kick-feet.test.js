import test from 'node:test'
import assert from 'node:assert/strict'
import {Feet,kickPoint} from '../feet.js'
import {KickSwitch} from '../kick-switch.js'
import {trainingMap} from '../equipment.js?v=49'
import {RingHistory} from '../ring-history.js?v=49'
import {WorkoutRound} from '../career/round.js?v=50'
import {snapshot,restore} from '../map-log.js?v=49'

const pads=t=>trainingMap(1600,t,{kind:'pads',time:0,seq:0})
const heard=(o={})=>({ready:true,room:true,chamber:null,landedAt:null,events:[],...o})
const seen={type:'kick',id:3,leg:'left',at:5000,measuredAt:5000,liftedAt:4750,expected:false,settled:false,legConfidence:1,height:{band:'body',value:.6,confidence:.3},aim:{x:.2,confidence:.5},strength:.7,speed:6,lift:{foot:.5,knee:.4},observations:5}

test('a kick lands on the last picture drawn before the foot got there',()=>{
 const feet=new Feet(),history=new RingHistory()
 for(const at of [1000,1040,1080,1120,1160])history.paint(pads(at),at,[true,true],{counterUntil:0})
 feet.hear(heard({events:[seen]}),{mediaMs:5000,capture:1010,at:1150,playing:true})
 const [s]=feet.strikes(history,pads(1160))
 assert.equal(s.contact.displayedAt,1080);assert.equal(s.contact.drawAt,1080)
 assert.deepEqual([s.type,s.limb,s.hand,s.id,s.liftedAt],['strike','foot','left',3,4750])
 assert.equal(s.contact.counterBasis,'capture');assert.equal(s.contact.counterWindow,null)
 assert.deepEqual(feet.strikes(history,null),[],'only once')
})
test('without a shared clock the kick lands on the newest picture',()=>{
 const feet=new Feet(),history=new RingHistory(),map=pads(1160)
 history.paint(map,1160,[true,true],{counterUntil:0})
 feet.hear(heard({events:[seen]}),{mediaMs:5000,capture:null,at:1170,playing:true})
 const [s]=feet.strikes(history,map);assert.equal(s.contact.displayedAt,1160);assert.equal(s.contact.counterBasis,'decision')
})
test('a reply is timed from the moment the foot left the floor',()=>{
 const feet=new Feet(),history=new RingHistory()
 history.grant={until:900,drawAt:800,end:1640}
 history.draws=[{map:pads(800),drawAt:800}]
 feet.hear(heard({events:[seen]}),{mediaMs:5000,capture:1800,at:1900,playing:true})
 assert.deepEqual(feet.strikes(history,null)[0].contact.counterWindow,{until:900,elapsedMs:1080,remainingMs:90})
})
test('a camera time that cannot be right is not used, for a kick as for a punch',()=>{
 for(const capture of [1870,1200,NaN]){
  const feet=new Feet(),history=new RingHistory(),map=pads(1800)
  history.paint(map,1800,[true,true],{counterUntil:0})
  feet.hear(heard({events:[seen]}),{mediaMs:5000,capture,at:1860,playing:true})
  const {contact}=feet.strikes(history,map)[0];assert.equal(contact.counterBasis,'decision');assert.equal('counterWindow' in contact,false);assert.equal(contact.sampleCaptureMs,null)
  assert.equal(contact.displayedAt,1800);assert.equal(history.sample(5000,capture,1860,map).capture,null)
 }
})
test('kicks between rounds are not saved up for the next one',()=>{
 const feet=new Feet();feet.hear(heard({events:[seen]}),{mediaMs:5000,capture:null,at:1,playing:false});assert.equal(feet.due.length,0)
})
test('one kick heard on both legs lands once, because a second foot cannot leave the floor while the first is still up',()=>{
 const feet=new Feet(),hear=(e,t)=>feet.hear(heard({events:[{...seen,...e,at:t,measuredAt:t}]}),{mediaMs:t,capture:null,at:t,playing:true}),count=()=>feet.strikes(new RingHistory(),pads(0)).map(s=>s.hand)
 hear({id:1,leg:'right',liftedAt:4750},5000);hear({id:2,leg:'left',liftedAt:4750},5300);hear({id:3,leg:'left',liftedAt:5120},5290);assert.deepEqual(count(),['right'])
 hear({id:4,leg:'left',liftedAt:5260},5460);assert.deepEqual(count(),['left'],'a quick kick from the other leg')
 hear({id:1,leg:'right',liftedAt:150},400);assert.deepEqual(count(),['right'],'the camera clock started again')
})
test('a second kick from the same leg counts, even if the foot never touched the floor',()=>{
 const feet=new Feet()
 for(const [id,t] of [[1,5000],[2,5420]])feet.hear(heard({events:[{...seen,id,at:t,measuredAt:t}]}),{mediaMs:t,capture:null,at:t,playing:true})
 assert.equal(feet.due.length,2)
})
test('the drawing gets the leg in the air, the landed kick and the call',()=>{
 const feet=new Feet(),g=new WorkoutRound({kind:'bag',seconds:60,rival:'rook',seed:9,level:'amateur',kicks:true}),map=trainingMap(1600,0,g.equipment)
 feet.hear(heard({chamber:{leg:'right',since:4900,kicked:false,foot:.4,knee:.3}}),{mediaMs:5000,capture:null,at:100,playing:true})
 assert.deepEqual(feet.view(g,110),{leg:'right',foot:.4,knee:.3,up:100,kicked:false,age:1e6,hit:null,call:null})
 assert.equal(feet.view(g,500).leg,null,'a lost leg is not left hanging')
 g.step(20,{valid:true,guard:[true,true],duck:false,lean:0},[{...seen,...feet.strike('right',map)}])
 const punch=g.drain().find(e=>e.type==='punch'),force=feet.land(punch,200)
 const v=feet.view(g,260)
 assert.equal(v.age,60);assert.equal(v.hit.leg,'right');assert.equal(v.hit.level,force.level);assert.ok(['solid','huge'].includes(force.level))
 assert.ok(Number.isFinite(v.hit.x)&&v.hit.anchor)
 assert.notEqual(feet.view(g,260),v)
 assert.equal(feet.view({kicks:null},260),null)
 g.kicks.calls.start(g,'opening');assert(feet.view(g,260).call);assert.equal(feet.view(g,260,false).call,null,'nothing is asked while the clock is stopped')
})
test('the later, better reading of a kick reaches the drawing',()=>{
 const feet=new Feet();feet.land({hand:'left',id:3,kick:1,height:null,decision:{}},10)
 feet.hear(heard({events:[{...seen,type:'settled',height:{band:'head',value:.9,confidence:.8}}]}),{mediaMs:5200,capture:null,at:30,playing:true})
 assert.equal(feet.last.height.band,'head')
})
test('kicks go to the bag, and to the shield on the belly of the man with the pads',()=>{
 const bag=trainingMap(1600,0,{kind:'bag',swing:0,time:0});assert.equal(kickPoint(bag,'left').pad,0);assert.equal(bag.hit(kickPoint(bag,'left').x,kickPoint(bag,'left').y).zone,'body')
 for(const kind of ['pads','pair','ladder'])for(const width of [506,1600]){
  const map=trainingMap(width,0,{kind,time:4321,seq:0}),{shield}=map,right=kickPoint(map,'right'),left=kickPoint(map,'left')
  assert.equal(right.pad,'shield');const {x,y}=map.resolve(right.anchor);assert.deepEqual([x,y],[right.x,right.y])
  for(const at of [left,right])assert(Math.abs(at.x-shield.x)<shield.rx&&Math.abs(at.y-shield.y)<shield.ry)
  assert(left.x<shield.x&&right.x>shield.x)
 }
})
test('the shield is at belly height, stays put, and is no target for a fist',()=>{
 for(let time=0;time<60000;time+=250){
  const map=trainingMap(1600,0,{kind:'pads',time,seq:0}),{shield}=map
  assert(shield.y>590&&shield.y<665,'at '+shield.y);assert(Math.abs(shield.x)<20);assert.equal(map.gloves.length,2)
  assert(map.gloves.every(g=>g.id!=='shield'))
 }
 assert.equal(trainingMap(1600,0,{kind:'bag',time:0}).shield,null)
})
test('a call shows the leg that did not kick last, and keeps showing it',()=>{
 for(const last of ['left','right']){
  const feet=new Feet(),g=new WorkoutRound({kind:'bag',seconds:60,rival:'rook',seed:9,level:'amateur',kicks:true}),{calls}=g.kicks,pose={valid:true,guard:[true,true],duck:false,lean:0,legs:{ready:true,room:true}}
  g.step(20,pose,[{...seen,...feet.strike(last,pads(0))}])
  while(!calls.now)g.step(50,pose)
  const {leg}=feet.view(g,10).call;assert.notEqual(leg,last)
  while(calls.now&&g.time<calls.now.until-50){assert.equal(feet.view(g,g.time).call.leg,leg);g.step(50,pose)}
 }
})
test('the switch starts on, remembers, and says so',()=>{
 const kept={},button={attributes:{},setAttribute(k,v){this.attributes[k]=v}},storage={get:(k,d)=>kept[k]??d,set:(k,v)=>{kept[k]=v}},heard=[]
 const s=new KickSwitch({storage,button,changed:on=>heard.push(on)})
 assert.equal(s.on,true);assert.equal(button.attributes['aria-checked'],'true');assert.deepEqual(kept,{})
 button.onclick();assert.equal(s.on,false);assert.deepEqual(kept,{kicks:'off'});assert.deepEqual(heard,[false]);assert.equal(button.attributes['aria-checked'],'false')
 assert.equal(new KickSwitch({storage,button,changed(){}}).on,false)
})
test('the rounds share one habit, and turning kicks on again starts it afresh',()=>{
 const button={setAttribute(){}},s=new KickSwitch({storage:{get:(k,d)=>d,set(){}},button,changed(){}})
 assert.equal(s.forRound,s.forRound);s.forRound.ignored=3
 button.onclick();assert.equal(s.forRound,false);button.onclick();assert.equal(s.forRound.ignored,0)
})
test('with the shield down a kick lands on the shield, and a saved round shows it again',()=>{
 for(const [width,kind] of [[1600,'pads'],[1200,'pair'],[500,'ladder']]){
  const map=trainingMap(width,40,{kind,time:40,seq:0,shield:.9}),spot=kickPoint(map,'left')
  assert.equal(spot.pad,'shield');assert.deepEqual(map.resolve(spot.anchor),{x:spot.x,y:spot.y})
  const saved=JSON.parse(JSON.stringify(snapshot(map))),again=restore(saved)
  assert.deepEqual(again.shield,map.shield);assert.deepEqual(again.resolve(spot.anchor),{x:spot.x,y:spot.y})
  for(const g of map.gloves)assert.ok(map.shield.y>g.y,'below both pads')
  const plain=trainingMap(width,40,{kind,time:40,seq:0});for(const [x,y] of [[-80,300],[90,600],[0,700]])assert.deepEqual(map.hit(x,y,12,'left'),plain.hit(x,y,12,'left'),'fists do not notice it')
 }
})
test('a kick nobody asked for starts a pair, and either pad may finish it',()=>{
 const g=new WorkoutRound({kind:'pair',seconds:60,rival:'rook',seed:9,level:'amateur',kicks:true}),pose={valid:true,guard:[true,true],duck:false,lean:0}
 g.step(20,pose,[{...seen,type:'strike',limb:'foot',hand:'left',contact:{zone:'body',pad:'shield'}}])
 assert.equal(g.equipment.lastPad,'shield')
 g.step(400,pose,[{type:'strike',hand:'left',style:'straight',strength:.9,commitment:.9,speed:.8,aim:{x:-.1,y:.1},contact:{zone:'head',pad:0,anchor:{id:0,u:0,v:0}}}])
 assert.equal(g.progression,1)
})
