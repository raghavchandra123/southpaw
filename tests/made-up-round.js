import {WorkoutRound,resultFor} from '../career/round.js'
import {Lamp} from '../star-lamp.js'
import {trainingMap,training} from '../equipment.js'

// A made-up boxer for whole rounds. The same seed always throws the same punches.
export function boxer(seed){
 let a=seed>>>0
 return ()=>{a=Math.imul(a^a>>>15,2246822519)+0x6D2B79F5>>>0;return (a^a>>>13)>>>0}
}
export function script(kind,{seed=5,seconds=60,make}={}){
 const next=boxer(seed),unit=()=>next()/4294967296,sides=['left','right']
 const g=make?.()??new WorkoutRound({kind,seconds,rival:'rook',seed:99,level:'club',focus:kind==='move'?'move':null})
 const lamp=new Lamp({kind:kind==='free'?'free':g.kind,seconds,history:()=>[]})
 const events=[];let due=300,back=null,step=0
 while(!g.done&&step<seconds*30){
  const t=g.time,incoming=g.phase==='windup'&&g.until-t<260,strikes=[]
  if(back&&t>=back.at){strikes.push({type:'recover',hand:back.hand,outMs:130,returnMs:210});back=null}
  if(t>=due&&!incoming){
   const hand=sides[next()%2],high=unit()<.6
   const aim={x:(hand==='left'?-1:1)*.35*unit(),y:high?.1+.3*unit():1+.9*unit()}
   const e={type:'strike',hand,style:unit()<.2?'hook':'straight',strength:.5+.5*unit(),commitment:.3+.7*unit(),speed:.4+.6*unit(),aim,
    excursion:.6+unit(),elbowTravel:.2+unit(),reach:.8+.2*unit(),visibility:.9,observations:3,drive:{score:unit(),motion:.3*unit(),shift:.1*unit()}}
   if(training.has(kind)){
    const map=trainingMap(1600,t,g.equipment),x=aim.x*244,y=324+aim.y*167
    e.contact={...map.hit(x,y,12,hand),displayedAt:t}
   }
   strikes.push(e);back={at:t+200,hand};due=t+240+600*unit()
  }
  const pose={valid:true,guard:incoming?[true,next()%3>0]:[true,next()%4>0],duck:incoming&&step%5===0,lean:incoming&&step%7===0?.9:0,coverage:{tight:false,low:[false,false]}}
  g.step([33,33,34][step++%3],pose,strikes)
  for(const e of g.drain()){events.push(e);lamp.see(e,t)}
 }
 const summary=g.summary()
 return {g,events,summary,stars:lamp.result(summary),report:g.kind?resultFor(summary,g.time,'pixel',[]):null}
}
