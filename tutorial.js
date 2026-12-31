import {Spar} from './spar.js?v=60'
import {KickStep} from './kick-lesson.js?v=60'

export const reasons={
 sequence:['Same combination','He’s stepping across your punch. Change the order or delay it.'],
 target:['Same spot','Change levels or wait for an opening.'],
 rhythm:['Same rhythm','Pause for a beat or change the order.'],
 lowSupport:['Little shoulder motion seen','Reset at your cheek. Keep your shoulders and waist in view.'],
 sameHand:['Same hand repeatedly','Switch hands. Keep your waist in frame.'],
 expectsHead:['Rook expected a head shot','Your punch landed for less damage. Aim lower next.']
}
const drills=['Guard','Head','Braced','Change levels','Counter'],KICK=drills.length
const open=[false,false]
const cap=n=>Math.max(0,Math.min(1,n))

function correction(e){
 if(e.missed){
  const cue={High:'Aim a little lower.',Low:'Aim a little higher.',Left:'Aim a little right.',Right:'Aim a little left.'}
  return ['Missed '+(e.contact?.missDirection?.toLowerCase()||'Rook'),cue[e.contact?.missDirection]||'Aim closer to the middle of the ring.']
 }
 if(e.blocked)return ['Caught on the '+(e.contact?.zone||'guard'),'Find the middle between Rook’s gloves.']
 const why=e.decision.weakReasons
 if(why.includes('lowVisibility'))return ['Tracking unclear','Step back so the camera can see both wrists.']
 if(why.includes('rushed'))return ['Too close together','Return to guard, then throw just one punch.']
 if(e.limit==='push')return ['Both hands moved','Keep one fist by your cheek as you throw.']
 if(e.limit&&e.limit!=='reach')return ['Partial view','Face the camera and keep your hands in frame.']
 return ['Light contact','Start at your cheek. Extend one hand comfortably and bring it back.']
}

// The fight clock runs only on tracked frames. Use normal contact, punch,
// guard, defense and counter resolution. Only the opponent's plan is staged.
export class LiveLesson extends Spar{
 constructor(options={}){
  super({...options,seconds:180,level:'amateur'})
  this.passed=[];this.skipped=[];this.samples=[];this.guardNotes=[]
  this.kick=this.kicks?new KickStep(this):null
  this.drills=this.kick?[...drills,'Kick']:drills
  this.begin(0)
 }
 begin(index){
  if(index>=this.drills.length){this.finish(this.skipped.length?'practice':'complete');return}
  this.samples=[];this.freeHand=null
  this.index=index;this.since=this.time;this.holding=null;this.returning=false
  this.success=null;this.note=null;this.nextAttack=this.time+2850
  this.resetOpponent()
  this.emit('lesson',{stage:index+1,name:this.drills[index]})
 }
 tire(){}
 resetOpponent(){
  this.change('stalk',this.end-this.time+1,open)
  this.counterUntil=0;this.fromDodge=false
  this.stamina=this.opponentStamina=100
  this.sameTarget=this.repeatedPairs=this.readLoad=this.unseenRun=0
  this.lastTarget=this.previousTarget=null
 }
 skip(){
  if(this.done)return
  if(!this.success){
   if(this.index!==KICK)this.skipped.push(drills[this.index])
   this.emit('lessonSkip',{stage:this.index+1})
  }
  this.begin(this.index+1)
 }
 resume(){
  super.resume()
  this.holding=null;this.samples=[]
  if(this.index===4&&!this.success){this.resetOpponent();this.nextAttack=this.time+1900}
 }
 // Require sustained, visible low knuckles and wrist on the non-punching
 // side. An occluded hand or a dropped tracking frame is not a form fault.
 observe(frame,pose){
  const {p,t}=frame
  if(!pose.ready||!pose.valid||!p){this.samples=[];return}
  this.samples=this.samples.filter(s=>t>s.t&&t-s.t<370)
  const low=[0,1].map(i=>{
   if(pose.guard?.[i])return false
   const points=[p[0],p[11+i],p[15+i],p[19+i]]
   if(!points.every(q=>q?.[3]>.76&&q[0]>.01&&q[0]<.99&&q[1]>.01&&q[1]<.99))return false
   const [nose,shoulder,wrist,fingers]=points.map(q=>q[1])
   const height=shoulder-nose
   return height>.045&&wrist>shoulder+.34*height&&fingers>shoulder+.1*height
  })
  this.samples.push({t,low})
 }
 lowHand(shot){
  const i=shot.hand==='right'?0:1
  const samples=this.samples.filter(s=>s.t<=shot.measuredAt&&shot.measuredAt-s.t<155)
  if(samples.length<3||shot.measuredAt-samples.at(-1).t>60||
    samples.at(-1).t-samples[0].t<74||!samples.every(s=>s.low[i]))return null
  const hand=i?'right':'left'
  this.guardNotes.push({number:shot.number,hand})
  this.emit('lessonGuard',{number:shot.number,hand,stage:this.index+1})
  return hand
 }
 // This is an announced practice defense. No fake punches are added to
 // the history. A lower contact still has to hit the actual moving torso.
 patternReason(zone){
  if((this.index===2||this.index===3)&&zone==='head')return 'expectsHead'
  return super.patternReason(zone)
 }
 feedback(title,hint){
  this.note={title,hint,until:this.time+2100}
  this.emit('lessonFeedback',{stage:this.index+1,title,hint})
 }
 pass(title,hint,delay=1550){
  this.resetOpponent()
  this.passed.push(this.drills[this.index])
  this.success={title,hint,until:this.time+delay}
  this.emit('lessonPass',{stage:this.index+1,title,hint})
 }
 motion(e){
  const start=this.events.length
  super.motion(e)
  if(this.done||this.success||e?.type!=='strike')return
  const shot=this.events[start]
  if(shot?.type!=='punch')return
  if(shot.limb==='foot'){this.kicked(shot);return}
  this.holding=null
  if(this.index===0||this.returning||this.index===KICK)return
  if(shot.missed||shot.blocked||shot.weak){this.feedback(...correction(shot));return}
  if(shot.braced){
   if(this.index===2&&shot.braceReason==='expectsHead'){
    this.pass('Braced · head hit','Rook expected it and took less damage. Switch to his torso.',2950)
   }else{
    this.feedback('Braced · '+reasons[shot.braceReason][0],reasons[shot.braceReason][1])
   }
   return
  }
  if(this.index===4){
   if(shot.counter)this.pass('Counter landed','You caught the opening after your defense.',1900)
   else this.feedback('Outside the opening','Defend first. Punch as soon as the ring turns green.')
   return
  }
  if(this.index===3){
   if(shot.zone==='body'||shot.zone==='chest'){
    const hand=this.lowHand(shot)
    this.pass('Clean '+shot.zone+' hit',hand?'You beat the brace. Keep your '+hand+' fist by your cheek.':'Changing levels beat the high brace. Now defend and reply.',2450)
   }
   else this.feedback('Too high','Aim between the gloves, below the chin.')
   return
  }
  if(shot.zone!=='head'){this.feedback('Landed on the '+shot.zone,'Aim at eye level for the head.');return}
  if(this.index===1){this.freeHand=this.lowHand(shot);this.returning=true;this.note=null;this.since=this.time}
 }
 // Kicks belong to the last step. Before that they pass without a word, unless one is the counter.
 kicked(shot){
  if(this.index===4&&shot.counter)this.pass('Counter landed','You caught the opening after your defense.',1900)
  if(this.index===KICK){this.kick.landed++;this.kickOver()}
 }
 kickOver(){
  if(!this.kick.over())return
  if(this.kick.landed)this.pass('Good','',1200)
  else this.begin(this.index+1)
 }
 readDefense(pose){
  this.kick?.see(pose)
  super.readDefense(pose)
 }
 transition(){
  if(this.done)return
  // No KO or attrition during practice. Never feed these stats to best scores.
  // A miss or a rushed repeat shortens stalking in a fight. Do not
  // leave an expired phase behind while waiting for the next rep.
  if(this.phase==='stalk')this.until=this.end+1
  this.hp=this.maxhp;this.lives=this.maxLives
  if(this.success){
   if(this.time>=this.success.until)this.begin(this.index+1)
   return
  }
  if(this.index===0||this.returning){
   if(!this.guard.every(Boolean)||this.time-this.lastThrow<185)this.holding=null
   else this.holding??=this.time
   if(this.holding!=null&&this.time-this.holding>=this.holdDuration){
    if(this.returning)this.pass('Hit and recovered',this.freeHand?'Your '+this.freeHand+' hand was low. Keep it by your cheek on the next shot.':'Next, try the same shot against a prepared Rook.',2250)
    else this.pass('Guard set','Both fists are in view. Keep your free hand up.')
   }
   return
  }
  if(this.index===KICK){this.kickOver();return}
  if(this.index!==4)return
  if(this.phase==='windup'){
   if(this.time<this.until)return
   this.defend()
   this.note=null
   // Leave enough time for the final capture to arrive before retrying.
   this.until=Math.max(this.until,this.counterUntil+430)
   if(!this.bonus)this.feedback('Rook got through','Keep both hands up until his punch lands.')
   return
  }
  if(this.phase!=='stalk'){
   if(this.time<this.until)return
   if(this.phase==='stagger')this.feedback('You interrupted Rook','This time wait for the block, then punch.')
   else if(this.counterUntil>0)this.feedback('Opening closed','Punch as soon as you block or slip.')
   this.resetOpponent();this.nextAttack=this.time+2300
  }
  if(this.time>=this.nextAttack){
   this.attackHand=this.attacks%2?'right':'left';this.attackKind='straight'
   this.note=null
   this.change('windup',1150,this.attackHand==='left'?[false,true]:[true,false])
   this.emit('windup',{hand:this.attackHand,kind:'straight',duration:1150,follow:false})
  }
 }
 get holdDuration(){return this.returning?260:650}
 view(){
  const base={stage:this.index+1,total:this.drills.length,name:this.drills[this.index],progress:0,tone:'ready'}
  if(this.success)return {...base,...this.success,progress:1,tone:'good'}
  if(this.index===0||this.returning){
   const both=this.guard.every(Boolean)
   const side=this.guard[0]?'right':this.guard[1]?'left':''
   const title=both?'Hold your guard':this.returning?'Head hit · back to guard':side?'Raise your '+side+' hand':'Fists by your cheeks'
   return {...base,title,hint:both?'Keep both hand indicators green.':this.time-this.since>6000?'Face the camera. Keep both wrists visible beside your face.':'Bring both fists up until L and R turn green.',
    progress:this.holding==null?0:cap((this.time-this.holding)/this.holdDuration)}
  }
  if(this.index===KICK)return {...base,...this.kick.view}
  if(this.index===4){
   if(this.bonus)return {...base,title:'Counter now',hint:(this.fromDodge?'Dodge':'Block')+' worked. Land one punch anywhere.',tone:'good',target:'head',progress:cap((this.counterUntil-this.time)/(this.fromDodge?1160:840))}
   if(this.phase==='windup')return {...base,title:this.progress>.51?'Block or slip now':'Hands up',hint:'Hold your guard or move your head sideways as the punch arrives.',tone:'warn',progress:this.progress}
   if(this.note?.until>this.time)return {...base,...this.note,tone:'warn'}
   return {...base,title:'Defend, then punch',hint:'Hold both fists up. When you see green, punch back immediately.'}
  }
  const [title,hint,target]=this.index===1?['One straight to the head','Punch from guard at eye level. Keep the other hand up.','head']:
    this.index===2?['Try the head again','Practice setup · Rook is braced for a high punch.','head']:
    ['Go below the chin','Aim at the chest or body. Keep the same relaxed motion.','chest']
  if(this.note?.until>this.time)return {...base,...this.note,tone:'warn',target}
  const idle=this.time-Math.max(this.since,this.lastThrow)>8500
  return {...base,title,hint:idle?'No new punch seen. Start at your cheek and keep the full arm in frame.':hint,target,tone:this.index===2?'warn':'ready'}
 }
 finish(reason){
  super.finish(reason!=='bell'?reason:this.index===KICK&&!this.skipped.length?'complete':'practice')
 }
 summary(){
  return {...super.summary(),lesson:{passed:[...this.passed],skipped:[...this.skipped],total:drills.length+ +this.passed.includes('Kick'),guardNotes:[...this.guardNotes]}}
 }
}
