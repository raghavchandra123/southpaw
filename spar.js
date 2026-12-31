// Free sparring. Movement is recognized outside this module. The fight only
// decides how much a registered strike does against the current defense.
// All time is active camera time in ms. No setTimeouts, wall clock or cue list.
import {Kicks,takeKick} from './kick-rules.js?v=60'
import {LOW,costs,drain,force,heft,opening,price,refreshed,regain,rest,spare,strain,weight} from './stamina.js?v=60'
export const levels = {
  // exposure: 1 leaves a hand open for a moment after its punch, 0 never does.
  // shell: both fists up also cover the ribs for this long after he last
  // punched, slipped or ducked. Standing still behind the guard never does.
  amateur: {pace:1,    damage:4.6, durability:2.68, cover:.10, double:.09, exposure:0, shell:3000},
  club:    {pace:.81,  damage:5.0, durability:3.39, cover:.25, double:.20, exposure:1, shell:0},
  pro:     {pace:.665, damage:6.1, durability:3.96, cover:.36, double:.32, exposure:1, shell:0}
}
const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n))
const decimal=n=>Math.round(n*10)/10
const sides=['left','right']
const opposite=hand=>hand==='left'?'right':'left'
const coverage=hand=>[hand==='left',hand==='right']
const side=hand=>hand==='left'?0:1
const both=[true,true], open=[false,false]
const timing=e=>({outMs:e.outMs,returnMs:e.returnMs,samples:e.samples,gapMs:e.gapMs,timingSource:e.timingSource})
// A camera frame precedes step(), while a drained event can follow a phase
// transition. Record the decision at impact, before changing either balance.
const elapsed=(t,previous)=>Number.isFinite(previous)?t-previous:null
function atImpact(r){
  return {v:1,timeMs:r.time,phase:r.phase,phaseStartMs:r.start,phaseEndMs:r.until,progress:r.progress,
    attackHand:r.phase==='windup'?r.attackHand:null,attackKind:r.phase==='windup'?r.attackKind:null,
    guard:[...r.guard],opponentGuard:[...r.opponentGuard],stamina:r.stamina,opponentStamina:r.opponentStamina,
    health:r.lives,opponentHealth:r.hp,score:r.score,streak:r.streak,combo:r.combo,
    gapMs:elapsed(r.time,r.lastThrow),previousHand:r.lastHand}
}

export class Spar {
  constructor({seconds=90,level='amateur',seed=Date.now(),kicks=false}={}){
    this.kicks=kicks?new Kicks(kicks):null
    this.level=Object.hasOwn(levels,level)?level:'amateur'
    this.cfg=levels[this.level]
    this.seconds=Number.isFinite(+seconds)&&+seconds>0?+seconds:90
    this.time=0;this.end=this.seconds*1000
    this.seed=seed>>>0;this.randState=this.seed
    this.maxhp=Math.max(1,Math.round(this.seconds*this.cfg.durability))
    this.maxLives=Math.max(1,Math.round(this.seconds*1.03))
    this.hp=this.maxhp;this.lives=this.maxLives
    this.score=this.thrown=this.landed=this.blocked=this.attacks=this.defended=this.hitsTaken=0
    this.streak=this.best=this.combo=this.comboBest=this.counters=this.interrupts=this.guardBreaks=0
    this.evades=this.slips=this.staminaHits=0
    this.stamina=this.opponentStamina=100
    this.windedFrom=this.windedUntil=-Infinity
    this.done=false;this.won=false;this.reason=null;this.mistakes={}
    this.events=[];this.clean=[];this.last=[null,null]
    this.missed=this.headHits=this.torsoHits=this.bodyHits=this.lightHits=this.cleanHits=0
    this.shortRun=0;this.readLoad=0;this.loadAt=0;this.unseenRun=0;this.repeats=0;this.lastZone=null;this.readUntil=0;this.fatigueShots=0
    this.lastTarget=this.previousTarget=null;this.sameTarget=this.repeatedPairs=0;this.lastSmash=-Infinity
    this.fromDodge=false
    this.rates=[];this.peakFive=0;this.lastClean=-Infinity
    this.lastThrow=-Infinity;this.lastLanded=-Infinity;this.lastBlock=-Infinity
    this.lastHand=null;this.sideRepeat=0;this.counterUntil=0
    this.alternating=0;this.deflections=0
    this.guard=[true,true];this.duck=false;this.lean=0
    this.centerSince=null;this.lowSince=[null,null]
    this.attackHand='left';this.attackKind='straight'
    this.serial=0;this.attackSeries=0;this.lastInterrupted=-Infinity
    this.opponentGuard=[false,false];this.lastHitBy=null
    this.adaptAt=Infinity;this.pressuredUntil=0
    this.duckAt=this.slipAt=this.turnAt=-Infinity;this.activeAt=0
    this.lastCovered=[-Infinity,-Infinity];this.exposed=[0,0]
    this.pressure=.36
    this.unanswered=0;this.lastBody=-Infinity;this.lastOpen=0
    // Starting in range with either hand usable makes the opening bell live.
    this.change('stalk',this.range(1820,2200),open)
    this.adaptAt=1600
  }
  get remaining(){return Math.max(0,this.end-this.time)}
  get progress(){return clamp((this.time-this.start)/Math.max(1,this.until-this.start))}
  // Read the picture at another moment. The rules only ever see this.time.
  pictured(time,read){
    const now=this.time
    this.time=time
    try{return read()}finally{this.time=now}
  }
  get action(){
    if(this.phase==='windup')return this.attackKind==='body'?'body':this.attackKind==='hook'?'duck':'guard'
    const [l,r]=this.opponentGuard
    return l?(r?'rest':'right'):(r?'left':'open')
  }
  get bonus(){return this.time<this.counterUntil}
  get tireless(){return false}
  get winded(){return this.time<this.windedUntil}
  spend(n){if(!this.tireless)this.stamina=Math.max(0,this.stamina-n)}
  exert(n){if(!this.winded)this.opponentStamina=Math.max(Math.min(this.opponentStamina,spare),this.opponentStamina-n)}
  tire(n){
    if(this.winded)return
    this.opponentStamina=Math.max(0,this.opponentStamina-n*strain(this.time-this.windedUntil))
    if(this.opponentStamina>0)return
    this.windedFrom=this.time;this.windedUntil=this.time+rest[this.level]
    if(this.phase==='stalk'){
      this.adaptAt=Math.min(this.adaptAt,this.time+175)
      this.until=Math.max(this.until,this.time+opening)
    }
    this.emit('winded',{until:this.windedUntil})
  }
  random(){this.randState=(Math.imul(this.randState,1664525)+1013904223)>>>0;return this.randState/4294967296}
  range(a,b){return a+this.random()*(b-a)}
  emit(type,data={}){this.events.push({type,at:Math.round(this.time),step:this.serial,phase:this.phase,action:this.action,...data})}
  drain(){return this.events.splice(0)}
  change(phase,duration,guard){
    this.phase=phase;this.start=this.time;this.until=this.time+Math.round(duration)
    this.serial++;this.adaptAt=Infinity;this.opponentGuard=[...(this.winded?open:guard)]
  }
  cover(){
    // Read past punches only. If the boxer keeps leading with one hand,
    // Rook brings that glove up. The other side is always a valid alternative.
    if(this.time<this.readUntil&&!this.winded)return this.lastZone==='head'?[...both]:coverage(this.lastHand)
    if(this.winded||this.deflections>=2)return [...open]
    if(this.level==='amateur'&&this.random()<.32)return [...open]
    if(this.random()<this.cfg.cover)return [...both]
    if(this.alternating>=3&&this.random()<.72)return coverage(opposite(this.lastHand))
    if(this.lastHand&&this.random()<(this.sideRepeat>1?.84:.54))return coverage(this.lastHand)
    return coverage(sides[+(this.random()<.5)])
  }
  stalk(){
    this.attackSeries=0
    const tempo=this.time<this.pressuredUntil?.70:1
    this.change('stalk',this.range(690,1720)*this.cfg.pace*tempo,this.cover())
    this.adaptAt=this.time+(this.until-this.time)*this.range(.39,.68)
  }
  windup(){
    const follow=this.attackSeries>0
    this.attackSeries++
    const bothHands=this.guard.every(Boolean)
    const hand=follow?opposite(this.attackHand):this.guard[0]!==this.guard[1]
      ?(this.guard[0]?'right':'left'):sides[+(this.random()<.5)]
    // After repeated high blocks with no reply, change the line instead
    // of raising chip damage. Do not change a punch already in flight.
    const high=this.random()<(bothHands?.56:.30)?'hook':'straight'
    const goLow=bothHands&&!follow&&this.unanswered>=3&&this.time-this.lastOpen>=1350&&this.time-this.lastBody>=13500
    const kind=goLow?'body':high
    if(goLow){this.unanswered=0;this.lastBody=this.time}
    this.attackHand=hand;this.attackKind=kind
    const ms=this.cfg.pace*this.range(940,1190)*(kind==='hook'?1.10:kind==='body'?1.08:1)*(follow?.83:1)*(this.winded?1.12:1)
    this.change('windup',ms,coverage(opposite(hand)))
    this.exert(kind==='hook'?17:13)
    this.emit('windup',{hand,kind,duration:this.until-this.start,follow})
  }
  resume(){
    if(this.done)return
    this.kicks?.calls.stop(this)
    this.lastCovered=[-Infinity,-Infinity];this.exposed=[0,0];this.last=[null,null]
    this.duckAt=this.slipAt=this.turnAt=-Infinity;this.duck=false;this.lean=0;this.activeAt=this.time
    this.centerSince=null;this.lowSince=[null,null]
    // A pause never erases an incoming attack or drops a hit from the score.
    if(this.phase==='windup'){
      const duration=this.until-this.start
      this.start=this.time;this.until=this.time+duration
      this.emit('windup',{hand:this.attackHand,kind:this.attackKind,duration,resume:true})
    }
  }
  readDefense(pose){
    if(!pose||pose.valid===false){
      this.guard=[false,false];this.centerSince=null;this.lowSince=[null,null];return
    }
    const tilt=Number.isFinite(pose.lean)?pose.lean:0
    const low=!!pose.duck
    // Track the pose every frame, but one bob cannot grant continuous
    // invulnerability via rapid down/up crossings or alternating lean.
    const crossed=Math.abs(tilt)>.68&&(Math.abs(this.lean)<=.68||Math.sign(tilt)!==Math.sign(this.lean))
    // A punch turns the trunk away from the punching hand. That still
    // counts, but must not make a real dodge just after it wait its turn.
    const turned=crossed&&this.time-this.lastThrow<400&&tilt>0===(this.lastHand==='left')
    if(this.time-Math.max(this.duckAt,this.slipAt)>=920){
      if(low&&!this.duck)this.duckAt=this.time
      else if(turned){if(this.time-this.turnAt>=920)this.turnAt=this.time}
      else if(crossed)this.slipAt=this.time
      this.activeAt=Math.max(this.activeAt,this.duckAt,this.slipAt)
    }
    this.lean=tilt;this.duck=low
    this.guard=[!!pose.guard?.[0],!!pose.guard?.[1]]
    this.centerSince=pose.coverage?.tight&&this.guard.every(Boolean)?this.centerSince??this.time:null
    for(let i=0;i<2;i++)this.lowSince[i]=pose.coverage?.low?.[i]&&this.exposed[i]<=this.time?
      this.lowSince[i]??this.time:null
    if(this.guard.some((up,i)=>!up&&this.time-this.lastCovered[i]>115))this.lastOpen=this.time
    for(let i=0;i<2;i++)if(this.guard[i]&&this.exposed[i]<=this.time)this.lastCovered[i]=this.time
    this.kicks?.see(this,pose)
  }
  award(points){
    const delta=Math.round(points*(1+.08*Math.min(8,this.streak)))
    this.score+=delta
    return delta
  }
  // Both the live hand indicators and the referee use this window,
  // including the short grace period and the reset after throwing.
  blockWindow(){
    const covered=this.lastCovered.map((v,i)=>this.time-v<=115&&this.exposed[i]<=this.time)
    const ribs=this.lowSince.map((v,i)=>v!==null&&this.time-v>=86&&covered[1-i])
    const tight=this.centerSince!==null&&this.time-this.centerSince>=86&&covered.every(Boolean)&&!this.duck
    const shell=this.time-this.activeAt<this.cfg.shell&&covered.every(Boolean)
    const settled=this.time-this.lastThrow>150||!this.cfg.exposure&&this.guard.every(Boolean)
    return {covered,ribs,tight,shell,ready:this.stamina>=9&&settled}
  }
  defend(){
    const kind=this.attackKind,hand=this.attackHand,hook=kind==='hook',i=side(hand)
    this.attacks++
    // A brief recent movement counts even if already returning to centre.
    // Staying off centre permanently cannot defeat every future attack.
    const body=kind==='body',upper=kind==='uppercut'
    // A fresh lateral step or a covered level change meets a low straight.
    // A high shell alone leaves the ribs open, except on easy while he works.
    const duck=!upper&&this.duckAt>=this.start&&this.time-this.duckAt<=580&&(!body||this.guard.some(Boolean))
    const slipAt=Math.max(this.slipAt,this.turnAt)
    const slip=!hook&&slipAt>=this.start&&this.time-slipAt<=580
    const avoided=duck||slip
    const {covered,ribs,tight,shell,ready}=this.blockWindow(),lowCover=ribs[i]
    const heavy=hook||body&&!lowCover
    const shield=upper?tight:body?lowCover||shell:covered[i]&&(covered[1-i]||!hook)
    const block=shield&&ready
    this.unanswered=block&&!avoided&&covered.every(Boolean)?this.unanswered+1:0
    const decision={...atImpact(this),unanswered:this.unanswered,covered,coverAgeMs:this.lastCovered.map(t=>elapsed(this.time,t)),
      exposedForMs:this.exposed.map(t=>Math.max(0,t-this.time)),
      duckAgeMs:elapsed(this.time,this.duckAt),slipAgeMs:elapsed(this.time,slipAt),
      duck,slip,lowCover,shell,idleMs:this.time-this.activeAt,tight,blockEligible:block}
    if(avoided||block){
      this.defended++
      if(avoided)this.evades++
      if(slip)this.slips++
      if(!avoided)this.spend(heavy?10:5)
      this.counterUntil=this.time+(avoided?1160:840)
      this.fromDodge=avoided
      const delta=this.award(avoided?70:20)
      // Hooks and body shots move a planted guard a little. Slipping or ducking
      // avoids this chip damage without locking the boxer into a routine.
      const damage=avoided||!heavy&&!upper?0:Math.min(this.lives,decimal(this.cfg.damage*.15))
      this.lives=decimal(this.lives-damage)
      this.emit(avoided?'dodge':'block',{kind,hand,damage,delta,slip,counter:true,decision})
    }else{
      const partial=covered.some(Boolean)
      const power=(hook?1.22:upper?this.duck?1.35:1.08:1)*(partial?.75:1)*heft(this.opponentStamina)*weight(this.attackSeries)
      const damage=Math.min(this.lives,decimal(this.cfg.damage*power))
      this.hitsTaken++;this.lives=decimal(this.lives-damage)
      this.streak=0;this.combo=0;this.counterUntil=0
      const reason=upper?'Uppercut':body?'Body straight':hook?'Hook':'Straight'
      this.mistakes[reason]=(this.mistakes[reason]||0)+1
      this.emit('hurt',{hand,kind,damage,delta:0,slip:false,counter:false,reason,decision})
    }
    if(this.lives<=0){this.finish('stopped');return}
    this.change('recover',this.range(660,940)*this.cfg.pace*(avoided?1.18:1),open)
  }
  advance(dt,resolve=true){
    const before=this.time
    this.time+=dt
    const earn=Math.max(0,this.time-Math.max(before,this.lastThrow+185))
    const handsUp=this.guard.every(Boolean)
    this.stamina=Math.min(100,this.stamina+earn*(handsUp?.019:.015))
    this.opponentStamina=this.winded?refreshed*(this.time-this.windedFrom)/(this.windedUntil-this.windedFrom):
      Math.min(100,this.opponentStamina+dt*(this.phase==='stalk'?regain.stalk:regain.busy)/this.cfg.pace)
    if(this.time-this.lastLanded>1080)this.combo=0
    if(this.time-this.lastLanded>4100)this.streak=0
    const p=this.progress
    this.pressure=this.phase==='stalk'?.35+p*.35:this.phase==='windup'?.7+.30*p:
      this.phase==='stagger'?.12+.22*p:1-.65*p
    if(this.time>=this.end){this.finish('bell');return}
    if(!resolve)return
    this.transition()
  }
  transition(){
    if(this.phase==='stalk'&&this.time>=this.adaptAt){
      this.opponentGuard=this.cover();this.adaptAt=Infinity
    }
    if(this.time<this.until)return
    if(this.phase==='windup'){this.defend();return}
    if(this.phase==='stalk'){this.windup();return}
    if(this.phase==='recover'&&this.attackSeries<2&&!this.winded&&
      this.random()<this.cfg.double+(this.stamina<27?.24:0)){this.windup();return}
    this.stalk()
  }
  // Recovery influences optional timing data. It never retroactively cancels contact.
  recovery(e,i){
    const shot=this.last[i]
    if(!shot)return
    this.last[i]=null
    if(e.type==='reject')return
    if(e.type!=='recover')return
    const metrics=timing(e)
    Object.assign(shot,metrics)
    this.emit('recovery',{hand:e.hand,number:shot.number,landed:!shot.blocked&&!shot.missed,style:shot.style,...metrics})
  }
  patternReason(zone){
    return this.sameTarget>=5?'target':this.repeatedPairs>=4?'rhythm':null
  }
  motion(e){
    if(e?.limb==='foot'){takeKick(this,e,atImpact(this));return}
    if(this.done||!e||!sides.includes(e.hand))return
    const hand=e.hand,i=side(hand)
    if(e.type==='recover'||e.type==='reject'){this.recovery(e,i);return}
    if(e.type!=='strike')return
    const gap=this.time-this.lastThrow
    const style=e.style||'straight'
    const strength=Number.isFinite(e.strength)?clamp(e.strength):.85
    const aimed=Number.isFinite(e.aim?.x)&&Number.isFinite(e.aim?.y)
    const point=aimed?e.aim:{x:i?.1:-.1,y:style==='body'?1.7:.1}
    const target=point.y<.61?'head':point.y<1.3?'chest':'body'
    const outside=point.y<-.77||point.y>2.39||Math.abs(point.x)>(target==='head'?.49:target==='body'?.67:.78)
    const contact=e.contact
    const missed=contact?contact.zone==='miss':aimed&&outside
    const zone=missed?'miss':contact?.blocked?target:contact?.zone??target
    const body=zone==='body',heavy=style==='hook'||style==='uppercut'
    const commitment=Number.isFinite(e.commitment)?clamp(e.commitment):strength
    const speed=Number.isFinite(e.speed)?clamp(e.speed):.73
    // The projected pace of a fist coming directly at the lens is not a
    // measure of impact. Keep it in the journal, but use the visible stroke
    // and recovery instead when the camera supplies an arm trajectory.
    // Older playbacks and keyboard inputs have no such observations.
    const tracked=Number.isFinite(e.excursion)&&Number.isFinite(e.elbowTravel)&&Number.isFinite(e.reach)
    const support=tracked&&Number.isFinite(e.drive?.score)?clamp(e.drive.score):null
    // An isolated measuring jab still scores. Repeated short, low-travel
    // movements can't turn into power counters just because of a dodge.
    // Require at least two usable samples and agreement across the arm.
    const compact=tracked&&e.visibility>=.45&&e.observations>=2&&e.excursion<.74&&
      e.elbowTravel<.31&&e.reach<.93&&commitment<.53&&(support==null||support<.35)
    this.shortRun=clamp(this.shortRun*Math.exp(-gap/6400)+(compact?1:-1.5),0,4)
    const shortSeries=compact&&this.shortRun>=2.18
    const shortStroke=tracked?shortSeries||e.elbowTravel<.09&&e.excursion<.34:
      Number.isFinite(e.speed)&&(speed<.17||commitment<.56&&speed<.24)
    const lowVisibility=Number.isFinite(e.visibility)&&e.visibility<.45
    const transfer=support==null?1:.32+.68*support
    const lowCommitment=commitment<.35, rushed=gap<155
    // In a fast right-left the returning arm and the opening arm look like a
    // two-handed push to the camera.
    const oneTwo=e.limit==='push'&&this.lastHand&&this.lastHand!==hand&&gap<400
    const limit=oneTwo?undefined:e.limit
    const tapped=!!limit||lowVisibility||shortStroke||lowCommitment
    const tired=!this.tireless&&this.stamina<LOW
    const weak=rushed||tapped
    // Timestamped contacts judge the actual camera sample. A sample
    // before the block cannot use a bonus earned during the pipeline
    // delay. Consumed, cancelled or superseded windows never pay again.
    const window=contact?.counterWindow
    const byCapture=(contact?.mapBasis==='capture'||contact?.counterBasis==='capture')&&window!==undefined
    const eligible=byCapture?!!window&&this.counterUntil>0&&window.until===this.counterUntil&&
      window.elapsedMs>=0&&window.remainingMs>0&&this.time-this.counterUntil<=400:this.bonus
    const liveCounter=eligible&&!weak&&!missed
    const prepared=gap>530||this.guard[1-i]||liveCounter
    const rhythm=!weak&&gap>190&&gap<810&&this.lastHand!==hand
    const attack=this.phase==='windup'
    const predicted=this.lastZone===zone&&gap<1450
    this.repeats=predicted?this.repeats+1:1
    this.lastZone=zone
    // Read the intended spot, even as the opponent's head and gloves move.
    // Short combinations stay effective. Repeated placement or several
    // identical pairs give the defender time to brace. A dodge moves
    // the opponent off balance and preserves the next counter.
    const prev=this.lastTarget
    const repeated=prev&&gap<3200&&Math.abs(prev.x-point.x)<.38&&Math.abs(prev.y-point.y)<.24
    this.sameTarget=missed?0:repeated?this.sameTarget+1:1
    const prior=this.previousTarget
    const repeatedPair=prior&&prev&&gap<2000&&Math.abs(prev.gap-gap)<.14*gap&&
      Math.abs(prior.x-point.x)<.12&&Math.abs(prior.y-point.y)<.14
    this.repeatedPairs=!missed&&repeatedPair?this.repeatedPairs+1:0
    this.previousTarget=prev
    this.lastTarget=missed?null:{x:point.x,y:point.y,gap}
    // Rook can learn a run of arm-only attacks, even if it crosses hands
    // or changes level. Rest gradually reduces that read. A convincing
    // follow-through or a real dodge opens the lane again.
    // A clear shoulder and elbow advance can support a punch when
    // the moving upper body obscures the last bit of arm extension.
    const through=this.level==='amateur'&&support!=null&&Number.isFinite(e.drive?.motion)?
      Math.min(support,clamp((e.drive.motion-.06)/.11),clamp((e.elbowTravel-.34)/.44),
        clamp((commitment-.40)/.34)):0
    const forceful=Math.max(commitment*transfer,through)
    const decay=Math.exp(-Math.max(0,this.time-this.loadAt)/8000)
    let load=this.readLoad*decay
    // Ordinary jabs used to accumulate suspicion even at the maximum
    // shoulder score. Require repeated low support AND low intensity.
    // A varied, well supported shot immediately escapes that penalty.
    const observed=tracked&&Object.hasOwn(e,'drive')&&!rushed&&!tapped
    const lowSupport=support!=null?Math.min(clamp((.55-support)/.25),clamp((.48-forceful)/.12)):0
    this.unseenRun*=decay
    if(observed){
      if(support==null){
        // Missing hips alone are not evidence of arm-only punching.
        // Count consecutive same-hand combinations separately.
        this.unseenRun=this.lastHand===hand?this.unseenRun+.85:0
      }else{
        this.unseenRun=0
        load+=lowSupport-.85*(1-lowSupport)
      }
    }
    this.readLoad=clamp(load,0,5)
    this.loadAt=this.time
    const pressure=support==null?.67*this.unseenRun:this.readLoad
    const predictable=!this.practice&&observed&&pressure>2.05&&(support==null||lowSupport>.5)
    const pattern=this.practice?null:this.patternReason(zone)
    const read=!!pattern||predictable
    const counter=liveCounter&&(!pattern||this.fromDodge||this.level==='amateur')
    const braced=read&&(!counter||predictable&&!this.fromDodge)&&!weak&&!missed
    const braceReason=braced?(pattern||(support==null?'sameHand':'lowSupport')):null
    const coverScale=this.level==='pro'?.20:this.level==='club'?.32:.48
    const learned=1-.86*clamp((pressure-2.05)/1.05)
    const resistance=braced?Math.min(predictable?learned:1,pattern?coverScale:1):1
    const targetedSide=aimed&&Math.abs(point.x)>.19?+(point.x>0):i
    const protectedSide=!this.winded&&(contact?!!contact.blocked:this.opponentGuard[targetedSide]&&!body)
    const exhausted=(this.winded||this.opponentStamina<17)&&!weak&&!missed&&!braced&&commitment*transfer>=.68
    // A hit on a lowered arm remains a block, even when the defender is
    // tired. Only a raised glove can be driven back into the face.
    const raised=!contact||contact.zone==='glove'&&(contact.guard??this.opponentGuard)[side(contact.hand)]&&
      Math.abs(point.x)<=.55&&point.y<.78
    const breakGuard=protectedSide&&raised&&exhausted&&this.time-this.lastSmash>2900
    const blocked=!missed&&protectedSide&&!breakGuard
    // No guaranteed base damage on a partial camera stroke. This also
    // limits chip damage when tracking ends before full extension.
    const intensity=tracked?forceful:(.22+.78*commitment)*(.76+.34*speed)
    const placement=body?.86:zone==='chest'?.80:1
    const power=intensity*(prepared?1:.73)*(rhythm?1.11:1)
    // Glove blocks already absorb light contact. A deliberate cover
    // against a repeated target still reduces chip damage further.
    const cover=blocked&&predictable&&braced?(pattern?coverScale:1):resistance
    const basePower=power*(counter?1.5:1)*(heavy?1.07:1)*placement*cover
    // A scaled bonus for body-backed strikes at amateur. It cannot alter
    // a tap, a miss, a braced shot or guard chip. Cap any single contact.
    const backed=this.level==='amateur'&&support!==null&&!braced&&!weak&&!blocked&&!missed
    // A shoulder moving across the hips is an additional indication
    // of a committed shot. Small movements alone earn no bonus.
    const shift=Number.isFinite(e.drive?.shift)?clamp((e.drive.shift-.05)/.03):0
    const surge=backed?2*Math.max(clamp((intensity-.86)/.1),shift*clamp((intensity-.68)/.19)):0
    const arms=tired?force(this.stamina):1
    const scaled=(backed?Math.min(8.5/3.65,basePower*(1+surge)):basePower)*arms
    // A blocked tap cannot chip a stationary guard to zero. A clean
    // body shot spends the opponent's stamina.
    const damage=missed||weak?0:Math.min(this.hp,decimal((blocked?.32:3.65)*scaled))
    // A tap may also arrive too soon. Retain all active
    // reasons, not just the first one selected for the on-screen message.
    const weakReasons=[limit,lowVisibility&&'lowVisibility',shortSeries?'shortSeries':shortStroke&&(tracked?'shortStroke':'slow'),
      lowCommitment&&'lowCommitment',rushed&&'rushed'].filter(Boolean)
    const decision={...atImpact(this),tracked,compact,inWindow:eligible,shortRun:this.shortRun,transfer,weakReasons,oneTwo:!!oneTwo,prepared,rhythm,liveCounter,
      counterBasis:byCapture?'capture':'decision',counterUntilMs:this.counterUntil,counterFromDodge:eligible&&this.fromDodge,counterMultiplier:counter?1.5:1,
      sameTarget:this.sameTarget,repeatedPairs:this.repeatedPairs,readLoad:this.readLoad,unseenRun:this.unseenRun,predictable,read,resistance,lowSupport,pressure,braceReason:blocked?null:braceReason,
      aimed,target,contactModel:contact?'provided':aimed?'bounds':'default',
      contactGuard:Array.isArray(contact?.guard)?[...contact.guard]:null,
      protectedSide,raised:!!raised,exhausted,breakGuard:!!breakGuard,
      sinceInterruptMs:elapsed(this.time,this.lastInterrupted),
      sinceGuardBreakMs:elapsed(this.time,this.lastSmash),intensity,placement,power,basePower,through,shift,surge,force:arms,scaled}
    this.thrown++
    this.rates=this.rates.filter(t=>this.time-t<5000);this.rates.push(this.time)
    this.peakFive=Math.max(this.peakFive,this.rates.length)
    this.spend(price(this.stamina,(tapped?costs.tap:heavy?costs.heavy:costs.punch)+(gap<185?costs.rushed:0)))
    this.lastThrow=this.time
    this.exposed[i]=this.time+this.cfg.exposure*(missed?315:weak?255:165)
    this.alternating=gap<1220&&this.lastHand&&this.lastHand!==hand?this.alternating+1:0
    this.sideRepeat=this.lastHand===hand?this.sideRepeat+1:1
    this.lastHand=hand
    if(weak||missed||this.repeats>=3||this.sideRepeat>=3||this.stamina<LOW){
      this.pressuredUntil=this.time+2100
      if(this.repeats>=3)this.readUntil=this.time+980
      if(this.phase==='stalk'&&!this.winded){
        this.adaptAt=Math.min(this.adaptAt,this.time+175)
        if(gap<350||missed)this.until=Math.min(this.until,this.time+455)
      }
    }
    const shot={number:this.thrown,hand,style,strength,at:Math.round(this.time),blocked,weak,light:weak,tapped,tired,braced:braced&&!blocked,braceReason:blocked?null:braceReason,counter:counter&&!blocked,damage,zone,missed,
      aim:point,contact,commitment,speed,drive:e.drive??null,projection:e.projection??null,levelChange:e.drop??null,projectedPace:e.projectedPace??null,sampled:e.sampled,excursion:e.excursion,elbowTravel:e.elbowTravel,reach:e.reach,visibility:e.visibility,
      sampleDelay:e.sampleDelay,observations:e.observations,pitch:e.pitch,elbowSpreadMs:e.elbowSpreadMs,timing:e.timing,
      limit,earlyResolution:e.earlyResolution,confidence:e.confidence,measuredAt:e.measuredAt}
    this.last[i]=shot
    this.emit('punch',{...shot,guardBreak:!!breakGuard&&!missed,decision})
    this.hp=decimal(this.hp-damage)
    if(tired)this.fatigueShots++
    if(missed){
      this.missed++;this.combo=0;this.streak=0
      this.emit('miss',{...shot,delta:0})
      return
    }
    if(blocked){
      this.blocked++;this.combo=0;this.lastBlock=this.time;this.deflections++
      const delta=weak?0:this.award(5)
      this.emit('blocked',{...shot,combo:0,delta})
    }else{
      this.landed++;this.lastHitBy=hand;this.deflections=0
      if(zone==='head')this.headHits++
      else if(body)this.bodyHits++
      else this.torsoHits++
      if(counter){this.counterUntil=0;this.counters++}
      if(tired)this.staminaHits++
      if(weak){this.combo=0;this.lightHits++}
      else{
        this.cleanHits++
        this.combo=this.time-this.lastClean<=1080?this.combo+1:1
        this.lastClean=this.time
        if(!braced&&intensity>=.48)this.unanswered=0
        this.comboBest=Math.max(this.comboBest,this.combo)
        this.streak++;this.best=Math.max(this.streak,this.best)
      }
      this.lastLanded=this.time
      const smash=breakGuard
      if(smash){this.guardBreaks++;this.lastSmash=this.time}
      const delta=weak?0:this.award(Math.round(85*scaled)+(smash?30:0))
      Object.assign(shot,{delta,combo:this.combo,guardBreak:smash})
      this.clean.push(shot)
      this.emit('hit',{...shot})
      const interrupt=attack&&!weak&&!braced&&commitment*transfer>.58&&this.progress<.76&&this.progress>.1&&
        this.time-this.lastInterrupted>3100&&prepared&&(!body||exhausted)
      if(interrupt){
        this.interrupts++;this.lastInterrupted=this.time
        this.emit('interrupt',{hand,kind:this.attackKind})
        this.change('stagger',this.range(520,770),open)
      }else if(this.phase==='stalk'){
        if(smash)this.change('stagger',500,open)
        else this.adaptAt=Math.min(this.adaptAt,this.time+this.cfg.pace*this.range(230,420))
      }
    }
    if(!weak)this.tire(transfer*resistance*arms*drain(blocked?'blocked':zone,this.rates.length,this.level))
    if(!this.hp)this.finish('knockout')
  }
  step(dt=0,pose,events=[]){
    if(this.done)return
    // Step across exact impact and phase boundaries even at uneven frame rates.
    const end=Math.min(this.end,this.time+Math.max(0,Number.isFinite(dt)?dt:0))
    while(!this.done&&end-this.until>125){
      this.advance(Math.max(0,this.until-this.time))
    }
    if(this.done)return
    this.advance(end-this.time,false)
    if(this.done)return
    this.readDefense(pose)
    // On a simultaneous exchange the player's shot lands before Rook's.
    for(const event of events)this.motion(event)
    if(!this.done)this.transition()
  }
  finish(reason='retired'){
    if(this.done)return
    this.done=true;this.reason=reason
    const offense=(this.maxhp-this.hp)/this.maxhp
    const danger=(this.maxLives-this.lives)/this.maxLives

    this.won=reason==='knockout'||(reason==='bell'&&this.lives>0&&this.cleanHits>0&&offense>.10&&offense>danger)
    this.emit('end',{reason,won:this.won})
  }
  summary(){
    const {level,seed,seconds,won,reason,score,best,landed,blocked,thrown,attacks,defended,evades,slips,counters,hitsTaken,maxhp,hp,maxLives,lives,clean,mistakes,comboBest,guardBreaks,interrupts,staminaHits}=this
    return {cleanCounters:clean.filter(s=>s.counter&&!s.braced&&!s.weak).length,bracedHits:clean.filter(s=>s.braced).length,missed:this.missed,headHits:this.headHits,bodyHits:this.bodyHits,torsoHits:this.torsoHits,lightHits:this.lightHits,cleanHits:this.cleanHits,peakFive:this.peakFive,fatigueShots:this.fatigueShots,level,seed,seconds,won,reason,score,best,landed,blocked,thrown,attacks,defended,evades,slips,counters,hitsTaken,maxhp,hp,maxLives,lives,clean,mistakes,comboBest,guardBreaks,interrupts,staminaHits,...(this.kicks?{kicks:this.kicks.summary()}:{})}
  }
}
