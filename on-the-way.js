// A pad or a bag does not move out of the way. A fist that the camera saw on
// it, and read past it a moment later, has hit it on the way. A phone on the
// floor reads the end of a long punch too high, so this is common.
export class OnTheWay{
 constructor(){this.hands={}}
 see({hand,aim,timing,contact}){
  if(contact&&contact.zone!=='miss')this.hands[hand]={time:timing.triggerMs,aim,contact}
 }
 land(e){
  const seen=this.hands[e.hand]
  if(!e.contact||!seen)return e
  delete this.hands[e.hand]
  if(e.contact.zone!=='miss'||seen.time!==e.timing?.triggerMs)return e
  return {...e,aim:seen.aim,contact:{...seen.contact,passed:e.aim}}
 }
}
