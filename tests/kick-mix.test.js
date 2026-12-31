import test from 'node:test'
import assert from 'node:assert/strict'
import {WorkoutRound} from '../career/round.js'
import {Lamp} from '../star-lamp.js'
import {boxer} from './made-up-round.js'

// The same two minutes spent in different ways. A proper kick takes as long as
// three punches of a combination. A small one can be a good deal quicker.
const PUNCH=380,KICK=1150,REST=600
function play(kind,{kicks=0,only=false,leg=null,missed=0,kick=KICK,rest=REST/2},seed){
 const next=boxer(seed),unit=()=>next()/4294967296
 const g=new WorkoutRound({kind,seconds:120,rival:['rook','flint','vex'][seed%3],seed,level:['amateur','club','pro'][seed%3],kicks:true})
 const lamp=new Lamp({kind,seconds:120,kicks:true,history:()=>[]})
 let due=600,left=3,lift=null,back=null
 while(!g.done){
  const t=g.time,strikes=[]
  if(back&&t>=back.at){strikes.push({type:'recover',hand:back.hand,outMs:130,returnMs:200});back=null}
  if(lift&&!lift.done&&t>=lift.at+.4*kick){
   lift.done=true
   if(unit()>=missed)strikes.push({type:'strike',limb:'foot',hand:lift.leg,...(g.practice?{contact:{zone:'body',pad:0}}:{})})
  }
  if(lift&&t>=lift.at+kick)lift=null
  if(!lift&&!g.count&&t>=due){
   if(only||left<=0&&unit()<kicks){lift={at:t,leg:leg??(unit()<.5?'left':'right')};due=t+kick+rest;left=2+next()%3}
   else if(left<=0){left=2+next()%3;due=t+REST+kick/4}
   else{
    const hand=unit()<.5?'left':'right',high=unit()<.6,aim={x:(hand==='left'?-1:1)*.3*unit(),y:high?.1+.3*unit():1+.9*unit()}
    strikes.push({type:'strike',hand,style:'straight',strength:.6+.4*unit(),commitment:.4+.6*unit(),speed:.5+.5*unit(),aim,excursion:.8+unit(),elbowTravel:.4+unit(),reach:.9,visibility:.9,observations:3,drive:{score:unit(),motion:.2,shift:.05},...(g.practice?{contact:{zone:high?'head':'body',pad:high?0:1,hit:true}}:{})})
    left--;back={at:t+200,hand};due=t+PUNCH
   }
  }
  g.step(33,{valid:true,guard:[true,true],duck:false,lean:0,coverage:{tight:false,low:[false,false]},legs:{room:true},...(lift?{footUp:t-lift.at}:{})},strikes)
  for(const e of g.drain())lamp.see(e,t)
 }
 return {stars:lamp.result(g.summary()).work,marks:g.card?.you??0}
}
const seeds=Array.from({length:12},(_,i)=>i+1),mean=(kind,plan,key)=>seeds.reduce((n,s)=>n+play(kind,plan,s)[key],0)/seeds.length
for(const kind of ['bag','fight'])test('two minutes of '+kind+': punches with kicks earn most, one kick again and again earns least',()=>{
 const [punches,mixed,blind,kicks,one]=[{},{kicks:.5},{kicks:.5,missed:.3},{only:true},{only:true,leg:'left'}].map(plan=>mean(kind,plan,'stars'))
 assert.ok(mixed>punches*1.05,`mixed ${mixed}, punches ${punches}`)
 assert.ok(blind>=punches,`a camera that misses three kicks in ten ${blind}, punches ${punches}`)
 assert.ok(kicks<mixed*.9&&one<kicks,`kicks only ${kicks}, one kick ${one}`)
})
test('in a fight the marks agree, and a camera that misses three kicks in ten costs less than a tenth',()=>{
 const [punches,mixed,blind,kicks,one]=[{},{kicks:.5},{kicks:.5,missed:.3},{only:true},{only:true,leg:'left'}].map(plan=>mean('fight',plan,'marks'))
 assert.ok(mixed>punches,`mixed ${mixed}, punches ${punches}`)
 assert.ok(blind>mixed*.9,`missed ${blind}, mixed ${mixed}`)
 assert.ok(kicks<punches&&one<kicks,`kicks only ${kicks}, one kick ${one}, punches ${punches}`)
})
test('however quick the kicks, kicking alone never earns as much as mixing',()=>{
 for(const kind of ['bag','fight'])for(const kick of [900,700,550]){
  const [mixed,kicks,one]=[{kicks:.5,kick},{only:true,kick,rest:50},{only:true,leg:'left',kick,rest:50}].map(plan=>mean(kind,plan,'stars'))
  assert.ok(kicks<mixed*.9&&one<=kicks,kind+' '+kick+`: mixed ${mixed}, kicks only ${kicks}, one kick ${one}`)
 }
 const [mixed,kicks]=[{kicks:.5,kick:550},{only:true,kick:550,rest:50}].map(plan=>mean('fight',plan,'marks'))
 assert.ok(kicks<mixed,`marks: mixed ${mixed}, kicks only ${kicks}`)
})
