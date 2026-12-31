import {SparWork,work} from './camp.js?v=60'
import {roundForm} from './form.js?v=60'
import {scored} from './judging.js?v=60'
import {Bout} from '../rivals.js?v=60'
import {training} from '../equipment.js?v=60'
import {paired,pairWindow,Heights,padGoal,updatePads,outstanding} from './pads.js?v=60'
import {lengths} from './count.js?v=60'
import {drillKick} from './kick-drill.js?v=60'

export const stations={
 bag:{label:'Heavy bag',goal:'Punch the bag. Keep going.',units:'hits'},
 pads:{label:'Focus pads',goal:'Hit the pads. Go high and low.',units:'hits'},
 pair:{label:'One-two',goal:'Left, right. One after the other.',units:'pairs'},
 ladder:{label:'Change levels',goal:'Hit one pad, then the other.',units:'changes'},
 guard:{label:'Defence',goal:'Block or dodge, then punch back. Dodge the blue ones.',units:'defended'},
 counter:{label:'Counter work',goal:'Block or dodge, then punch straight back.',units:'replies'},
 spar:{label:'Open sparring',goal:'Fight freely. Read the openings.',units:'clean'},
 fight:{label:'Fight night',goal:'Win on clean hits. Committed shots and counters score double.',units:'landed'}
}
const drills=new Set([...training,'guard','counter'])
const goals={bag:56,pads:36,pair:17,ladder:26,guard:18,counter:14,spar:14}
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
  this.replies=0;this.answered=0
  this.needMoves=kind==='guard'?Math.max(1,Math.round(this.seconds/4)):0
  this.practice=training.has(kind)
  this.progression=0;this.pattern=pattern
  this.pendulum=0;this.velocity=0;this.swungAt=0;this.previous=null
  this.opponentMemory=rematch||null
  this.place=spec.place||'gym'
  this.padCount=0;this.unsure=0;this.heights=new Heights()
  this.pad=padGoal(kind,this.seconds)
  this.dropsFor=0;this.dropsAgainst=0
  this.final=!!spec.final;this.count=null;this.groggyFrom=-Infinity
  if(this.practice){
   this.change('stalk',this.end+1,[false,false])
   this.hp=this.maxhp=1e5
  }
 }
 emit(type,e){
  super.emit(type,e)
  const shot=this.events.at(-1)
  if(type==='punch'){
   this.answer(shot)
   this.drilled=this.credits(shot)?shot.number??shot.kick:null
  }
  if(['punch','hit','blocked'].includes(type)&&(shot.number??shot.kick)===this.drilled)shot.drill=true
  if(!this.spar||this.judged)return
  const n=this.spar.value
  this.spar.apply(type,shot)
  if(this.spar.value>n)super.emit('training',{value:this.spar.value,goal:this.goal,kind:'spar',focus:this.spar.focus,credited:true,made:n<this.goal&&this.spar.value>=this.goal})
 }
 // Whether this punch goes towards the drill, however light it was.
 credits(shot){
  if(this.judged||!shot.decision.counted||shot.missed)return false
  if(this.practice)return !!shot.contact||shot.limb==='foot'
  return this.spar&&!this.spar.repliesOnly||!!shot.reply
 }
 // One reply per opening. It has to reach him, not beat his guard. A kick he was
 // asked for counts between openings too.
 answer(shot){
  const {inWindow,counted,counterUntilMs,counterFromDodge}=shot.decision
  if(!counted||shot.missed)return
  const open=(inWindow||this.kicks?.calls.back(this))&&counterUntilMs!==this.answered
  if(open||shot.call!=null)this.replies++
  if(!open)return
  this.answered=counterUntilMs
  shot.reply=counterFromDodge?'dodge':'block'
 }
 get tireless(){return drills.has(this.kind)}
 tire(n){if(!this.practice)super.tire(n)}
 // Every punch and every dodge. Only the reply window knows a good reply,
 // and it is short, so it must not decide whether a round of work counted.
 get moves(){return this.evades+this.card.worked}
 // The job is done. A judged round has a winner instead.
 get passed(){return this.judged?null:this.pad?.qualified??(this.achieved>=this.goal&&this.moves>=this.needMoves)}
 resume(){
  this.previous=null
  if(this.spar)this.spar.previous=null
  super.resume()
 }
 get equipment(){
  if(!this.practice)return
  const pair=this.kind==='pair'&&this.previous&&this.time-this.previous.at<=pairWindow
  const last=pair?this.previous.contact.pad:null
  return {kind:this.kind,time:this.time,swing:this.kind==='bag'?this.swing(Math.max(0,this.time-this.swungAt))[0]:0,pattern:this.pattern,seq:this.padCount,
    lastPad:last,window:pair?1-(this.time-this.previous.at)/pairWindow:0,
    lastHeight:this.kind==='ladder'?this.previous?.zone:null,...this.kicks?.calls.shield(this)}
 }
 get achieved(){
  // Putting him down stops his next attack, so it counts as one.
  if(this.kind==='guard')return this.defended+this.interrupts+this.dropsFor
  if(this.kind==='counter')return this.replies+this.dropsFor
  if(this.judged)return this.card.you
  if(this.spar)return this.spar.value
  return this.progression
 }
 get task(){return {value:this.achieved,goal:this.judged?this.card.them:this.goal,label:this.station.units,
   needMoves:this.needMoves,moves:this.moves,...(this.pad?{pad:{...this.pad}}:{})}}
 cover(){
  const m=this.opponentMemory
  if(m&&!this.winded&&this.random()<.28){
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
  if(this.groggy)this.until=this.time+Math.round((this.until-this.time)*1.35)
 }
 transition(){
  if(this.count){
   if(this.time>=this.until)this.riseUp()
   return
  }
  if(!this.practice){super.transition();return}
  // Pads and bags don't hit back, adapt or telegraph. Even after misses,
  // keep the next boundary past the bell so a long gap cannot loop.
  this.until=this.end+1
  this.opponentGuard=[false,false]
  this.opponentStamina=100
  this.adaptAt=Infinity
 }
 // Stable damped pendulum integration under irregular camera delivery.
 swing(dt){
  const tau=dt/1000,rate=3.7,damping=1.35
  const x=this.pendulum,v=this.velocity
  const c=Math.cos(rate*tau),s=Math.sin(rate*tau),a=Math.exp(-damping*tau)
  return [clamp(a*(x*c+(v+damping*x)*s/rate),-120,120),a*(v*c-(damping*v+(rate*rate+damping*damping)*x)*s/rate)]
 }
 advance(dt,resolve=true){
  if(this.kind==='bag'){
   [this.pendulum,this.velocity]=this.swing(dt)
   this.swungAt=this.time+dt
  }
  // A breather on the canvas is not a broken streak.
  if(this.count)this.lastLanded=this.time
  super.advance(dt,resolve)
 }
 motion(e){
  if(this.count&&e?.type==='strike')return
  const n=this.events.length
  super.motion(e)
  if(!this.practice||e?.type!=='strike')return
  const shot=this.events[n]
  if(shot?.type!=='punch')return
  if(e.limb==='foot'){drillKick(this,shot);return}
  if(!shot.drill){
   updatePads(this,shot,false)
   return
  }
  this.padCount++
  const prev=this.previous
  const otherPad=prev&&(prev.limb!==shot.limb||prev.contact.pad!==shot.contact.pad)
  const ok=this.kind==='pair'?prev&&(otherPad||prev.hand!==shot.hand)&&paired(prev,shot):
   this.kind==='ladder'?prev&&(otherPad||prev.zone!==shot.zone):true
  if(ok)this.progression++
  const made=updatePads(this,shot,true)
  this.previous=this.kind==='pair'&&ok?null:shot
  if(this.kind==='bag'){
   const impulse=(shot.hand==='left'?1:-1)*clamp(shot.damage*42,55,210)
   this.velocity=clamp(this.velocity+impulse,-480,480)
  }
  const pending=this.progression>=this.goal?outstanding(this.pad):''
  this.emit('training',{value:this.progression,goal:this.goal,kind:this.kind,credited:!!ok,hand:shot.hand,zone:shot.zone,made,pending})
 }
 // A workout keeps its length. A knockdown wins an extra point on a
 // ten point card, then there is a short count. Only a fight's last round can
 // end early, in its closing half and never by more than a minute. A retired
 // round earns nothing and the scheduled work remains for the next visit.
 finish(reason='retired'){
  if(this.done)return
  if(reason==='stopped'||reason==='knockout'){this.goDown(reason==='knockout');return}
  super.finish(reason==='bell'&&this.count?.out?'knockout':reason)
  if(this.reason==='bell'){
   if(!this.judged)this.won=this.passed
   else if(this.dropsFor!==this.dropsAgainst)this.won=this.dropsFor>this.dropsAgainst
   this.events.at(-1).won=this.won
  }
 }
 goDown(his){
  const out=his&&this.final&&this.end-this.time<=Math.min(6e4,this.end/2)
  if(his)this.dropsFor++
  else this.dropsAgainst++
  if(!out){
   if(his)this.hp=this.maxhp
   else this.lives=this.maxLives
  }
  this.emit('knockdown',{for:his,out})
  this.count={his,out,at:this.time,length:his?lengths.his:lengths.mine}
  this.change('stagger',this.count.length,[false,false])
  this.follow=this.bait=false
  this.lastThrow=this.time
  this.combo=0;this.counterUntil=0
 }
 riseUp(){
  const {his,out}=this.count
  if(out){super.finish('knockout');return}
  this.count=null;this.activeAt=this.time
  if(!his){this.stalk();return}
  this.groggyFrom=this.time
  this.change('stagger',1300,[false,false])
 }
 get groggy(){return clamp(1-(this.time-this.groggyFrom)/7000,0,1)}
 get shownHealth(){
  if(!this.count?.his)return this.hp/this.maxhp
  return this.count.out?0:clamp(1-(this.until-this.time)/900,0,1)
 }
 get shownLives(){
  if(!this.count||this.count.his)return this.lives/this.maxLives
  return clamp(1-(this.until-this.time)/900,0,1)
 }
 summary(){
  const base=super.summary()
  return {...base,kind:this.kind,round:this.number,won:this.reason!=='retired'&&(this.passed??this.won),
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
 return {level:s.level,...(form?{form}:{}),...(s.objective?.pad?{pad:s.objective.pad}:{}),won:!!s.won,needMoves:s.objective?.needMoves||0,moves:s.objective?.moves||0,worked:s.card?.worked||0,focus:s.focus||null,minimum:s.card?.needed||0,judgeYou:s.card?.you||0,judgeThem:s.card?.them||0,reason:s.reason,kind:s.kind,vs:s.rival,goal:s.objective?.goal,value:s.objective?.value,
  dropsFor:s.dropsFor||0,dropsAgainst:s.dropsAgainst||0,points:s.score,clean:clean.length,left,right,head,body,chest,braced:s.bracedHits,touches:s.lightHits,
  landed:s.landed,blocked:s.blocked,miss:s.missed,thrown:s.thrown,counters:cleanCounter,guarded:s.defended,
  evades:s.evades,attacks:s.attacks,taken:s.hitsTaken,combo:s.comboBest,breaks:s.guardBreaks,
  interrupted:s.interrupts,lowGas:s.fatigueShots,ms:Math.round(ms),memory,
  timed:s.performance?.shotTiming?.timed||0,extension:s.performance?.shotTiming?.medianOutMs??null,
  ...(s.kicks?{kicks:s.kicks.thrown,kickLeft:s.kicks.left,kickRight:s.kicks.right}:{})}
}
