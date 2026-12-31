import {training} from './equipment.js?v=60'
// When the game asks for a kick, and with which leg. Nobody has to answer. Any
// kick will do, a call that gets none ends without a word, and after several of
// those the game asks less often. It asks only while the camera sees both feet
// and there is room for a leg.
const DRILL=7400,RING=8000,GOLD=5400,FIRST=6000,REST=2400
const SHOWN={bag:3000,shield:3000,opening:2400,reply:2400},LATE=350,AIRBORNE=1200,LOST=400
const slower=[1,1,1.5,2.5,4,6],KEPT=3
const BREATH=650,AFTERMATH=150,PATIENCE=1800,WAITS=3600,EMPTY=30,AFTER=600
const DROP=180,LEFT=450,LIFT=200,OWED=5000
const both=[true,true],other=leg=>leg==='left'?'right':'left'
const ease=n=>{const x=Math.max(0,Math.min(1,n));return x*x*(3-2*x)}
const coming=game=>game.phase==='windup'||game.phase==='feint'
const defending=game=>game.kind==='guard'||game.kind==='counter'||!!game.spar?.repliesOnly
export const golden=({time,end})=>time>=end*(1-1/6)

export class KickCalls{
 // The habit outlives the round: who ignored the last calls, and whose turn it is.
 constructor(habit={ignored:0,leg:'right'}){
  habit.ignored=Math.min(habit.ignored,KEPT)
  this.habit=habit;this.now=null;this.id=0
  this.from=null;this.rested=0;this.owed=0;this.paid=null;this.held=null
 }
 every(game){
  const usual=training.has(game.kind)?DRILL:RING,sway=1+.24*((this.id*.618)%1-.5)
  return (golden(game)?GOLD:usual)*sway*slower[Math.min(this.habit.ignored,slower.length-1)]
 }
 due(game){
  const from=this.from??FIRST-(training.has(game.kind)?DRILL:RING)
  return Math.max(from+this.every(game),this.rested)
 }
 // The right moment: a breath between punches in a drill, right after a stopped
 // punch in a defence round, and otherwise while he waits. For somebody who only
 // punches he waits for a moment when his hands are high of their own accord.
 moment(game){
  const {kind,phase,time}=game,late=time-this.due(game)
  if(training.has(kind))return (time-game.lastThrow>=BREATH&&!(kind==='pair'&&game.previous)||late>PATIENCE)&&(kind==='bag'?'bag':'shield')
  if(game.count||!game.tireless&&game.stamina<EMPTY)return null
  const defend=defending(game)
  if(defend&&phase==='recover'&&!game.follow&&game.bonus&&time-game.start>=AFTERMATH)return 'reply'
  if(phase!=='stalk'||game.bait)return null
  return (late>(defend?WAITS:this.habit.ignored?PATIENCE:0)||game.winded||game.opponentGuard.every(Boolean))&&'opening'
 }
 start(game,as,{leg=other(this.habit.leg),length=SHOWN[as]}={}){
  const {time}=game
  this.habit.leg=leg
  this.now={id:++this.id,leg,as,at:time,until:time+length,length,held:0,reply:as==='reply'?game.counterUntil:null}
  // He lifts both hands, and his body is open. Not for somebody who only punches.
  if(as==='opening'&&!game.winded&&!this.habit.ignored){game.opponentGuard=[...both];game.adaptAt=Infinity}
  this.hold(game,false)
  game.emit('kickCall',{id:this.id,until:Math.round(this.now.until),leg,as})
 }
 // He holds back while a kick is asked. Nobody should be hit on one leg for doing as told.
 hold(game,up){
  if(game.phase==='stalk'&&!game.practice)this.now.held+=this.wait(game,Math.max(this.now.until,up?game.time+300:0))
 }
 wait(game,to){
  const more=Math.max(0,to-game.until)
  game.until+=more;this.owed=Math.min(OWED,this.owed+more)
  return more
 }
 end(game,how){
  const {id,at,as,leg}=this.now,{habit}=this,answered=how==='answered'
  this.now=null;this.from=at;this.rested=game.time+REST;this.paid=game.serial
  if(how==='withdrawn')habit.leg=other(leg)
  else habit.ignored=answered?0:habit.ignored+1
  if(as==='shield')this.held={at,end:game.time}
  game.emit('kickCallEnd',{id,answered})
 }
 // A pause takes the question back. The clock starts again with a count, and nobody
 // should be asked for something that does not count yet.
 stop(game){if(this.now)this.end(game,'withdrawn')}
 // What he waited is made up between later punches, a little at a time.
 repay(game){
  if(this.owed<=0||game.phase!=='stalk'||game.serial===this.paid)return
  this.paid=game.serial
  const left=game.until-game.time,cut=Math.min(this.owed,(defending(game)?.75:.45)*left)
  if(!(cut>0))return
  game.until-=cut;this.owed-=cut
  game.adaptAt=game.time+(game.adaptAt-game.time)*(1-cut/left)
 }
 // A kick has landed. The next one asked is for the other leg.
 answer(game,leg){
  const {now}=this
  this.habit.leg=leg
  if(!now){
   this.habit.ignored=0
   this.from=Math.max(this.from??0,game.time-this.every(game)/2)
   return
  }
  const spare=Math.min(now.held,game.until-game.time-AFTER)
  if(game.phase==='stalk'&&spare>0){game.until-=spare;this.owed=Math.max(0,this.owed-spare)}
  this.end(game,'answered')
 }
 // A kick takes longer than a fist, so the reply stays open while it is asked. A
 // punch may take it as well, because the camera may have missed the kick.
 back(game){return this.now?.reply!=null&&this.now.reply===game.counterUntil}
 watch(game,pose){
  const {time}=game,room=!!pose.legs?.room,up=pose.footUp!=null,{now}=this
  if(!now){
   this.repay(game)
   if(!room||up||game.done||time<this.due(game))return
   const as=this.moment(game)
   if(as&&game.remaining>=SHOWN[as]+1000)this.start(game,as)
   return
  }
  if(!up&&(game.count||coming(game)&&time<now.until)){this.end(game,'withdrawn');return}
  this.hold(game,up)
  this.away=room||up?null:this.away??time
  if(this.away!=null&&time-this.away>LOST)this.end(game,'withdrawn')
  else if(time>now.until+(up?AIRBORNE:LATE))this.end(game,'ignored')
 }
 // Short, because the detector is easier to fool while it expects a kick.
 get asking(){return !!this.now}
 view({time}){
  const c=this.now
  return c&&time<c.until?{id:c.id,leg:c.leg,as:c.as,age:time-c.at,left:(c.until-time)/c.length}:null
 }
 // How far down the pad holder's shield is, from 0 to 1.
 shield({time}){
  const {now,held}=this,down=now?.as==='shield'?ease((time-now.at)/DROP):held?1-ease((time-held.end-LEFT)/LIFT):0
  return down>0?{shield:Math.round(down*1000)/1000}:null
 }
}
