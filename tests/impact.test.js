import test from 'node:test'
import assert from 'node:assert/strict'
import {Impacts,punchReadings,landing} from '../impact.js'
import {WorkoutRound} from '../career/round.js'

const source=(seed=7)=>()=>(seed=seed*16807%2147483647)/2147483647
const punch=(random,scale=1)=>{
 const effort=.5+random()
 const near=()=>scale*effort*(.9+.2*random())
 return {wrist:near()*2,elbow:near()*1.2,body:near()*.13}
}

test('about one punch in five or six is huge for any size, distance or pace of player',()=>{
 for(const scale of [.4,1,2.5]){
  const random=source(),impacts=new Impacts()
  const levels=Array.from({length:600},()=>impacts.rate('hand',punch(random,scale)).level)
  const share=levels.filter(l=>l==='huge').length/600
  assert(share>.13&&share<.21,'share '+share)
 }
})
test('a player who tires still earns huge punches against recent ones',()=>{
 const random=source(3),impacts=new Impacts()
 const levels=Array.from({length:300},(_,i)=>impacts.rate('hand',punch(random,1-i/450)).level)
 assert(levels.slice(-60).filter(l=>l==='huge').length>=4)
})
test('one reading that jumps can never make an ordinary punch huge',()=>{
 for(const key of ['wrist','elbow','body']){
  const random=source(11),impacts=new Impacts()
  for(let i=0;i<30;i++)impacts.rate('hand',punch(random))
  const plain={wrist:1.7,elbow:1.02,body:.11}
  assert.notEqual(impacts.rate('hand',{...plain,[key]:50}).level,'huge')
 }
 const impacts=new Impacts(),random=source(5)
 for(let i=0;i<30;i++)impacts.rate('hand',{wrist:punch(random).wrist})
 assert.equal(impacts.rate('hand',{wrist:99}).level,'solid')
})
test('identical punches and the first few of a session are solid',()=>{
 const impacts=new Impacts()
 for(let i=0;i<40;i++)assert.equal(impacts.rate('hand',{wrist:2,elbow:1,body:.1}).level,'solid')
 const fresh=new Impacts()
 for(let i=0;i<6;i++)assert.equal(fresh.rate('hand',{wrist:i+1,elbow:i+1,body:i+1}).level,'solid')
})
test('a light hit is a touch and an unreadable one is solid without joining the history',()=>{
 const random=source(),impacts=new Impacts()
 assert.equal(impacts.rate('hand',punch(random),{light:true}).level,'touch')
 for(let i=0;i<30;i++)impacts.rate('hand',punch(random))
 const before=structuredClone(impacts.recent.hand)
 assert.equal(impacts.rate('hand',null).level,'solid')
 assert.deepEqual(impacts.recent.hand,before)
})
test('power rises from touch to solid to huge',()=>{
 const random=source(2),impacts=new Impacts(),power={touch:[],solid:[],huge:[]}
 for(let i=0;i<200;i++){
  const {level,power:p}=impacts.rate('hand',punch(random),{light:i%9===0})
  power[level].push(p)
 }
 assert(Math.max(...power.touch)<Math.min(...power.solid)-.15)
 assert(Math.max(...power.solid)<Math.min(...power.huge)-.2)
})
test('a kick is another limb with its own readings and its own history',()=>{
 const random=source(9),impacts=new Impacts()
 for(let i=0;i<30;i++)impacts.rate('hand',punch(random,9))
 let huge=0
 for(let i=0;i<200;i++){
  const effort=.5+random()
  if(impacts.rate('leg',{foot:effort*3,knee:effort,hip:effort*.2}).level==='huge')huge++
 }
 assert(huge>25&&huge<45)
})
const trail=(bad={},n=8)=>Array.from({length:n},(_,k)=>{
 const out=Math.max(0,k-2)*.3,arm={x:.1+out,y:.9-out,vis:.9,e:{x:.2+out*.5,y:.6-out*.3}}
 if(k in bad){arm.x+=bad[k];arm.y+=bad[k];arm.e.x+=bad[k];arm.e.y-=bad[k]}
 return {t:1000+k*40,w:.2,arms:[null,{...arm,x:arm.x*.2,y:arm.y*.2,e:{x:arm.e.x*.2,y:arm.e.y*.2}}]}
})
const shot={hand:'right',measuredAt:1280,visibility:.9,drive:{motion:.1}}
test('one bad camera frame adds no more than one frame of real travel to a punch',()=>{
 const clean=punchReadings(shot,trail()),step={wrist:.3*Math.SQRT2,elbow:.3*Math.hypot(.5,.3)}
 assert(clean.wrist>1&&clean.elbow>.4&&clean.body===.1)
 for(let k=0;k<8;k++)for(const jump of [1.5,-1.5]){
  const read=punchReadings(shot,trail({[k]:jump}))
  assert(read.wrist<=clean.wrist+step.wrist+1e-9,k+' wrist '+read.wrist)
  assert(read.elbow<=clean.elbow+step.elbow+1e-9,k+' elbow '+read.elbow)
 }
})
test('a punch the camera did not see well has no reading',()=>{
 assert.equal(punchReadings(shot,trail({},3)),null)
 assert.equal(punchReadings({...shot,visibility:.3},trail()),null)
 assert.equal(punchReadings({...shot,limit:'spike'},trail()),null)
 assert.equal(punchReadings({...shot,measuredAt:undefined},trail()),null)
 assert(!('body' in punchReadings({...shot,drive:null},trail())))
 const gap=trail({},9);gap.splice(3,4)
 assert.equal(punchReadings(shot,gap),null)
})
test('a blocked or braced punch never shows as huge, whatever the player put into it',()=>{
 const big={level:'huge',power:1}
 assert.deepEqual(landing(big,{}),big)
 for(const e of [{blocked:true},{braced:true},{missed:true}]){
  const shown=landing(big,e)
  assert.equal(shown.level,'solid')
  assert(shown.power<.75)
 }
 assert.deepEqual(landing({level:'touch',power:.1},{blocked:true}),{level:'touch',power:.1})
})
test('the punch that puts him down is always huge',()=>{
 const small={level:'solid',power:.4}
 assert.equal(landing(small,{damage:2.4,decision:{opponentHealth:2.4}}).level,'huge')
 assert.equal(landing(small,{damage:2.4,decision:{opponentHealth:9}}).level,'solid')
 assert.equal(landing(small,{damage:0,decision:{opponentHealth:0}}).level,'solid')
})
const seen={observations:3,visibility:.9}
const shallow={...seen,commitment:.2,excursion:.1,elbowTravel:.1,reach:.9}
const short={...seen,commitment:.36,excursion:.4,elbowTravel:.1,reach:.9,speed:.3,drive:{score:.1}}
const full={...seen,commitment:.9,excursion:1.8,elbowTravel:1.2,reach:.95}
const throws=(kind,focus,stroke,seconds=60)=>{
 const g=new WorkoutRound({kind,focus,seconds,rival:'rook',seed:682}),out=[]
 for(let i=0;i<24;i++){
  const hand=i%2?'right':'left',zone=i%4<2?'head':'body'
  g.step(700,{guard:[true,true],lean:0,duck:false},[{type:'strike',hand,style:'straight',strength:.85,aim:{x:i%2?.22:-.22,y:zone==='head'?.1:1.5},contact:{zone,pad:i%2,blocked:false},...(i%3?full:stroke)}])
  out.push(...g.drain().filter(e=>e.type==='punch'&&!e.missed&&!e.blocked))
 }
 return out
}
test('a punch that counted, scored or hurt him is never shown as less than a solid hit',()=>{
 const drills=[['bag'],['pads'],['pair'],['ladder'],['spar','balance'],['spar','levels'],['spar','open'],['guard'],['counter'],['fight']]
 for(const [kind,focus] of drills)for(const stroke of [shallow,short]){
  const impacts=new Impacts(),random=source(4),name=kind+' '+(focus||'')
  let paid=0
  for(const e of throws(kind,focus,stroke)){
   const {level,power}=impacts.land('hand',e,punch(random))
   if(!e.drill&&!e.damage)continue
   assert.notEqual(level,'touch',name)
   assert(power>=.5,name)
   if(e.decision.intensity<.35){paid++;assert.equal(level,'solid',name)}
  }
  if(stroke===short||['bag','pads','pair','ladder'].includes(kind))assert(paid>2,name+' had '+paid)
 }
})
test('a punch that did nothing is a touch',()=>{
 const impacts=new Impacts(),random=source(4)
 const idle=throws('spar','open',shallow).filter(e=>!e.damage)
 assert(idle.length>2)
 for(const e of idle)assert.equal(impacts.land('hand',e,punch(random)).level,'touch')
})
test('a kick lands through the same door',()=>{
 const impacts=new Impacts(),random=source(9),kick=n=>({foot:n*3,knee:n,hip:n*.2})
 const e={damage:3,decision:{intensity:.8,opponentHealth:80}}
 for(let i=0;i<30;i++)impacts.land('leg',e,kick(.5+random()))
 assert.equal(impacts.land('leg',e,kick(2)).level,'huge')
 assert.equal(impacts.land('leg',{...e,decision:{intensity:.2,opponentHealth:80}},kick(2)).level,'solid')
 assert.equal(impacts.land('leg',{...e,damage:0},kick(2)).level,'touch')
})
