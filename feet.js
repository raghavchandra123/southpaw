import {snapshot} from './map-log.js?v=60'
import {Impacts,landing} from './impact.js?v=60'
import {timely} from './ring-history.js?v=60'
// Kicks between the camera and the round. A kick is known while the foot is still
// on its way, and the picture is late by about as long. So it lands as soon as it
// is known, on the last picture drawn before the foot got there.
const TRAVEL=80,LIVE=250,NEVER=1e6,FOOT_DOWN=200
const LOW=174,ASIDE=26

// Where a foot meets the target. The camera cannot tell how high or how far to the
// side it went, so it is always the body of a boxer, the bag, or the belly shield.
export function kickPoint(map,leg){
 const side=leg==='left'?-1:1,{shield}=map
 if(shield){
  const u=side*.2*shield.rx
  return {x:shield.x+u,y:shield.y,pad:shield.id,anchor:{id:shield.id,u,v:0}}
 }
 if(map.gloves){
  const [g]=map.gloves,{x,y}=map.centers().body
  return {x,y,pad:g.id,anchor:{id:g.id,u:x-g.x,v:y-g.y}}
 }
 const anchor={id:'trunk',u:side*ASIDE,v:LOW},at=map.resolve(anchor)
 return at&&{x:at.x,y:at.y,anchor}
}
export class Feet{
 constructor(){this.impacts=new Impacts();this.clear()}
 clear(){this.due=[];this.leg=null;this.last=null;this.counted=null}
 // Everything the legs did in one camera frame. Times are the camera's own, and
 // capture is when this frame was taken on the clock of this computer.
 hear(legs,{mediaMs,capture,at,playing}){
  const {chamber,events}=legs
  this.leg=chamber&&{...chamber,heard:at,up:mediaMs-chamber.since}
  for(const e of events){
   if(e.type==='kick'&&!this.swapped(e)){
    this.counted=e
    if(playing)this.due.push({e,at,capture:timely(capture,at)?capture:null})
   }
   if(e.type==='settled'&&this.last?.id===e.id)Object.assign(this.last,{height:e.height,aim:e.aim,strength:e.strength})
  }
 }
 // The tracker can swap the legs in mid-air, and then one kick is heard twice. The
 // other foot can only leave the floor once this one is back.
 swapped({leg,at,liftedAt}){
  const c=this.counted
  return !!c&&leg!==c.leg&&at>c.at&&liftedAt<c.at+FOOT_DOWN
 }
 // The kicks waiting to land, as strikes for the round.
 strikes(history,targets){
  return this.due.splice(0).map(({e,at,capture})=>{
   const {leg,type,settled,...rest}=e,known=capture!=null,grant=history.grant
   const arrival=known?Math.min(at,capture+TRAVEL):at,drawn=history.draws.findLast(d=>d.drawAt<=arrival)
   const strike=this.strike(leg,drawn?.map??targets,{drawAt:drawn?.drawAt,sampleCaptureMs:capture,counterBasis:known?'capture':'decision',
    ...(known?{counterWindow:grant?{until:grant.until,elapsedMs:arrival-grant.drawAt,remainingMs:grant.end-(capture-e.measuredAt+e.liftedAt)}:null}:{})})
   return {...rest,...strike}
  })
 }
 strike(hand,map,contact={}){
  const at=map&&kickPoint(map,hand)
  return {type:'strike',limb:'foot',hand,...(at?{contact:{...contact,...at,zone:'body',blocked:false,displayedAt:map.t,geometry:snapshot(map),width:map.width}}:{})}
 }
 // How hard it looks and sounds, against his own recent kicks.
 land(e,t){
  const {x,y,anchor,pad}=e.contact??{},{braced,counter,under,aim,height,strength}=e
  this.force=landing(this.impacts.rate('foot',e.lift?{foot:e.lift.foot,knee:e.lift.knee,speed:e.speed}:null),e)
  this.last={at:t,id:e.id,kick:e.kick,leg:e.hand,x,y,anchor,pad,braced,counter,under,call:e.call??null,aim,height,strength,...this.force}
  return this.force
 }
 // A fresh plain object for every picture, so replays keep what was drawn. Nothing is
 // asked while the clock is stopped.
 view(game,t,playing=true){
  if(!game?.kicks)return null
  const {leg,last}=this,up=leg&&t-leg.heard<LIVE,{at,...hit}=last??{}
  return {leg:up?leg.leg:null,foot:up?leg.foot:0,knee:up?leg.knee:0,up:up?leg.up:0,kicked:!!(up&&leg.kicked),
   age:last?Math.max(0,t-at):NEVER,hit:last?hit:null,call:playing?game.kicks.calls.view(game):null}
 }
}
