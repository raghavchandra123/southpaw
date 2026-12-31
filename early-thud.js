// A drill has no rival to block or slip a punch, so a fist that has met the pad
// at any picture is sure to land. Its thud starts when the arm is out, not when
// the last picture has settled the score.

// From the picture with the first signal to the arm nine tenths out, against
// how straight the arm already was. Fitted on drill punches.
export const landingMs=reach=>232-207*reach
const power=.65

export class EarlyThud{
 constructor(audio){this.audio=audio;this.hands={}}
 // Called for every picture of an open punch, from its first signal on.
 expect(e,{capture,now}){
  const time=e.timing.triggerMs
  let x=this.hands[e.hand]
  if(x?.time!==time)x=this.hands[e.hand]={time,due:Number.isFinite(capture)?capture+landingMs(e.reach)-this.audio.delay:null}
  if(x.due===null||x.sound||!e.contact||e.contact.zone==='miss')return
  x.at=Math.max(now,x.due)
  x.sound=this.audio.play('hit',power,(x.at-now)/1000)
 }
 // When the thud of this settled punch began, or null if it still needs one.
 settle(e,now){
  const x=this.hands[e.hand]
  if(!x||x.time!==e.timing?.triggerMs)return null
  delete this.hands[e.hand]
  if(!x.sound)return null
  if(x.at<=now)return x.at
  x.sound.stop()
  return null
 }
}
