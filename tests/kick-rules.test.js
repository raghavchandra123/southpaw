import test from 'node:test'
import assert from 'node:assert/strict'
import {WorkoutRound,resultFor} from '../career/round.js'
import {Bout} from '../rivals.js'
import {Stars,credit} from '../career/stars.js'
import {validSave,fresh,begin} from '../career/career.js'
import {weights} from '../kick-rules.js'
import {script} from './made-up-round.js'

const pose=(o={})=>({valid:true,guard:[true,true],duck:false,lean:0,coverage:{tight:false,low:[false,false]},...o})
const kick=(hand='left',o={})=>({type:'strike',limb:'foot',hand,...o})
const jab=(hand,o={})=>({type:'strike',hand,style:'straight',strength:.9,commitment:.9,speed:.8,aim:{x:hand==='left'?-.1:.1,y:.1},...o})
const round=(kind='fight',o={})=>new WorkoutRound({kind,seconds:60,rival:'rook',seed:99,level:'amateur',kicks:true,...o})
const calm=g=>{g.change('stalk',1e6,[false,false]);g.adaptAt=Infinity;g.events=[];return g}
const wait=(g,ms,p=pose())=>{for(let t=0;t<ms;t+=50)g.step(50,p);return g}
const land=(g,...e)=>{g.events=[];g.step(20,pose(),e);return g.events}

test('a kick is a hit from the foot, stronger and dearer than a cross, and never a numbered punch',()=>{
 const g=calm(round());wait(g,1000);g.stamina=70
 const before=g.stamina,events=land(g,kick('right',{id:4,measuredAt:900,liftedAt:650,strength:.6,contact:{zone:'body',x:0,y:600}}))
 assert.deepEqual(events.map(e=>e.type),['punch','hit'])
 for(const e of events){
  assert.equal(e.limb,'foot');assert.equal(e.hand,'right');assert.equal(e.kick,1);assert.equal(e.number,undefined);assert.equal(e.zone,'body')
  assert.equal(e.blocked||e.missed||e.weak||e.braced,false)
 }
 assert.ok(events[1].damage>5&&events[1].damage<=8.5,String(events[1].damage))
 assert.ok(g.stamina<before-10)
 assert.equal(events[0].decision.counted,true)
 assert.equal(g.card.you,2,'as much as a strong punch or a counter')
 assert.equal(g.card.worked,1)
})
test('the hands know nothing about a kick',()=>{
 const run=withKick=>{
  const g=calm(round('fight',{seed:3}));wait(g,1000)
  land(g,jab('left'));wait(g,400);land(g,jab('right'));wait(g,500)
  if(withKick)land(g,kick('left'));else g.step(20,pose())
  g.adaptAt=Infinity
  wait(g,500)
  const {thrown,landed,lastThrow,lastHand,alternating,sideRepeat,repeats,lastZone,sameTarget,repeatedPairs,exposed,rates,headHits,bodyHits,randState,readLoad,unseenRun,headRun}=g
  const state={thrown,landed,lastThrow,lastHand,alternating,sideRepeat,repeats,lastZone,sameTarget,repeatedPairs,exposed,rates,headHits,bodyHits,randState,readLoad,unseenRun,headRun,clean:g.clean.length}
  const {hp,score,...next}=land(g,jab('left'))[0].decision
  return {state,next:{...next,opponentHealth:0,score:0,streak:0,combo:0,stamina:0,opponentStamina:0,health:0,card:null,phaseStartMs:0,phaseEndMs:0,progress:0}}
 }
 assert.deepEqual(run(true),run(false))
})
test('a combination goes on through a kick',()=>{
 const g=calm(round());wait(g,1000)
 land(g,jab('left'));wait(g,300);land(g,jab('right'));wait(g,200)
 for(let t=0;t<900;t+=50)g.step(50,pose({footUp:t+50}))
 land(g,kick('right'));assert.equal(g.combo,3)
 wait(g,500);land(g,jab('left'));assert.equal(g.combo,4)
})
test('the third kick in a row from one leg finds him braced, and one punch in between freshens it',()=>{
 const g=calm(round());g.hp=g.maxhp=1000;wait(g,1000)
 const go=hand=>{wait(g,1700);return land(g,kick(hand))[1]}
 const [a,b,c]=[go('left'),go('left'),go('left')]
 assert.ok(a.damage>b.damage&&b.damage>c.damage);assert.equal(a.braced||b.braced,false);assert.equal(c.braced,true)
 assert.equal(credit({...c,type:'punch',decision:{counted:true}}),'punch','a stale kick is worth a punch in stars')
 const d=go('right');assert.equal(d.braced,false,'the other leg')
 wait(g,300);land(g,jab('left'));const e=go('left');assert.equal(e.braced,false);assert.equal(e.damage,a.damage)
})
test('he braces for every third kick of one leg, never for good, and never when the legs take turns',()=>{
 const go=(list,pause=1700)=>{const g=calm(round());g.hp=g.maxhp=1000;wait(g,1000);return list.map(h=>{wait(g,pause);const [p]=land(g,kick(h));return p.braced?0:p.decision.judged})}
 assert.deepEqual(go(['left','left','left','left','left','left']),[2,1,0,1,1,0])
 assert.deepEqual(go(['left','right','left','right','left','right']),[2,1,1,1,1,1])
 assert.deepEqual(go(['left','left','left','left'],5200),[2,2,2,2],'a rest makes it fresh')
})
test('a high guard does not stop a kick, and brings his hands down',()=>{
 const g=calm(round());wait(g,1000);g.opponentGuard=[true,true]
 const [p,h]=land(g,kick('left'))
 assert.equal(h.under,true);assert.equal(h.blocked,false);assert.deepEqual(p.decision.opponentGuard,[true,true])
 assert.deepEqual(g.opponentGuard,[false,false])
 wait(g,400);assert.deepEqual(g.opponentGuard,[false,false])
 assert.equal(land(g,jab('right'))[0].blocked,false)
})
test('a fresh kick stops a punch on its way, but not one after another',()=>{
 const g=calm(round());wait(g,4000)
 const start=()=>{g.attackHand='left';g.attackKind='straight';g.change('windup',1000,[false,true]);g.step(400,pose({guard:[true,true]}));g.events=[]}
 start();assert.ok(land(g,kick('right')).some(e=>e.type==='interrupt'&&e.limb==='foot'));assert.equal(g.phase,'stagger')
 start();assert.ok(!land(g,kick('left')).some(e=>e.type==='interrupt'))
})
test('in the counter drill a kick never takes away a punch he could have answered',()=>{
 const g=calm(round('counter'));wait(g,4000)
 g.attackHand='left';g.attackKind='straight';g.change('windup',1000,[false,true]);g.step(400,pose());g.events=[]
 assert.ok(!land(g,kick('right')).some(e=>e.type==='interrupt'));assert.equal(g.phase,'windup')
})
const dodging=(move,after,lift,threw)=>{
 const g=calm(round());wait(g,2000)
 g.attackHand='left';g.attackKind='straight';g.change('windup',600,[false,true])
 g.step(200,pose({guard:[false,false]}));if(threw)Object.assign(g,{lastThrow:g.time,lastHand:threw});g.step(50,pose({guard:[false,false],...move}))
 g.step(after,pose({guard:[false,false],...lift}));g.events=[];g.step(360-after,pose({guard:[false,false]}))
 return g.events.find(e=>['hurt','dodge'].includes(e.type)).type
}
test('the lean and the dip of a kick are not a slip or a duck, but a foot that only steps takes nothing away',()=>{
 for(const move of [{lean:.9},{duck:true}]){
  assert.equal(dodging(move,50,{footUp:300,kicking:300}),'hurt')
  assert.equal(dodging(move,50,{footUp:300}),'dodge')
 }
})
test('the lean of a kick right after a punch is not a slip either, the turn of the punch before it is',()=>{
 for(const [hand,lean] of [['left',.9],['right',-.9]]){
  assert.equal(dodging({lean},50,{},hand),'dodge')
  assert.equal(dodging({lean},50,{footUp:300,kicking:300},hand),'hurt')
  assert.equal(dodging({lean},300,{footUp:150,kicking:150},hand),'dodge')
 }
})
test('a slip just before the foot leaves the floor is still a slip',()=>{
 for(const move of [{lean:.9},{duck:true}])assert.equal(dodging(move,300,{footUp:150,kicking:150}),'dodge')
})
test('a kick answers a block or a dodge, in the drills as well',()=>{
 for(const kind of ['guard','counter']){
  const g=calm(round(kind));wait(g,1000)
  g.counterUntil=g.time+1160;g.fromDodge=true
  const [p,h]=land(g,kick('left'))
  assert.equal(p.reply,'dodge');assert.equal(h.reply,'dodge');assert.equal(h.counter,true);assert.equal(g.replies,1);assert.equal(g.counterUntil,0)
 }
 const window=(elapsedMs,remainingMs)=>{const g=calm(round('counter'));wait(g,3000);g.counterUntil=g.time-200
  return land(g,kick('left',{contact:{zone:'body',counterBasis:'capture',counterWindow:{until:g.counterUntil,elapsedMs,remainingMs}}}))[0].decision.inWindow}
 assert.equal(window(500,100),true,'the foot left in time')
 assert.equal(window(-50,100),false);assert.equal(window(900,-20),false)
})
test('kicks do nothing during a count, or when they are switched off',()=>{
 const g=calm(round());wait(g,1000);g.goDown(true);g.events=[];g.step(20,pose(),[kick('left')])
 assert.equal(g.events.filter(e=>e.limb).length,0)
 const off=calm(round('fight',{kicks:false}));assert.equal(off.kicks,null);assert.deepEqual(land(off,kick('left')),[]);assert.equal(off.hp,off.maxhp)
})
test('kicks can put him down',()=>{
 const g=calm(round());wait(g,1000);g.hp=3
 assert.ok(land(g,kick('left')).some(e=>e.type==='knockdown'&&e.for))
 const b=new Bout({rival:'rook',seconds:60,level:'amateur',seed:4,kicks:true});calm(b);b.hp=3;b.step(20,pose(),[kick('left')]);assert.equal(b.reason,'knockout')
})
test('a kick is work in every drill',()=>{
 const contact={zone:'body',pad:0,x:0,y:600,anchor:{id:0,u:0,v:0}},hit=(hand,zone='head',pad=0)=>jab(hand,{contact:{...contact,zone,pad}})
 const total=(kind,list)=>{const g=round(kind);g.events=[];for(const e of list){g.step(700,pose(),[e]);g.drain()}return g}
 assert.equal(total('bag',[kick('left',{contact}),kick('left',{contact})]).progression,2)
 assert.equal(total('bag',[kick('left')]).progression,1,'before the first picture is drawn')
 const pads=total('pads',[hit('left'),kick('left',{contact}),kick('right',{contact})])
 assert.equal(pads.progression,3);assert.equal(pads.pad.high,1);assert.equal(pads.pad.low,2);assert.ok(pads.pad.rate<=100)
 assert.equal(total('pair',[hit('left'),kick('left',{contact})]).progression,1)
 assert.equal(total('pair',[kick('left',{contact}),hit('left')]).progression,1)
 assert.equal(total('pair',[kick('left',{contact}),kick('right',{contact})]).progression,1)
 assert.equal(total('ladder',[hit('left'),kick('left',{contact}),hit('left'),kick('right',{contact}),kick('right',{contact})]).progression,3)
 for(const focus of ['balance','levels','double','move','middle','outside','draw']){
  const g=calm(round('spar',{focus}));wait(g,1000)
  for(const h of ['left','right','left','right']){g.counterUntil=g.time+800;g.fromDodge=false;land(g,kick(h));wait(g,900)}
  assert.ok(g.spar.value>=2,focus+' '+g.spar.value)
 }
})
test('the report counts kicks apart from punches and only when they are on',()=>{
 const g=round('pads');for(const h of ['left','left','right']){g.step(900,pose(),[kick(h)]);g.drain()}
 g.finish('bell')
 const r=resultFor(g.summary(),60000,'pixel',[])
 assert.deepEqual([r.kicks,r.kickLeft,r.kickRight,r.thrown,r.landed,r.clean,r.left],[3,2,1,0,0,0,0]);assert.equal(r.memory,null)
 const off=round('pads',{kicks:false});off.finish('bell')
 assert.equal('kicks' in off.summary(),false);assert.equal('kicks' in resultFor(off.summary(),60000,'pixel',[]),false)
})
test('a career with kicking rounds in it is still a valid save',()=>{
 const s=fresh(7,'k');s.phase='scene'
 const g=round('bag',{seconds:120});for(let i=0;i<90;i++){g.step(1200,pose(),[kick(i%2?'left':'right')]);g.drain()}
 g.finish('bell');s.reports.push(resultFor(g.summary(),120000,'pixel',[]));s.round=1
 assert.equal(validSave(s),true)
})
test('kicks earn the stars their work is worth',()=>{
 const s=new Stars({kind:'bag',seconds:60})
 s.add(credit({type:'punch',limb:'foot',decision:{counted:true}}),0);assert.equal(s.work,4)
 s.add('kick',0,1);assert.equal(s.work,5)
})
test('turning kicks on changes nothing until somebody kicks',()=>{
 for(const kind of ['bag','pads','pair','ladder','guard','counter','spar','fight']){
  const on=script(kind,{make:()=>round(kind,{level:'club',focus:null})}),off=script(kind,{make:()=>round(kind,{level:'club',focus:null,kicks:false})})
  assert.deepEqual(on.events,off.events);assert.deepEqual(on.stars,off.stars)
  const {kicks,...rest}=on.summary;assert.deepEqual(rest,off.summary);assert.equal(kicks.thrown,0)
 }
})
test('kicks that hurry after each other share what the legs can give, and a pause gives it back',()=>{
 for(const kind of ['bag','fight']){
  const g=calm(round(kind));g.hp=g.maxhp=1000;wait(g,1000)
  const go=(i,ms)=>{wait(g,ms);g.stamina=100;return land(g,kick(i%2?'right':'left'))[0]}
  const quick=Array.from({length:14},(_,i)=>go(i,400)),work=list=>list.reduce((n,e)=>n+e.worth,0)
  assert.deepEqual(quick.slice(0,2).map(e=>e.worth),[4,4],'one after the other is a combination')
  const late=quick.slice(4)
  assert.ok(late.every(e=>e.damage<quick[1].damage*.6&&e.worth<=2),JSON.stringify(late.map(e=>[e.damage,e.worth])))
  assert.ok(work(quick)<4*(2+14*.42/1.2+1),String(work(quick)))
  assert.deepEqual([go(0,3000),go(1,700)].map(e=>e.worth),[4,4])
  if(kind==='fight')assert.ok(g.card.you<=2*(work(quick)+8)/4+1,'marks '+g.card.you)
 }
})
test('a kick he was asked for always counts in full',()=>{
 const g=calm(round('bag'));wait(g,1000)
 for(let i=0;i<8;i++){wait(g,400);land(g,kick(i%2?'right':'left'))}
 g.kicks.calls.start(g,'bag');wait(g,300)
 const e=land(g,kick('left')).find(e=>e.type==='punch');assert.equal(e.worth,4);assert.equal(e.call,1);assert.ok(e.damage>4)
})
test('no kick can hit harder than the hardest punch',()=>{
 const g=calm(round());wait(g,1000);g.counterUntil=g.time+500
 assert.ok(land(g,kick('left'))[1].damage<=weights.most)
})
