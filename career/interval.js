import {braceNote} from './form.js?v=60'
import {sizeOf} from '../body-scale.js?v=60'

// No wall clock timers. Pause or hide the game and even an unanswered
// decision is still there when you get back. A scene can overrun recovery.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export function readingMs(line){
 const words=line.text.trim().split(/\s+/).length
 return clamp(1050+words*323+90*(line.text.match(/[.?!]/g)||[]).length,2520,19200)
}
// Leave enough time to read the actual next drill and its corner note.
// Work time never comes out of recovery, even on the shortest setting.
export function briefingMs(task, tip){
 const words=(task+' '+tip).trim().split(/\s+/).length
 return Math.max(5500,750+330*words)
}
export function speakChoices(options, cash){
 return options.map((o,i)=>{
  const amount=o.cost||o.effects?.cash
  const price=o.cost>cash?' Unavailable.':amount&&!o.label.includes('£')?' '+(o.cost?'Costs ':'Pays ')+Math.abs(amount)+' pounds.':''
  return (i?'Right. ':'Left. ')+o.label.replace(/([^.!?])$/,'$1.')+price
 }).join(' ')
}
export class Interval{
 constructor(page,{seconds=0,automatic=true,tail=0}={}){
  this.where=page.where
  this.lines=page.lines
  this.choice=page.choice
  this.answered=page.answered||false
  this.delay=seconds*1000
  this.auto=automatic
  this.tail=tail
  this.elapsed=this.offset=0
  this.index=0
  this.ended=false
  this.paused=false
  this.review=[]
 }
 get line(){return this.lines[this.index]}
 get duration(){return this.line?readingMs(this.line):0}
 get remaining(){return Math.max(0,this.delay-this.elapsed)}
 get asking(){return !this.line&&!!this.choice}
 get ready(){return !this.ended&&!this.line&&!this.choice}
 get phase(){return this.ended?'end':this.line?'text':this.choice?'ask':'ready'}
 next(){
  if(this.ended||this.paused||this.asking)return
  if(this.line){this.review.push(this.line);this.index++;this.offset=0}
  else this.ended=true
 }
 skip(){
  if(this.ended||this.paused||this.asking)return
  if(this.ready){this.next();return}
  this.review.push(...this.lines.slice(this.index))
  this.index=this.lines.length;this.offset=0
 }
 respond(reply){
  if(this.paused||!this.asking)throw Error('No open decision')
  this.choice=null;this.lines=reply;this.offset=0;this.index=0;this.answered=true
 }
 tick(dt,speaking=false){
  if(this.ended||this.paused||!(dt>0)||!Number.isFinite(dt))return
  this.elapsed+=dt;this.offset+=dt
  // A device voice may read quite slowly. Bound a stuck speech engine,
  // but don't cut a longer line off after the same fixed grace period.
  const deadline=Math.max((this.line?this.duration:this.tail)+5500,this.speechUntil||0)
  const talking=speaking&&this.offset<=deadline
  if(this.line&&this.offset>=this.duration&&!talking)this.next()
  if(this.ready&&this.auto&&!this.remaining&&this.offset>=this.tail&&!talking)this.ended=true
 }
}

// The anatomical left wrist is screen-left in the mirror, even if the
// player crosses hands. A player already drinking, wiping their face or
// taking off a headset when the prompt appears must lower both hands first.
export const visible=(v,conf=.57)=>v&&v[3]>=conf&&v[0]>=0&&v[0]<=1&&v[1]>=0&&v[1]<=1
export class HandChoice{
 constructor(){this.reset()}
 reset(){
  this.armed=false;this.rest=null;this.last=this.observed=null;this.stream=null;this.uncertain=0
  this.hold=null;this.side=null;this.progress=0;this.count=0
  this.note='Lower both hands into view'
 }
 update(m,t,allowBoth=false,onlyBoth=false){
  const p=m?.p,a=m?.aspect
  if(!Number.isFinite(t)||!Number.isFinite(a)||a<=0||![0,11,12].every(i=>visible(p?.[i]))||
     ![15,16].every(i=>visible(p[i],.42))){
   this.reset();return null
  }
  const stream=m.streamId??null
  if(this.last!=null&&(t<=this.observed||t-this.last>190||this.stream!==stream))this.reset()
  this.observed=t;this.stream=stream
  const nose=p[0][1],width=Math.hypot((p[11][0]-p[12][0])*a,p[12][1]-p[11][1])
  const size=sizeOf(m)
  if(width<.053*size||nose<.075*size){
   this.reset();this.note='Leave space above your head';return null
  }
  // Keep the threshold just above eye level. A tight projector framing
  // should not force a player to reach past the edge of the image.
  const high=[15,16].map(i=>p[i][1]<nose-Math.min(.17*width,nose*.6))
  // A hand moving across the forehead during a break is not a vote.
  // Hold an individual hand clear of the face to make a selection.
  const aside=i=>{
   const dx=Math.abs(p[15+i][0]-p[0][0])*a
   // Hands resting on the crown and a towel at the hairline can put
   // the wrists above the eyes. Only reject that shape when we can see
   // a raised elbow extending well outside a wrist near the head.
   const elbow=p[13+i],shoulder=p[11+i]
   if(dx<.39*width&&visible(elbow)&&elbow[1]<shoulder[1]&&
      Math.abs(elbow[0]-p[0][0])*a>dx+.43*width&&
      Math.abs(elbow[0]-shoulder[0])*a>.30*width)return false
   const overBrow=nose-p[15+i][1]>Math.min(.34*width,nose*.65)
   return dx>(overBrow?.15:.29)*width
  }
  if(!allowBoth&&high.every(Boolean)){this.reset();return null}
  const low=[15,16].map(i=>p[i][1]>nose+.09*width)
  // Resting both hands together on the head is common between rounds.
  // Keep them apart and clear of the face for a deliberate shortcut.
  const separated=(p[15][0]-p[16][0])*a*Math.sign(p[11][0]-p[12][0])>.35*width
  const two=allowBoth&&high.every(Boolean)&&separated&&aside(0)&&aside(1)
  // With no question on screen, slowly raising one hand before the
  // other must not consume a one-hand answer and disarm the shortcut.
  const side=two?2:onlyBoth?null:high[0]&&low[1]&&aside(0)?0:high[1]&&low[0]&&aside(1)?1:null
  // A wrist hovering near eye level can briefly cross the line as a tired
  // arm shakes. Ignore those samples without adding time or changing sides.
  const near=i=>{
   const rise=nose-p[15+i][1],dx=Math.abs(p[15+i][0]-p[0][0])*a
   return rise>Math.min(.11*width,nose*.55)&&dx>(rise>Math.min(.28*width,nose*.6)?.105:.24)*width
  }
  if(side===null&&this.side!==null&&this.last!==null&&t-this.last<=135&&this.uncertain<2&&
     (this.side===2?separated&&near(0)&&near(1):low[1-this.side]&&near(this.side))){
   this.uncertain++
   return null
  }
  // The wrist is still in view on the same side. Skip one or two
  // borderline confidence samples, without crediting time across the gap.
  if(!visible(p[15])||!visible(p[16])){
   if(this.armed&&this.last!=null&&t-this.last<=135&&this.uncertain<2&&
      (this.side===null||this.side===side)){
    this.uncertain++
   }else this.reset()
   return null
  }
  if(this.uncertain&&this.hold!=null)this.hold+=t-this.last
  this.uncertain=0;this.last=t
  if(low.every(Boolean)){
   this.hold=this.side=null;this.progress=this.count=0
   this.rest??=t
   if(t-this.rest>=170)this.armed=true
   this.note=this.armed?'Ready':'Lower both hands into view'
   return null
  }
  this.rest=null
  if(!this.armed||side===null||side!==this.side){
   this.hold=null;this.side=null;this.progress=this.count=0
   if(!this.armed||side===null)return null
  }
  this.hold??=t;this.side=side;this.count++
  this.progress=clamp((t-this.hold)/(side===2?1350:980),0,1)
  if(this.progress>=1&&this.count>=6){
   this.reset()
   return side
  }
  return null
 }
}

export function cornerAdvice(r){
 if(!r)return ''
 if(r.focus==='draw')return r.won?'Good movement. Keep your eyes on his gloves as you reset.':'Move your head as he punches. Or block, then punch back.'
 if(r.kind==='guard')return (r.moves??r.evades)<r.needMoves?'Block or dodge, then punch straight back.':r.evades>=3?'Good movement. Try replying as soon as you slip.':'A high guard can block a straight. Move your head for the blue body shot.'
 if(r.kind==='pair')return r.won?'You linked both hands. Recover each glove after the shot.':'Left, right. Keep the two close together.'
 if(r.kind==='ladder')return r.won?'Good change of height. Take that variety into the ring.':'Hit one pad, then the other.'
 if(!r.thrown&&!r.kicks)return 'No punches came through. Check that your face, shoulders and both hands are visible.'
 if(r.miss>r.thrown*.38)return r.kind==='pads'?'Watch the centre of the pads. Let the target come to you.':'Most misses went wide of solid contact. Move the target point in a little.'
 if(r.lowGas>r.thrown*.2)return 'You emptied the tank. One breath with your hands up and the big shots come back.'
 if(r.touches>r.thrown*.36)return 'Lots of light touches. Finish each extension and bring your glove home.'
 if(r.braced>=2&&r.braced>=r.landed*.23)return braceNote([r])||'He was set for the shot. Switch hand or height, then change the timing.'
 if(r.kind==='counter'&&!r.won)return 'Start the reply as you slip or block. Keep it short.'
 if(r.blocked>r.thrown*.36)return 'You found the gloves. Try the ribs when both hands go up.'
 if(r.taken>r.guarded)return 'Try keeping the free hand at your cheek through each attack.'
 if(r.counters>=2)return 'You landed '+r.counters+' clean counters. Keep making them lead.'
 if(r.clean>=8&&Math.min(r.body,r.chest,r.head)>0)return 'Clean at three heights. Look for that first opening again.'
 if(r.clean>=7&&Math.min(r.left,r.right)===0)return 'One hand did all the clean work. Try leading with the other.'
 if(r.evades)return 'Good head movement. Look for a reply as you come back up.'
 return r.won?'Solid round. Keep your balance as your hands come back.':'Aim for a clean single first. Add the second shot when you see a gap.'
}
