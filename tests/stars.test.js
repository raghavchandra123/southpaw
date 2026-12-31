import test from 'node:test'
import assert from 'node:assert/strict'
import {Stars,credit,starKey,ruleset,starsOf,recentWork,totalStars,savedWork,keepWork} from '../career/stars.js'
import {fresh,validSave,begin,settle,closeNight,Careers} from '../career/career.js'
import {roundSpec} from '../career/calendar.js'
import {WorkoutRound,resultFor} from '../career/round.js'

const round=(kind,opts={})=>new Stars({kind,seconds:120,...opts})
const punch=(counted=true)=>({type:'punch',decision:{counted}})
const near=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<=tol,a+' is not '+b)

test('a first round of each kind asks for a sensible amount of work, whatever its length',()=>{
 const table={bag:[270,22,68,127,189,257,297],pads:[190,16,48,90,133,181,209],pair:[190,16,48,90,133,181,209],ladder:[190,16,48,90,133,181,209],
  guard:[260,21,65,123,182,247,286],counter:[260,21,65,123,182,247,286],spar:[260,21,65,123,182,247,286],fight:[260,21,65,123,182,247,286],free:[260,21,65,123,182,247,286]}
 for(const [kind,[usual,...marks]] of Object.entries(table)){
  const s=round(kind)
  assert.equal(s.usual,usual)
  marks.forEach((n,i)=>near(s.mark(i+1),n,1))
  for(const seconds of [60,90,150,180])near(new Stars({kind,seconds}).mark(5),.95*usual*seconds/120)
 }
 near(round('bag').mark(10),270*1.5)
})
test('his usual is the middle of his last three rounds and never collapses',()=>{
 const usual=(...past)=>round('bag',{past}).usual
 assert.equal(usual(),270)
 assert.equal(usual(300),300)
 assert.equal(usual(300,340),320)
 assert.equal(usual(200,300,280),280)
 assert.equal(usual(900,900,300,340,310),310)
 assert.equal(usual(10,12,9),135)
})
test('effort earns light: any real punch, a dodge, a block and a knockdown, never a fidget or a knock taken',()=>{
 assert.equal(credit(punch()),'punch')
 assert.equal(credit({...punch(),missed:true,weak:true,tired:true}),'punch')
 assert.equal(credit({...punch(),limb:'foot'}),'kick')
 assert(!credit(punch(false)))
 assert.equal(credit({type:'dodge'}),'dodge')
 assert.equal(credit({type:'block'}),'block')
 assert.equal(credit({type:'knockdown',for:true}),'knockdown')
 for(const e of [{type:'knockdown',for:false},{type:'hurt'},{type:'blocked'},{type:'hit'},{type:'miss'},{type:'training'},{type:'end'}])assert(!credit(e),e.type)
 const s=round('bag')
 for(const what of ['punch','kick','dodge','block','knockdown'])s.add(what,1000)
 assert.equal(s.work,2+4+4+1+10)
})
test('the last sixth of any round counts double, from its first moment and only once',()=>{
 for(const [seconds,finish] of [[60,10],[90,15],[120,20],[150,25],[180,30]]){
  const s=new Stars({kind:'bag',seconds}),start=(seconds-finish)*1000
  s.add('punch',start-1);assert.equal(s.work,2)
  s.add('punch',start);assert.equal(s.work,6)
  s.add('punch',seconds*1000);assert.equal(s.work,10)
  assert.equal(s.golden(start-1),false);assert.equal(s.golden(start),true)
 }
})
test('a star is never taken back, and the lamp starts again behind each one',()=>{
 let seed=9
 const rand=()=>(seed=seed*16807%2147483647)/2147483647
 for(let k=0;k<40;k++){
  const s=round('spar',{past:[120+rand()*300]})
  let work=0,count=0,t=0
  while(t<120000){
   const n=s.add(['punch','block','dodge','knockdown'][Math.floor(rand()**3*4)],t)
   assert(s.work>work);assert.equal(s.count,count+n)
   const v=s.view(t)
   assert(v.fill>=0&&v.fill<=1);assert.equal(v.lit+v.white,s.count)
   assert(s.count===10||s.work<s.mark(s.count+1))
   work=s.work;count=s.count;t+=rand()*1500
  }
 }
})
test('the pacer runs at an even pace, reaches the fifth star on the bell and shows only inside the star being filled',()=>{
 const s=round('bag')
 assert.equal(s.view(30000).line,null)
 while(s.count<1)s.add('punch',5000)
 const crossing=n=>{const at=s.mark(n)/s.mark(5)*140;return (at<=100?at:100+(at-100)/2)*1000}
 assert.equal(s.view(crossing(1)-50).line,null)
 near(s.view(crossing(1)).line,0,.01)
 near(s.view(crossing(2)-1).line,1,.01)
 assert.equal(s.view(crossing(2)+50).line,null)
 while(s.count<4)s.add('punch',60000)
 near(s.view(120000).line,1)
 while(s.count<5)s.add('punch',60000)
 assert.equal(s.view(118000).line,null)
})
test('a knockout lights the five stars and no more, and takes nothing from a better round',()=>{
 const s=round('fight')
 s.add('punch',1000);s.finishKnockout()
 assert.deepEqual(s.result('k'),{key:'k',work:2,lit:5,white:0,part:0})
 while(s.count<7)s.add('dodge',2000)
 s.finishKnockout();assert.equal(s.count,7)
})
test('a full lamp stays full',()=>{
 const s=round('bag');for(let i=0;i<400;i++)s.add('punch',1000)
 assert.equal(s.count,10)
 const {fill,line,lit,white}=s.view(2000)
 assert.deepEqual([fill,line,lit,white],[1,null,5,5])
 assert.equal(s.result('k').part,0)
})
test('good and bad days against his own usual',()=>{
 const day=share=>{
  const s=round('bag',{past:[300,300,300]}),total=300*share,at=[]
  // Even effort through the round. Gold time makes each punch worth two.
  const n=Math.round(total/2/(1+1/6)),gap=120000/n
  for(let i=0;i<n;i++)for(let k=s.add('punch',Math.min(120000,(i+1)*gap));k;k--)at.push((i+1)*gap/1000)
  return {s,at}
 }
 for(const [share,lit,white] of [[1.2,5,2],[1.01,5,0],[.9,4,0],[.8,4,0],[.65,3,0],[.5,3,0],[.2,1,0]]){
  const {s}=day(share);assert.deepEqual([s.view(120000).lit,s.view(120000).white],[lit,white],String(share))
 }
 assert(day(.2).at[0]<62)
 assert(day(1.01).at.at(-1)>113)
})
test('a round that matches his usual keeps its fifth star when the camera misses any one action',()=>{
 for(const [kind,whats] of Object.entries({bag:['punch'],pads:['punch'],pair:['punch','punch','kick'],spar:['punch','block','punch','dodge'],guard:['punch','block','dodge'],fight:['punch','kick','dodge','block']})){
  const acts=Array.from({length:110},(_,i)=>[whats[i%whats.length],(i+1)*1090]),play=(list,past)=>{const s=round(kind,{past});for(const a of list)s.add(...a);return s}
  const {work}=play(acts),past=[work,work,work]
  assert.equal(play(acts,past).count,5,kind)
  acts.forEach((_,i)=>assert.equal(play(acts.filter((_,k)=>k!==i),past).count,5,kind+' without '+acts[i]))
  assert.equal(play(acts.filter((_,i)=>i%12),past).count,4,kind+' with one in twelve gone')
 }
})
test('the fifth star comes in about two rounds of three as he improves, fades or stays the same for weeks',()=>{
 let seed=4242
 const u=()=>(seed=seed*16807%2147483647)/2147483647
 const n=()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u())
 const season=trend=>{
  const lit=[0,0,0,0,0];let rounds=0
  for(let player=0;player<60;player++){
   const past=[];let level=200+200*u()
   for(let r=0;r<30;r++){
    level*=1+trend
    const s=round('bag',{past}),work=level*Math.exp(.12*n())
    s.work=work;s.count=0;while(s.count<10&&work>=s.mark(s.count+1))s.count++
    past.push(work)
    if(r<4)continue
    rounds++;for(let k=0;k<5;k++)lit[k]+=s.count>k
   }
  }
  return lit.map(x=>x/rounds)
 }
 for(const [trend,low,high] of [[0,.55,.72],[.015,.62,.82],[-.01,.5,.68]]){
  const [one,two,three,four,five]=season(trend)
  assert(one===1&&two===1&&three>.98&&four>.93,trend+' '+four)
  assert(five>low&&five<high,trend+' '+five)
 }
})

const key=starKey('bag',120,false)
const report=(work,o={})=>({reason:'bell',...o,stars:{key,work,lit:4,white:0,part:12,...o.stars}})
test('only rounds with the same rules, kind, length and kicks are compared',()=>{
 assert.equal(key,ruleset+'|bag|120|0')
 assert.notEqual(starKey('bag',120,true),key)
 const list=[report(1),report(2),report(3),report(90,{reason:'knockout'}),report(91,{stars:{key:starKey('bag',90)}}),report(92,{stars:{key:starKey('bag',120,true)}}),
  report(93,{stars:{key:starKey('pads',120)}}),report(94,{stars:{key:'ring-4.7|bag|120|0'}}),{reason:'bell'},report(4)]
 assert.deepEqual(recentWork(list,key),[2,3,4])
 assert.deepEqual(recentWork([],key),[])
})
test('star data that is damaged in any part reads as no stars',()=>{
 const good=report(306,{stars:{lit:5,white:1,part:40}})
 assert.deepEqual(starsOf(good),good.stars)
 const bad=[undefined,null,[],'5',7,{}, ...[['key',4],['key','<b>'],['work',-1],['work',1.5],['work','9'],['work',NaN],['lit',6],['lit',null],['white',-1],['white',6],['part',100],['part','1']].map(([k,v])=>({...good.stars,[k]:v})),
  {...good.stars,lit:3,white:2}]
 for(const stars of bad)assert.equal(starsOf({reason:'bell',stars}),null,JSON.stringify(stars))
 assert.equal(starsOf(null),null)
 assert.deepEqual(recentWork(bad.map(stars=>({reason:'bell',stars})),key),[])
 assert.equal(totalStars([good,{},...bad.map(stars=>({stars})),report(3)]),10)
})
test('free sparring remembers three totals for each kind of round and survives a damaged note',()=>{
 let note=''
 const k=starKey('free',90),other=starKey('free',180)
 for(const n of [100,110,120,130])note=keepWork(note,k,n)
 note=keepWork(note,other,400)
 assert.deepEqual(savedWork(note,k),[110,120,130])
 assert.deepEqual(savedWork(note,other),[400])
 for(const text of ['','{','null','[]','7','{"'+k+'":5}','{"'+k+'":[1,"x",null,-4,2.5]}'])assert.deepEqual(savedWork(text,k).filter(n=>n!==1),[])
 assert.deepEqual(savedWork(keepWork('{broken',k,90),k),[90])
 assert.deepEqual(savedWork('{}','constructor'),[])
})

const play=(s,extra)=>{
 begin(s)
 const spec=roundSpec(s),g=new WorkoutRound(spec)
 g.finish('bell')
 settle(s,{...resultFor(g.summary(),s.seconds*1000),...extra})
}
const shelf=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
test('saves from before stars load, saves with stars load, and damaged stars never block one',()=>{
 for(const stars of [undefined,report(306).stars,{key:'nonsense',work:'x'},[],null]){
  const s=fresh(77,'save')
  for(let i=0;i<3;i++)play(s,stars===undefined?{}:{stars})
  assert(validSave(s))
  const slots=new Careers(shelf())
  assert(slots.import(JSON.stringify(s),0))
  assert.deepEqual(slots.read(0).reports,JSON.parse(JSON.stringify(s)).reports)
  assert.equal(recentWork(slots.read(0).reports,key).length,stars?.key===key?3:0)
 }
})
test('stars change no result, purse, rank or part of the story',()=>{
 const run=stars=>{
  const s=fresh(5150,'same')
  for(let night=0;night<6;night++){
   while(roundSpec(s))play(s,{won:s.round%2===0,...(stars?{stars:report(100+s.round).stars}:{})})
   closeNight(s)
  }
  return JSON.parse(JSON.stringify({...s,reports:s.reports.map(({stars,...r})=>r)}))
 }
 assert.deepEqual(run(true),run(false))
})
test('a whole career of stars stays far below the backup limit',()=>{
 const one=JSON.stringify({stars:round('spar').result(starKey('spar',120))}).length
 assert(one*400<45000,String(one))
})
