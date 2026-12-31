import test from 'node:test'
import assert from 'node:assert/strict'
import {WorkoutRound} from '../career/round.js'
import {Bout} from '../rivals.js'
import {Stars} from '../career/stars.js'
import {trainingMap} from '../equipment.js?v=49'
import {KickCalls,golden} from '../kick-calls.js'

const pose=(o={})=>({valid:true,guard:[true,true],duck:false,lean:0,coverage:{tight:false,low:[false,false]},legs:{ready:true,room:true},...o})
const kick=(hand,o={})=>({type:'strike',limb:'foot',hand,contact:{zone:'body',pad:0},...o})
const jab=(hand,o={})=>({type:'strike',hand,style:'straight',strength:.9,commitment:.9,speed:.8,aim:{x:hand==='left'?-.1:.1,y:.1},contact:{zone:'head',pad:0,anchor:{id:0,u:0,v:0}},...o})
const play=(kind,{seconds=120,poses=()=>pose(),events=()=>[],make,...o}={})=>{
 const g=make?.()??new WorkoutRound({kind,seconds,rival:'rook',seed:99,level:'amateur',kicks:true,...o}),all=[],views=[]
 while(!g.done){const p=poses(g);g.step(50,p,events(g));all.push(...g.drain());views.push({t:g.time,...g.kicks?.calls.view(g),asking:g.kicks?.calls.asking,phase:g.phase,guard:[...g.opponentGuard],shield:g.equipment?.shield??0})}
 return {g,all,views,calls:all.filter(e=>e.type==='kickCall'),ends:all.filter(e=>e.type==='kickCallEnd'),kicks:all.filter(e=>e.type==='punch'&&e.limb==='foot')}
}
const answering=(delay=900,{every=1,leg}={})=>g=>{const v=g.kicks.calls.now;return v&&!v.sent&&v.id%every===0&&g.time-v.at>=delay?(v.sent=true,[kick(leg??v.leg)]):[]}
const gaps=calls=>calls.slice(1).map((c,i)=>c.at-calls[i].at)
const rounds=['bag','pads','pair','ladder','guard','counter','spar','fight']

for(const kind of rounds)test(kind+' asks for a kick about every six to ten seconds while they are answered, one leg and then the other',()=>{
 for(const level of ['amateur','pro']){
  const {calls,ends,kicks}=play(kind,{level,events:answering()}),between=gaps(calls),mean=between.reduce((a,b)=>a+b,0)/between.length
  assert.ok(mean>=6000&&mean<=10000,`${level} ${mean}`)
  assert.ok(Math.min(...between)>=4500,String(Math.min(...between)))
  assert.ok(calls[0].at>=5000&&calls[0].at<=14000,String(calls[0].at))
  assert.deepEqual(ends.map(e=>e.answered),calls.map(()=>true))
  assert.deepEqual(kicks.map(e=>e.call),calls.map(e=>e.id))
  assert.ok(calls.every((c,i)=>!i||c.leg!==calls[i-1].leg))
  assert.ok(Math.abs(kicks.filter(e=>e.hand==='left').length-kicks.length/2)<=.5)
 }
})
test('there is never a second call while one is open',()=>{
 for(const kind of rounds)for(const events of [undefined,answering(1500,{every:2})]){
  let open=0;for(const e of play(kind,{events}).all){if(e.type==='kickCall')assert.equal(open++,0);if(e.type==='kickCallEnd')open--}
 }
})
test('either leg answers a call, whichever leg the picture shows',()=>{
 const {ends,kicks}=play('bag',{events:answering(900,{leg:'right'})})
 assert.ok(ends.every(e=>e.answered));assert.ok(kicks.length>10&&kicks.every(e=>e.call))
})
test('one call without an answer changes nothing, several slow the calls down, and one kick brings them back',()=>{
 const slow=gaps(play('bag').calls.filter(c=>c.at<100000))
 assert.ok(slow[0]<=9500&&slow[1]>=9500,slow.join());assert.deepEqual(slow.slice(1),slow.slice(1).toSorted((a,b)=>a-b))
 assert.ok(slow.at(-1)>=18000,slow.join())
 assert.ok(play('bag').calls.length<=7)
 const third=gaps(play('bag',{events:answering(900,{every:2})}).calls);assert.ok(Math.max(...third)<=9500,third.join())
 const kicked=play('bag',{events:g=>g.time===60000?[kick('left')]:[]}).calls.filter(c=>c.at>60000)
 assert.ok(kicked[0].at<=70000,String(kicked[0].at))
})
test('somebody who ignored a whole round is asked rarely in the next one, until he kicks',()=>{
 const habit={ignored:0,leg:'right'},first=play('bag',{kicks:habit}).calls,second=play('bag',{kicks:habit}).calls
 assert.ok(second.length>=1&&second.length<=3&&second.length<first.length,first.length+' then '+second.length)
 const third=play('bag',{kicks:habit,events:answering()});assert.ok(third.calls.length>=9,String(third.calls.length));assert.equal(habit.ignored,0)
 const legs=play('bag',{kicks:habit,events:answering()}).calls;assert.notEqual(legs[0].leg,third.calls.at(-1).leg,'the legs go on taking turns')
})
test('a call nobody answers costs nothing in a drill',()=>{
 for(const kind of ['bag','pads','pair','ladder']){
  const none=play(kind),quiet=play(kind,{poses:()=>pose({legs:{ready:true,room:false}})})
  assert.ok(none.ends.length&&none.ends.every(e=>e.answered===false))
  const {kicks,...a}=none.g.summary(),{kicks:_,...b}=quiet.g.summary();assert.deepEqual(a,b)
 }
})
test('nothing is asked while the camera cannot see both feet or there is no room',()=>{
 for(const legs of [undefined,{ready:false,room:false},{ready:true,room:false}])assert.equal(play('bag',{poses:()=>pose({legs})}).calls.length,0)
})
test('a call ends when the feet go out of the picture, and that is not a call he ignored',()=>{
 const gone=play('bag',{poses:g=>pose({legs:{room:!(g.time>7000&&g.time<9000)}})})
 assert.ok(gone.calls[0].at<7000&&gone.ends[0].at<=7600,String(gone.ends[0].at));assert.equal(gone.ends[0].answered,false)
 assert.equal(gone.calls[1].leg,gone.calls[0].leg,'the same leg again');assert.ok(gone.calls[1].at<=16000)
 const habit={ignored:0,leg:'right'},g=new WorkoutRound({kind:'bag',seconds:60,rival:'rook',seed:1,level:'amateur',kicks:habit})
 while(!g.kicks.calls.now)g.step(50,pose());while(g.kicks.calls.now)g.step(50,pose({legs:{room:false}}));assert.equal(habit.ignored,0)
})
test('a foot already in the air keeps the call open until it lands',()=>{
 let since=null
 const {ends,kicks}=play('bag',{seconds:20,poses:g=>{const v=g.kicks.calls.now;if(v&&g.time>=v.until-100)since??=g.time;return pose(since!=null&&g.time<since+900?{footUp:g.time-since,legs:{room:false}}:{})},events:g=>since!=null&&g.time===since+850?[kick('left')]:[]})
 assert.equal(ends[0].answered,true);assert.equal(kicks[0].call,1)
})
test('a pause takes the question back: nobody is blamed, and he is asked again with the same leg',()=>{
 for(const kind of ['bag','pads','fight']){
  const habit={ignored:0,leg:'right'},g=new WorkoutRound({kind,seconds:90,rival:'rook',seed:1,level:'amateur',kicks:habit})
  while(!g.kicks.calls.now)g.step(50,pose());g.step(400,pose())
  const {leg,at}=g.kicks.calls.now;g.drain();g.resume()
  assert.equal(g.kicks.calls.now,null);assert.equal(g.kicks.calls.asking,false);assert.equal(g.kicks.calls.view(g),null)
  assert.deepEqual(g.drain().filter(e=>e.type.startsWith('kickCall')).map(e=>[e.type,e.answered]),[['kickCallEnd',false]])
  assert.equal(habit.ignored,0)
  while(!g.kicks.calls.now&&g.time<at+13000)g.step(50,pose())
  assert.equal(g.kicks.calls.now?.leg,leg,kind)
  g.resume();g.drain();g.resume();assert.equal(g.drain().filter(e=>e.type==='kickCallEnd').length,0)
 }
})
test('the detector is only told to expect a kick for a small part of a round',()=>{
 for(const kind of rounds)for(const events of [undefined,answering(1300)]){const {views}=play(kind,{events}),asked=views.filter(v=>v.asking).length/views.length;assert.ok(asked>0&&asked<.2,kind+' '+asked)}
})
test('he has two and a half to three seconds to answer, and the picture counts them down',()=>{
 for(const [kind,least] of [['bag',2900],['pads',2900],['fight',2300],['guard',2300]]){
  const {views}=play(kind),mine=views.filter(v=>v.id===1);assert.ok(mine.at(-1).t-mine[0].t>=least-60,kind)
  assert.ok(mine[0].left>.95&&mine.at(-1).left<.05);assert.ok(mine.every((v,i)=>!i||v.left<mine[i-1].left))
 }
})
test('the last sixth of the round asks more often, the same sixth that pays double',()=>{
 const {calls}=play('bag',{seconds:180,events:answering()}),late=gaps(calls.filter(c=>c.at>150000)),early=gaps(calls.filter(c=>c.at<150000)),mean=a=>a.reduce((x,y)=>x+y,0)/a.length
 assert.ok(late.length>=2&&mean(late)<=6500&&mean(late)<mean(early)-1000,early+' / '+late)
 for(const seconds of [60,90,120,180]){const s=new Stars({kind:'bag',seconds});for(let t=0;t<=seconds*1000;t+=250)assert.equal(golden({time:t,end:seconds*1000}),s.golden(t))}
})
test('in a drill it waits for the end of a combination, but not for ever',()=>{
 let n=0
 const reply=answering(),combos=play('pads',{events:g=>{const beat=g.time%3000;return [...beat===0||beat===400||beat===800?[jab(n++%2?'left':'right')]:[],...reply(g)]}})
 assert.ok(combos.calls.length>=8)
 for(const c of combos.calls)assert.ok(c.at%3000>=1400||c.at%3000===0,String(c.at%3000))
 const busy=play('bag',{events:g=>g.time%300===0?[jab(n++%2?'left':'right')]:[]});assert.ok(busy.calls.length>=4,String(busy.calls.length))
 const pair=play('pair',{events:g=>g.time%6000===0?[jab('left')]:g.time%6000===1500?[jab('right')]:[]})
 for(const c of pair.calls)assert.ok(c.at%6000>1500||c.at%6000===0,'not between the left and the right, '+c.at%6000)
})
test('the pad holder drops a shield for the kick, it takes the kick, and it goes away again',()=>{
 const {views,calls}=play('pads',{events:answering(900)}),[c]=calls
 assert.equal(c.as,'shield')
 const at=t=>views.findLast(v=>v.t<=t).shield
 assert.equal(at(c.at-60),0);assert.equal(at(c.at+300),1);assert.equal(at(c.at+1200),1,'still there while the kick lands');assert.equal(at(c.at+2000),0)
 const map=trainingMap(1600,5,{kind:'pads',time:5,shield:1});assert.ok(map.shield.y>650&&map.shield.y<780&&map.equipment.shield===1)
 assert.equal('shield' in trainingMap(1600,5,{kind:'pads',time:5}).equipment,false)
 assert.equal('shield' in new WorkoutRound({kind:'pads',seconds:60,rival:'rook',seed:1,level:'amateur'}).equipment,false)
 assert.equal(play('bag').views.some(v=>v.shield),false);assert.equal(play('bag').calls[0].as,'bag')
})
test('a kick that answers a call counts in the drill like any other',()=>{
 for(const kind of ['bag','pads','pair','ladder']){
  const {g,all,kicks}=play(kind,{seconds:60,events:answering()}),marks=all.filter(e=>e.type==='training'&&e.limb==='foot')
  assert.ok(kicks.length>=6);assert.equal(marks.length,kicks.length,kind)
  assert.equal(g.progression,kicks.length,kind);assert.equal(g.passed,false,'and kicks alone never pass')
 }
})
test('in a fight it is asked between his punches and never while one is on its way',()=>{
 for(const make of [undefined,()=>new Bout({rival:'atlas',seconds:120,level:'club',seed:5,kicks:true})]){
  const {calls,views,all}=play('fight',{make,events:answering()})
  assert.ok(calls.length>=8);assert.ok(calls.every(c=>c.phase==='stalk'&&c.as==='opening'))
  assert.equal(views.filter(v=>v.id&&['windup','feint'].includes(v.phase)).length,0)
  const incoming=all.filter(e=>e.type==='windup').map(e=>[e.at,e.at+e.duration]);for(const c of calls)assert.ok(!incoming.some(([a,b])=>c.at>a&&c.at<b))
 }
})
test('he opens his body for the kick, with both hands high, but only for somebody who kicks',()=>{
 for(const rival of ['rook','flint','vex','atlas','vale']){
  const yes=play('fight',{rival,events:answering(1200)}),guardAt=(p,c)=>p.views.find(v=>v.t>=c.at+600).guard
  for(const c of yes.calls)assert.ok(guardAt(yes,c).every(Boolean)||yes.g.winded||guardAt(yes,c).every(x=>!x),rival)
  assert.ok(yes.kicks.filter(e=>e.under).length>=.7*yes.kicks.length,rival+' '+yes.kicks.filter(e=>e.under).length)
 }
 for(const [ignored,guard] of [[0,[true,true]],[1,[false,true]]]){
  const g=new WorkoutRound({kind:'fight',seconds:60,rival:'rook',seed:1,level:'amateur',kicks:{ignored,leg:'right'}});g.opponentGuard=[false,true]
  g.kicks.calls.start(g,'opening');assert.deepEqual(g.opponentGuard,guard)
 }
})
test('the opponent holds back while a kick is asked, and comes on again soon after it lands',()=>{
 for(const kind of ['fight','guard','counter'])for(const rival of ['rook','flint','vex','atlas','vale']){
  const quiet=play(kind,{rival}),kicked=play(kind,{rival,events:answering(1200)})
  for(const {all,calls} of [quiet,kicked])for(const c of calls){
   const end=all.find(e=>e.type==='kickCallEnd'&&e.id===c.id)
   assert.ok(!all.some(e=>e.type==='windup'&&e.at>=c.at&&e.at<Math.min(c.until,end.at)),rival)
  }
  for(const e of kicked.ends)assert.ok(!kicked.all.some(x=>x.type==='windup'&&x.at>=e.at&&x.at<e.at+550),kind+' '+rival+' leaves no time to put the foot down after '+e.at)
  for(const e of kicked.ends)if(e.at<112000)assert.ok(kicked.all.some(x=>x.type==='windup'&&x.at>e.at&&x.at<e.at+3500),kind+' '+rival+' waits too long after '+e.at)
 }
})
test('the time he holds back is made up, so there are as many punches to stop as without kicks',()=>{
 for(const kind of ['fight','guard','counter']){
  const count=(o={})=>['rook','flint','vex','atlas','vale'].reduce((n,rival)=>n+play(kind,{rival,level:'club',...o}).all.filter(e=>e.type==='windup').length,0)
  const plain=count({kicks:false});for(const events of [undefined,answering(1200)])assert.ok(count({events})>=(kind==='fight'?.85:.92)*plain,kind+' '+count({events})+' of '+plain)
 }
})
test('defence rounds ask for the kick right after a stopped punch, and it pays as the reply',()=>{
 for(const [kind,o] of [['guard'],['counter'],['spar',{focus:'move'}],['spar',{focus:'draw'}]]){
  const {calls,all,kicks,g}=play(kind,{...o,events:answering(1300)}),back=calls.filter(c=>c.as==='reply')
  assert.ok(back.length>=.7*calls.length,kind+' '+back.length+' of '+calls.length)
  for(const c of back){
   const stop=all.findLast(e=>['block','dodge','hurt'].includes(e.type)&&e.at<=c.at);assert.notEqual(stop.type,'hurt');assert.ok(c.at-stop.at<1160,String(c.at-stop.at));assert.equal(c.phase,'recover')
   const k=kicks.find(e=>e.call===c.id);assert.equal(k.reply,'block');assert.equal(k.counter,true)
  }
  assert.ok(g.replies>=back.length)
 }
})
test('a punch may take the reply first, and then the kick is still a kick',()=>{
 let hit=false
 const {all,kicks}=play('counter',{seconds:30,events:g=>{const v=g.kicks.calls.now;if(v?.as==='reply'&&!hit&&g.time-v.at>=200){hit=true;return [jab('left')]};return hit&&v&&!v.sent&&g.time-v.at>=1500?(v.sent=true,[kick('right')]):[]}})
 const c=kicks[0];assert.equal(c.reply,undefined);assert.equal(c.counter,false);assert.ok(c.damage>0)
 assert.equal(all.filter(e=>e.type==='punch'&&e.reply&&e.at<=c.at).length,1)
})
test('in a defence round every kick that was asked for counts, also between his punches',()=>{
 for(const kind of ['guard','counter']){
  const {g,calls,kicks,all}=play(kind,{level:'pro',poses:()=>pose({guard:[false,false]}),events:answering()})
  assert.equal(all.filter(e=>e.type==='block').length,0);assert.ok(calls.length>=6&&calls.every(c=>c.as==='opening'))
  assert.equal(g.replies,kicks.length);assert.ok(kicks.every(k=>k.reply===undefined&&!k.counter));assert.equal(g.passed,false,'kicks alone never pass')
 }
})
test('while a kick is asked after a stopped punch a late punch is still the reply, without the bonus',()=>{
 for(const kicks of [true,false]){
  const {all,g}=play('counter',{seconds:30,kicks,events:g=>{const v=g.kicks?.calls.now;return v?.as==='reply'&&!v.sent&&g.time-v.at>=1700?(v.sent=true,[jab('left')]):[]}})
  if(!kicks){assert.equal(g.replies,0);continue}
  const [p]=all.filter(e=>e.type==='punch');assert.equal(p.reply,'block');assert.equal(p.counter,false);assert.equal(p.decision.inWindow,false)
  assert.equal(g.replies,all.filter(e=>e.type==='punch').length)
 }
})
test('nobody is asked in the last seconds, with an empty tank, during a count, or when kicks are off',()=>{
 for(const kind of rounds){const {calls}=play(kind,{seconds:60,events:answering()});assert.ok(calls.every(c=>c.at<=56600),kind+' '+calls.at(-1).at)}
 const off=play('bag',{kicks:false});assert.equal(off.calls.length+off.ends.length,0)
 const tired=new WorkoutRound({kind:'fight',seconds:60,rival:'rook',seed:3,level:'amateur',kicks:true});while(!tired.done&&tired.time<40000){tired.stamina=10;tired.step(50,pose())}
 assert.equal(tired.events.filter(e=>e.type==='kickCall').length,0)
 const down=play('fight',{events:g=>g.time===20000?(g.hp=1,[kick('left')]):[]}),fall=down.all.find(e=>e.type==='knockdown').at
 assert.ok(down.calls.every(c=>c.at<fall||c.at>fall+4000))
})
test('calls started by hand need no opponent',()=>{
 const calls=new KickCalls(),g=new WorkoutRound({kind:'bag',seconds:60,rival:'rook',seed:1,level:'amateur'})
 calls.start(g,'opening',{length:5000});assert.equal(calls.asking,true);assert.equal(calls.view(g).left,1)
})
