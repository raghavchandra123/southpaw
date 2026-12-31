import {drain,force,price,LOW} from './stamina.js?v=60'
import {KickCalls} from './kick-calls.js?v=60'
// What a foot does in a round. A kick never touches what the game knows about
// the hands: their pace, their pattern, their guard or their numbers.
export const weights=Object.freeze({fresh:1.5,row:1.2,counter:1.4,most:8.5,cost:12,drain:1.15})
const shield={amateur:.48,club:.32,pro:.20}
const sides=['left','right'],REST=5000,COMBO=1080,OPENING=700,LATE=850,SHIFT=100,PACE=1600,SAVED=2,FULL=4,STALE=2
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const decimal=n=>Math.round(n*10)/10

export class Kicks{
 constructor(habit){
  this.thrown=this.left=this.right=this.braced=this.counters=0
  this.last=null;this.run=this.same=0
  this.drive=SAVED;this.droveAt=0;this.part=0
  this.calls=new KickCalls(habit===true?undefined:habit)
 }
 // Every third kick in a row from one leg finds him braced. The other leg does not,
 // and a punch in between makes the next kick fresh again.
 count(side,time,punches){
  const chained=this.last&&this.last.punches===punches&&time-this.last.time<REST
  this.run=chained?this.run+1:1
  this.same=chained&&this.last.side===side?this.same+1:1
  this.last={side,time,punches}
  this.thrown++;this[side]++
  const stale=this.same>=3
  if(stale)this.same=0
  return {run:this.run,stale}
 }
 // What is behind a kick, from 0 to 1. The legs give one full kick every PACE ms and
 // save up two, so little quick ones share what a proper one would have had.
 push(time,called){
  this.drive=Math.min(SAVED,this.drive+(time-this.droveAt)/PACE);this.droveAt=time
  const share=called?1:Math.min(1,this.drive)
  this.drive=Math.max(0,this.drive-share)
  return decimal(share*10)/10
 }
 // Whole points for the stars. What is left over goes to the next kick.
 worth(share,stale){
  this.part+=(stale?STALE:FULL)*share
  const whole=Math.floor(this.part+1e-9)
  this.part-=whole
  return whole
 }
 // The lean and the dip of a kick are not a slip or a duck. One he made before the
 // foot left the floor is. A combination waits while a foot is in the air.
 see(game,pose){
  if(pose.kicking!=null){
   const from=game.time-pose.kicking-SHIFT
   if(game.slipAt>=from)game.slipAt=-Infinity
   if(game.turnAt>=from)game.turnAt=-Infinity
   if(game.duckAt>=from)game.duckAt=-Infinity
  }
  if(pose.footUp!=null&&game.combo)game.lastClean=game.lastLanded=Math.max(game.lastLanded,game.time-COMBO+200)
  this.calls.watch(game,pose)
 }
 summary(){const {thrown,left,right,braced,counters}=this;return {thrown,left,right,braced,counters}}
}
// A reply counts by when the foot left the floor. It takes longer to arrive
// than a fist does.
function replies(game,contact){
 const w=contact?.counterWindow
 if(contact?.counterBasis!=='capture'||w===undefined)return game.bonus
 return !!w&&game.counterUntil>0&&w.until===game.counterUntil&&w.elapsedMs>=0&&w.remainingMs>0&&game.time-game.counterUntil<=LATE
}
export function takeKick(game,e,before){
 const k=game.kicks
 if(!k||game.done||e.type!=='strike'||!sides.includes(e.hand))return
 const {hand,contact}=e,{time,practice}=game
 const {run,stale}=k.count(hand,time,game.thrown)
 const call=k.calls.now?.id,share=k.push(time,call!=null)
 const braced=stale&&!practice,inWindow=k.calls.back(game)||replies(game,contact),counter=inWindow&&!braced
 const tired=!game.tireless&&game.stamina<LOW,power=tired?force(game.stamina):1
 const resistance=braced?shield[game.level]:1
 const under=!practice&&!braced&&game.phase==='stalk'&&game.opponentGuard.every(Boolean)
 const scaled=Math.min(weights.most/3.65,(run===1?weights.fresh:weights.row)*resistance*(counter?weights.counter:1))*power*share
 const damage=Math.min(game.hp,decimal(3.65*scaled))
 const decision={...before,inWindow,counterUntilMs:game.counterUntil,counterFromDodge:inWindow&&game.fromDodge,liveCounter:counter,
  prepared:run===1,intensity:braced?0:.9,run,stale,resistance,force:power,scaled,under,weakReasons:[]}
 if(!game.tireless)game.spend(price(game.stamina,weights.cost))
 if(braced)k.braced++
 const kick={limb:'foot',hand,kick:k.thrown,at:Math.round(time),zone:'body',damage,blocked:false,missed:false,weak:false,light:false,tapped:false,
  tired,braced,stale,share,worth:k.worth(share,stale),braceReason:null,counter,under,...(call==null?{}:{call}),aim:e.aim??null,contact,
  id:e.id,liftedAt:e.liftedAt,measuredAt:e.measuredAt,expected:e.expected,strength:e.strength,height:e.height,legConfidence:e.legConfidence,speed:e.speed,lift:e.lift}
 game.emit('punch',{...kick,decision})
 const {reply,drill}=game.events.at(-1)
 k.calls.answer(game,hand)
 game.hp=decimal(game.hp-damage)
 if(counter){game.counterUntil=0;k.counters++}
 if(!braced){
  game.combo=time-game.lastClean<=COMBO?game.combo+1:1
  game.lastClean=time;game.comboBest=Math.max(game.comboBest,game.combo)
  game.streak++;game.best=Math.max(game.streak,game.best)
  game.unanswered=0
 }
 game.lastLanded=time
 const delta=game.award(Math.round(85*scaled))
 game.emit('hit',{...kick,delta,combo:game.combo,...(reply?{reply}:{}),...(drill?{drill}:{})})
 if(!practice)react(game,{hand,braced,fresh:run===1,under})
 game.tire(resistance*power*share*weights.drain*drain('body',game.rates.length,game.level))
 if(!game.hp)game.finish('knockout')
}
function react(game,{hand,braced,fresh,under}){
 const {time,phase,progress}=game,pace=game.cfg.pace
 // The counter drill needs his punches to come through.
 if(phase==='windup'&&game.kind!=='counter'&&fresh&&!braced&&progress>.1&&progress<.76&&time-game.lastInterrupted>3100){
  game.interrupts++;game.lastInterrupted=time
  game.emit('interrupt',{hand,limb:'foot',kind:game.attackKind})
  game.change('stagger',640,[false,false])
 }else if(under){
  // His hands come down to where it hurts, and his face is open.
  game.opponentGuard=[false,false]
  game.adaptAt=time+OPENING;game.kicks.calls.wait(game,time+OPENING+150)
 }else if(phase==='stalk'&&!braced)game.adaptAt=Math.min(game.adaptAt,time+pace*325)
}
