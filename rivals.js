import {signatures} from './corner.js?v=60'
import {HeadRhythm} from './footwork.js?v=60'
import {RingMemory} from './reads.js?v=60'
import {opponent} from './fighters.js?v=60'
import {Spar} from './spar.js?v=60'
import {Effort} from './career/effort.js?v=60'

// Profiles are tendencies. Each exchange is chosen on the active fight
// clock, using previous actions. No change to a committed punch in flight.
export const rivals={
 flint:{name:'Flint',style:'Pressure',tip:'Crowds you with double jabs. Catch him between bursts.',color:'#ffac58',
  wait:[510,1220],pace:.99,chain:.55,triple:.15,feint:.08,hook:.29,body:.09,step:34,guard:-.06},
 vex:{name:'Vex',style:'Footwork',tip:'Slips off centre. Follow the head or aim for the ribs.',color:'#9ec8ff',
  wait:[660,1600],pace:.93,chain:.28,triple:.08,feint:.25,hook:.23,body:.10,step:109,guard:.02},
 rook:{name:'Rook',style:'Counterpuncher',tip:'Waits for a miss, then attacks. Watch for the shoulder fake.',color:'#7ef9ea',
  wait:[740,1810],pace:1,chain:.23,triple:.04,feint:.37,hook:.39,body:.09,step:63,guard:.12},
 atlas:{name:'Atlas',style:'Body shots',tip:'Works under a high guard. Slip the blue straight or duck with a hand up.',color:'#f5d073',
  wait:[640,1540],pace:1.07,chain:.39,triple:.10,feint:.14,hook:.49,body:.31,step:47,guard:.07},
 vale:{name:'Vale',style:'Switch hitter',tip:'Changes lead and tempo. Watch for a third shot after the pair.',color:'#daa5ff',
  wait:[430,1690],pace:.97,chain:.45,triple:.28,feint:.26,hook:.39,body:.16,step:86,guard:.06}
}
export const roster=Object.keys(rivals)
const opposite=hand=>hand==='left'?'right':'left'
const covers=hand=>[hand==='left',hand==='right']
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))

export class Bout extends Spar{
 constructor({rival='rook',...opts}={}){
  super(opts)
  this.fighter=opponent(rival)
  this.rival=this.fighter.style
  this.profile=rivals[this.rival]
  this.habit=signatures[this.fighter.id]
  this.plan=opts.plan||null
  this.pursuit=this.plan==='chase'||this.plan==='press'
  this.protect=this.plan==='protect'||this.plan==='outside'
  this.lead=this.fighter.south?'right':'left'
  this.card={you:0,them:0,clean:0,worked:0,needed:Math.ceil(this.seconds/5)}
  this.part=0
  this.effort=new Effort()
  this.motionBeat=new HeadRhythm()
  this.memory=new RingMemory(this.level)
  this.intent=this.random()
  this.lastFeint=-Infinity
  this.headRun=0;this.shell=0;this.prevTime=0
  this.lastUpper=this.lastLow=-Infinity
  this.stepX=0;this.slipX=0;this.lastAttack=null
  this.tendency=this.random()<.5?'rush':'draw'
  this.openRound(!!opts.intro)
 }
 openRound(intro){
  // Set a position and a guard, never a scheduled hit. The player can
  // already attack, discourage a feint or interrupt the first windup.
  const p=this.profile,h=this.habit,attack=this.pursuit||!this.protect&&this.tendency==='rush'
  const side=h.side&&this.random()<.78?h.side:this.random()<.5?-1:1
  const wait=(800+this.range(...p.wait))*(h.walk||1)*(this.protect?1.12:attack?.91:1.06)
  const start=clamp(wait*(.75+this.cfg.pace*.25),intro?1660:this.level==='pro'?980:1190,2700)
  const shell=this.random()<clamp(.16+p.guard+this.cfg.cover*.28+(this.protect?.24:attack?-.09:0),.04,.62)
  const trap=h.trap&&this.intent<.65
  const open=trap||this.random()<(attack?.29:.13)
  const guard=trap?covers(opposite(this.lead)):shell?[true,true]:open?[false,false]:
    covers(this.random()<.68?opposite(this.lead):this.lead)
  this.change('stalk',start,guard)
  this.stepX=side*p.step*(h.width||1)*this.range(.29,1.05)*(intro?.62:this.protect?1.15:1)
  this.bait=!intro&&this.random()<(p.feint+(h.draw||0))*(attack?.62:1.1)
  this.openLow=!intro&&this.random()<(this.rival==='atlas'?.45:p.body*.68)
  this.adaptAt=this.until*this.range(.42,.77)
  this.opening={guard:[...guard],step:this.stepX,lead:this.lead,duration:this.until}
 }
 // Health resolves knockouts. Judges value clean work, including a
 // properly placed light jab for which the lens sees little body drive.
 // An uncovered blow or a clean counter scores a second mark. A guard,
 // visible brace or empty flurry never wins a decision on its own.
 emit(type,data={}){
  if(type==='punch')data.decision.counted=data.limb==='foot'||this.effort.counts(data)
  if(!this.practice&&type==='punch'){
   const clear=!data.missed&&!data.blocked&&!data.braced&&!data.weak
   const strong=data.decision.intensity>=.65&&data.decision.prepared
   const full=clear?1+Number(data.counter||strong):0
   const credit=data.tired||data.share<1?this.share(full*(data.share??1)*data.decision.force):full
   this.card.you+=credit
   if(clear)this.card.clean++
   if(data.decision.counted&&!data.missed)this.card.worked++
   if(this.judged!==false){
    data.decision.judged=credit
    data.decision.card={...this.card}
   }
  }else if(type==='hurt'){
   const shielded=data.kind!=='body'&&(data.kind!=='uppercut'||!this.duck)&&data.decision.covered.some(Boolean)
   const credit=shielded?1:2
   this.card.them+=credit
   if(this.judged!==false){
    data.decision.judged=credit
    data.decision.card={...this.card}
   }
  }
  if(type==='punch'&&data.decision.counted)this.activeAt=this.time
  super.emit(type,data)
 }
 // Tired punches add up to marks. None of them is worth nothing.
 share(n){
  this.part+=n
  const marks=Math.floor(this.part)
  this.part-=marks
  return marks
 }
 finish(reason='retired'){
  if(this.done)return
  super.finish(reason)
  if(this.practice||reason!=='bell')return
  const {you,them}=this.card
  const tieBreak=(this.maxhp-this.hp)/this.maxhp>(this.maxLives-this.lives)/this.maxLives
  this.won=this.card.worked>=this.card.needed&&(you>them||you===them&&tieBreak)
  this.events.at(-1).won=this.won
 }
 resume(){
  this.motionBeat=new HeadRhythm()
  super.resume()
 }
 readDefense(pose){
  const duck=this.duck,lean=this.lean
  super.readDefense(pose)
  if(!this.practice&&(this.duck&&!duck||Math.abs(this.lean)>.68&&Math.abs(lean)<=.68)){
   this.motionBeat.see(this.time,this.phase==='windup')
  }
  const high=this.guard.every(Boolean)?1:0
  this.shell+=(high-this.shell)*(1-Math.exp(-(this.time-this.prevTime)/1800))
  this.prevTime=this.time
 }
 cover(){
  if(this.winded||this.deflections>=2)return [false,false]
  if(this.headRun>=3&&this.time-this.lastThrow<2600&&this.random()<.68)return [true,true]
  if(this.lastZone==='body'&&this.time-this.lastThrow<1600&&this.random()<.44)return [false,false]
  if(this.random()<clamp(this.cfg.cover+this.profile.guard,.03,.68))return [true,true]
  return super.cover()
 }
 get stepX(){
  const move=this.memory?.move(this.time)||0
  return this.stepBase*(1-.7*Math.abs(move))+move*(this.level==='amateur'?107:this.level==='club'?170:190)
 }
 set stepX(x){this.stepBase=x}
 get slipX(){return this.rollBase+(this.memory?.move(this.time)||0)*36}
 set slipX(x){this.rollBase=x}
 patternReason(zone){
  return this.expected?'sequence':super.patternReason(zone)
 }
 motion(e){
  if(e?.limb==='foot'){super.motion(e);return}
  const n=this.thrown
  this.expected=this.memory.sees(e?.aim,e?.hand,this.time)
  super.motion(e)
  if(n===this.thrown||this.practice)return
  const prediction=this.memory.learn(e.aim,e.hand,this.time)
  if(this.expected){
   // Chasing an empty line leaves that hand out for a fraction longer.
   const i=e.hand==='left'?0:1
   this.exposed[i]=Math.max(this.exposed[i],this.time+430*this.cfg.exposure)
  }
  if(prediction){
   this.pressuredUntil=this.time+1300
   this.emit('read',{hand:prediction.hand,length:prediction.length,due:Math.round(this.time+prediction.gap)})
  }
  this.headRun=this.lastZone==='head'?this.headRun+1:0
  if(this.phase!=='stalk'||this.winded)return
  if(this.memory.tempo){
   this.bait=false
   this.until=Math.min(this.until,this.time+this.range(136,313))
   this.pressuredUntil=this.time+1420
   return
  }
  // React after a committed mistake. Never teleport the target on contact.
  if(this.expected||this.rival==='rook'&&(this.lastZone==='miss'||this.stamina<23||this.sideRepeat>=3)){
   this.until=Math.min(this.until,this.time+this.range(150,this.habit.ambush?310:460))
   this.bait=false
  }
  if(this.headRun>=2||this.rival==='vex')this.adaptAt=Math.min(this.adaptAt,this.time+this.range(210,410))
 }
 stalk(){
  this.attackSeries=0
  const p=this.profile,h=this.habit
  if(this.random()<(h.switch??(this.rival==='vale'?.72:.11)))this.lead=opposite(this.lead)
  if(this.random()<.31)this.tendency=this.tendency==='rush'?'draw':'rush'
  this.intent=this.random()
  const hunt=this.time<this.pressuredUntil||this.stamina<24
  const late=this.time>this.end*.7
  const pressing=this.pursuit||late&&this.card.you>this.card.them+3
  const watch=!pressing&&(this.protect||late&&this.card.them>this.card.you+5)
  const wait=this.range(...p.wait)*this.cfg.pace*(hunt?.71:this.tendency==='rush'?.92:1.1)*
   (h.walk||1)*(pressing?.82:watch?1.19:1)
  this.change('stalk',wait,this.cover())
  const side=h.side&&this.random()<.62?h.side:this.random()<.5?-1:1
  this.stepX=side*this.range(.24,1)*p.step*(h.width||1)*(watch?1.3:1)
  if(pressing&&this.opponentGuard.every(Boolean))this.opponentGuard=covers(this.lead)
  if(h.trap&&this.random()<.52)this.opponentGuard=covers(opposite(this.lead))
  this.slipX=0
  this.bait=!hunt&&!this.winded&&this.time-this.lastFeint>3900&&
    this.random()<(p.feint+(h.draw||0))*(this.tendency==='draw'?1.25:.8)
  this.adaptAt=this.time+wait*this.range(.30,.71)
 }
 chooseHand(){
  if(this.attackSeries)return this.random()<(this.habit.repeat??(this.rival==='flint'?.40:.18))?this.attackHand:opposite(this.attackHand)
  if(this.guard[0]!==this.guard[1]&&this.random()<.73)return this.guard[0]?'right':'left'
  const bias=this.habit.leadChance??(this.rival==='vale'?.86:.67)
  return this.random()<bias?this.lead:opposite(this.lead)
 }
 feint(){
  this.lastFeint=this.time
  this.attackHand=this.chooseHand()
  this.attackKind=this.random()<.3?'hook':'straight'
  this.change('feint',this.range(480,750)*Math.max(.83,this.cfg.pace),covers(opposite(this.attackHand)))
  this.emit('feint',{hand:this.attackHand,kind:this.attackKind,duration:this.until-this.start})
 }
 windup(){
  const p=this.profile,h=this.habit,follow=this.attackSeries>0,fake=this.phase==='feint'
  const before=this.attackKind
  const rhythm=this.memory.returnAt(this.time,1040*this.cfg.pace)
  const hand=rhythm?rhythm.hand:fake&&this.random()<.74?opposite(this.attackHand):this.chooseHand()
  const high=this.shell>.7&&(this.unanswered>=2||this.opponentMemory==='shell')
  const canGoLow=this.time-this.lastLow>(h.lowDelay??(this.rival==='atlas'?4100:6600))&&this.attacks>0
  const body=this.openLow&&!this.lastAttack||canGoLow&&this.random()<p.body+(high?.33:0)+(follow&&before==='straight'?(h.lowJab??.14):0)
  // Slips beat straights. If the player lives on slips, mix in more hooks.
  const hooks=p.hook+(rhythm?.38:0)+(this.slips>=2&&this.slips/this.attacks>.33?.25:0)+
   this.fighter.hook+(follow&&before==='straight'?.16:0)-(this.lastAttack==='hook'?.2:0)
  const bias=follow&&before==='body'?(h.highHook||0):0
  const jab=follow&&this.random()<(h.secondJab||0)
  const hookChance=!this.lastAttack&&h.firstHook?h.firstHook:hooks+bias
  const upper=this.level!=='amateur'&&this.attacks>=2&&this.time-this.lastUpper>7300&&
   this.random()<(this.rival==='flint'||this.rival==='atlas'?.23:.13)+(high?.27:0)+
    (this.evades-this.slips>=3?.23:0)+(follow?.07:0)
  const kind=body?'body':upper?'uppercut':!jab&&this.random()<hookChance?'hook':'straight'
  if(kind==='uppercut')this.lastUpper=this.time
  if(body){this.unanswered=0;this.lastBody=this.lastLow=this.time}
  this.attackHand=hand;this.attackKind=kind;this.lastAttack=kind;this.attackSeries++
  this.slipX=0;this.stepBase*=h.short?.19:.38
  const slow=this.winded?1.16:1
  const tempo=this.rival==='vale'?(this.intent>.52?.91:1.14):p.pace
  const floor=this.level==='amateur'?765:this.level==='club'?645:555
  const ms=clamp(rhythm?.duration??this.range(860,1250)*tempo*this.fighter.tempo*this.cfg.pace*slow*(follow?.85-(h.jump||0):1+(h.delay||0))*
   (kind==='body'?1.14:kind==='hook'?1.08:kind==='uppercut'?1.23:1),kind==='uppercut'?floor+230:floor,1630)
  const read=this.motionBeat.plan(this.time,ms,kind==='uppercut'?floor+230:floor,1630,this.intent)
  const loose=this.level==='amateur'&&follow
  this.change('windup',read?.duration??ms,loose||fake&&h.showGap?[false,false]:covers(opposite(hand)))
  this.exert(kind==='hook'?17:13)
  this.emit('windup',{hand,kind,lead:this.lead,duration:this.until-this.start,follow,series:this.attackSeries,afterFeint:fake,readBeat:!!rhythm,readMove:!!read})
 }
 defend(){
  super.defend()
  if(this.done||this.phase!=='recover')return
  const p=this.profile,h=this.habit
  const stepUp=this.pursuit||this.time>.68*this.end&&this.card.you>this.card.them+4
  const chance=this.attackSeries===1?p.chain+(h.doubles||0)+(this.cfg.double-.09)*.7+
    (this.stamina<25?.14:0)+(stepUp?.15:0):this.attackSeries===2?p.triple+(h.third||0)+(stepUp?.1:0):0
  this.follow=!this.winded&&this.random()<chance
  // Every defense leaves a window. A follow-up can still be interrupted.
  this.until=this.time+Math.round(this.follow?this.range(310,540):this.range(690,1100)*this.cfg.pace)
  this.slipX=0
 }
 transition(){
  if(this.phase==='stalk'&&this.time>=this.adaptAt){
   this.adaptAt=Infinity
   this.opponentGuard=this.cover()
   if(this.headRun>=(this.habit.moveAfter||2)&&this.time-this.lastThrow<2100||this.rival==='vex'&&!this.habit.moveAfter){
    const side=this.stepX>0?-1:1
    this.slipX=side*this.range(26,66)
    this.stepX=side*this.profile.step*.58*(this.habit.width||1)
   }
  }
  if(this.time<this.until)return
  if(this.phase==='windup'){this.defend();return}
  if(this.phase==='feint'){
   if(this.random()<.72)this.windup()
   else this.stalk()
   return
  }
  if(this.phase==='stalk'){
   if(this.bait&&!this.winded)this.feint()
   else this.windup()
   return
  }
  if(this.phase==='recover'&&this.follow&&!this.winded){this.windup();return}
  this.stalk()
 }
 summary(){return {...super.summary(),card:{...this.card},rival:this.fighter.id,tactics:this.rival,opening:this.opening}}
}
