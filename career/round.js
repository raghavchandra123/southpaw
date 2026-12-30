import {SparWork,work} from './camp.js?v=49'
import {roundForm} from './form.js?v=50'
import {scored} from './judging.js'
import {Bout} from '../rivals.js?v=50'
import {training} from '../equipment.js?v=49'
import {punchGap,padGoal,updatePads,outstanding} from './pads.js?v=49'

export const stations={
 bag:{label:'Heavy bag',goal:'Land clean shots anywhere on the bag. Let it swing.',units:'clean'},
 pads:{label:'Focus pads',goal:'Hit either moving pad. Aim at its centre.',units:'on pad'},
 pair:{label:'One-two',goal:'Hit both pads with opposite hands within a second.',units:'pairs'},
 ladder:{label:'Change levels',goal:'Land on a different height each time.',units:'changes'},
 guard:{label:'Defence',goal:'Evade with a slip or duck as the punch arrives. Guard the rest. Blue goes under a high guard.',units:'defended'},
 counter:{label:'Counter work',goal:'Block or slip, then land a clean reply. Braced shots don’t count.',units:'counters'},
 spar:{label:'Open sparring',goal:'Fight freely. Read the openings.',units:'clean'},
 fight:{label:'Fight night',goal:'Win on clean hits. Committed shots and counters score double.',units:'landed'}
}
const goals={bag:28,pads:18,pair:6,ladder:9,guard:12,counter:4,spar:14}
const clamp=(x,m,M)=>Math.max(m,Math.min(x,M))
export class WorkoutRound extends Bout{
 constructor(spec){
  super(spec)
  const {kind='fight',number=1,rematch,pattern=0}=spec
  this.kind=kind;this.number=number
  this.spar=kind==='spar'?new SparWork(spec.focus):null
  this.judged=scored({kind,focus:this.spar?.focus})
  this.station=this.spar?work[this.spar.focus]:stations[kind]
  this.goal=Math.max(1,Math.round((this.station.target||goals[kind]||1)*this.seconds/90))
  this.cleanCounters=0
  this.needMoves=kind==='guard'?Math.max(1,Math.round(this.seconds/45)):0
  this.practice=training.has(kind)
  this.progression=0;this.pattern=pattern
  this.pendulum=0;this.velocity=0;this.previous=null
  this.opponentMemory=rematch||null
  this.place=spec.place||'gym'
  this.padCount=0
  this.pad=padGoal(kind,this.seconds)
  this.dropsFor=0;this.dropsAgainst=0
  if(this.practice){
   this.change('stalk',this.end+1,[false,false])
   this.hp=this.maxhp=1e5
  }
 }
 emit(type,e){
  super.emit(type,e)
  if(type==='punch'&&e.counter&&!e.blocked&&!e.missed&&!e.braced&&!e.weak)this.cleanCounters++
  if(!this.spar||this.judged)return
  const n=this.spar.value
  this.spar.apply(type,e)
  if(this.spar.value>n)super.emit('training',{value:this.spar.value,goal:this.goal,kind:'spar',focus:this.spar.focus,credited:true})
 }
 resume(){
  this.previous=null
  if(this.spar)this.spar.previous=null
  super.resume()
 }
 get equipment(){
  if(!this.practice)return
  const pair=this.kind==='pair'&&this.previous&&this.time-this.previous.at<=1000
  const last=pair?this.previous.contact.pad:null
  return {kind:this.kind,time:this.time,swing:this.pendulum,pattern:this.pattern,seq:this.padCount,
    lastPad:last,window:pair?1-(this.time-this.previous.at)/1000:0,
    lastHeight:this.kind==='ladder'?this.previous?.zone:null}
 }
 get achieved(){
  if(this.kind==='guard')return this.defended
  if(this.kind==='counter')return this.cleanCounters
  if(this.judged)return this.card.you
  if(this.spar)return this.spar.value
  return this.progression
 }
 get task(){return {value:this.achieved,goal:this.judged?this.card.them:this.goal,label:this.station.units,
   needMoves:this.needMoves,moves:this.evades,...(this.pad?{pad:{...this.pad}}:{})}}
 cover(){
  const m=this.opponentMemory
  if(m&&this.opponentStamina>25&&this.random()<.28){
   if(m==='high')return [true,true]
   if(m==='left'||m==='right')return [m==='left',m==='right']
  }
  return super.cover()
 }
 stalk(){
  super.stalk()
  // Specific opponents remember the last open workout or earlier meeting.
  if(this.opponentMemory==='shell')this.shell=Math.max(.75,this.shell)
  if(this.opponentMemory==='counter')this.bait=this.time-this.lastFeint>5000&&this.random()<.48
  if(this.kind==='guard'||this.kind==='counter'){
   this.until=this.time+Math.round((this.until-this.time)*.69)
   this.bait=false
  }
 }
 transition(){
  if(!this.practice){super.transition();return}
  // Pads and bags don't hit back, adapt or telegraph. Even after misses,
  // keep the next boundary past the bell so a long gap cannot loop.
  this.until=this.end+1
  this.opponentGuard=[false,false]
  this.opponentStamina=100
  this.adaptAt=Infinity
 }
 advance(dt,resolve=true){
  if(this.kind==='bag'){
   // Stable damped pendulum integration under irregular camera delivery.
   const tau=dt/1000,rate=3.7,damping=1.35
   const x=this.pendulum,v=this.velocity
   const c=Math.cos(rate*tau),s=Math.sin(rate*tau),a=Math.exp(-damping*tau)
   this.pendulum=clamp(a*(x*c+(v+damping*x)*s/rate),-120,120)
   this.velocity=a*(v*c-(damping*v+(rate*rate+damping*damping)*x)*s/rate)
  }
  super.advance(dt,resolve)
 }
 motion(e){
  const n=this.events.length
  super.motion(e)
  if(!this.practice||e?.type!=='strike')return
  const shot=this.events[n]
  if(shot?.type!=='punch')return
  if(shot.weak||shot.missed||shot.blocked||!shot.contact||shot.braced){
   this.previous=null
   updatePads(this,shot,null,false)
   return
  }
  this.padCount++
  const prev=this.previous
  const validPair=prev&&prev.hand!==shot.hand&&prev.contact.pad!==shot.contact.pad&&punchGap(prev,shot)<=1000.01
  const ok=this.kind==='pair'?validPair:this.kind==='ladder'?
   prev&&prev.zone!==shot.zone&&Math.abs(prev.aim.y-shot.aim.y)>=.24:true
  if(ok)this.progression++
  const made=updatePads(this,shot,prev,!!ok)
  this.previous=this.kind==='pair'&&ok?null:shot
  if(this.kind==='bag'){
   const impulse=(shot.hand==='left'?1:-1)*clamp(shot.damage*42,55,210)
   this.velocity=clamp(this.velocity+impulse,-480,480)
  }
  const pending=this.progression>=this.goal?outstanding(this.pad):''
  this.emit('training',{value:this.progression,goal:this.goal,kind:this.kind,credited:!!ok,hand:shot.hand,zone:shot.zone,made,pending})
 }
 // A workout keeps its length. A knockdown wins an extra point on a
 // ten point card, then there is a short reset. A retired round earns
 // nothing and the scheduled work remains available on the next visit.
 finish(reason='retired'){
  if(this.done)return
  if(reason==='stopped'||reason==='knockout'){
   if(reason==='knockout'){this.dropsFor++;this.hp=this.maxhp}
   else {this.dropsAgainst++;this.lives=this.maxLives}
   this.emit('knockdown',{for:reason==='knockout'})
   this.change('stagger',1850,[false,false])
   this.follow=this.bait=false
   this.lastThrow=this.time
   this.combo=0;this.counterUntil=0
   return
  }
  super.finish(reason)
  if(reason==='bell'){
   if(!this.judged)this.won=this.pad?.qualified??(this.achieved>=this.goal&&this.evades>=this.needMoves)
   else if(this.dropsFor!==this.dropsAgainst)this.won=this.dropsFor>this.dropsAgainst
   this.events.at(-1).won=this.won
  }
 }
 summary(){
  const base=super.summary()
  const made=this.judged?this.won:this.pad?.qualified??(this.achieved>=this.goal&&this.evades>=this.needMoves)
  return {...base,kind:this.kind,round:this.number,won:this.reason!=='retired'&&made,
   focus:this.spar?.focus||null,plan:this.plan,place:this.place,objective:this.task,rematch:this.opponentMemory,dropsFor:this.dropsFor,dropsAgainst:this.dropsAgainst}
 }
}

// Store enough for a useful season record without copying poses, the camera
// stream, or a potentially huge event array into the campaign save.
export function resultFor(summary,ms,input,log){
 const form=roundForm(summary,input,log)
 const s=summary,clean=s.clean.filter(x=>!x.weak&&!x.braced)
 const count=k=>clean.filter(x=>x.zone===k).length
 const left=clean.filter(x=>x.hand==='left').length,right=clean.length-left
 const head=count('head'),body=count('body'),chest=count('chest')
 const cleanCounter=clean.filter(x=>x.counter).length
 const memory=clean.length>=6&&head/clean.length>.72?'high':
  clean.length>=5&&Math.max(left,right)/clean.length>.73?(left>right?'left':'right'):
  cleanCounter>=3?'counter':s.attacks>=6&&s.defended-s.evades>.7*s.attacks?'shell':null
 return {level:s.level,...(form?{form}:{}),...(s.objective?.pad?{pad:s.objective.pad}:{}),won:!!s.won,needMoves:s.objective?.needMoves||0,focus:s.focus||null,minimum:s.card?.needed||0,judgeYou:s.card?.you||0,judgeThem:s.card?.them||0,reason:s.reason,kind:s.kind,vs:s.rival,goal:s.objective?.goal,value:s.objective?.value,
  dropsFor:s.dropsFor||0,dropsAgainst:s.dropsAgainst||0,points:s.score,clean:clean.length,left,right,head,body,chest,braced:s.bracedHits,touches:s.lightHits,
  landed:s.landed,blocked:s.blocked,miss:s.missed,thrown:s.thrown,counters:cleanCounter,guarded:s.defended,
  evades:s.evades,attacks:s.attacks,taken:s.hitsTaken,combo:s.comboBest,breaks:s.guardBreaks,
  interrupted:s.interrupts,lowGas:s.fatigueShots,ms:Math.round(ms),memory,
  timed:s.performance?.shotTiming?.timed||0,extension:s.performance?.shotTiming?.medianOutMs??null}
}
