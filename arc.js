import {highHook} from './high-hook.js?v=60'
import {uncertain,bodyTurn,folded,stretched,rollCover} from './quiet.js?v=60'
import {least} from './body-scale.js?v=60'
// A side-on jab can emerge from behind the torso with modest wrist
// confidence. Require the elbow to rise toward the fist, and the visible
// forearm to shorten while the wrist stays out beyond its own shoulder.
function opening(history,i,a,b){
 if(!(a.vis>.54&&a.ev>.50&&a.q>.45&&a.dv>.21&&a.burst>.55&&a.reach>.78&&
  a.fore<.32&&a.x>.28&&a.xHead<1.14&&a.yHead>-.18&&a.yHead<.50&&a.shift<.38&&
  a.v<.36&&a.elbow>.32&&b.q<.10&&b.v>.46&&b.vis>.77&&b.ev>.65))return false
 const z=history.at(-1),p=z.arms[i]
 if(!p||p.ez3<.16||p.zf<.17||bodyTurn(history)||stretched(history)||rollCover(history,i,a))return false
 return history.some(r=>{
  const dt=z.t-r.t,q=r.arms[i],w=Math.max(least(.06,z),r.w,z.w)
  return dt>=60&&dt<=205&&q.vis>.4&&q.ev>.38&&q.v-p.v>.21*w&&
   q.forearm-p.forearm>.13*w&&p.reach-q.reach>.045&&p.u>.26*w
 })
}
// A hook may sweep past the camera axis between usable frames. Require
// both the elbow and wrist to cross while the visible shoulder turns.
function crossing(history,i,a,b){
 if(!(a.q>.4&&a.q>2*b.q&&a.vis>.72&&a.ev>.72&&a.speed>5&&a.speed<20&&a.reach>.6))return false
 const z=history.at(-1),p=z.arms[i]
 if(!(p.depth>.55&&p.zf>.45&&p.x<0&&p.u<0))return false
 if(uncertain(history,i,a)||bodyTurn(history)||folded(history,i,a)||stretched(history)||rollCover(history,i,a))return false
 return history.some(r=>{
  const w=r.w,q=r.arms[i],dt=z.t-r.t
  return dt>=65&&dt<=220&&z.w<.75*w&&q.vis>.72&&q.ev>.72&&q.depth<.20&&
   q.x>.10*w&&q.nx>.40*w&&p.nx<-.30*w&&q.u>.28*w&&p.u<-.20*w&&Math.abs(p.ny-q.ny)<.35*w
 })
}
export function raisedHook(history,i,a,b){
 return highHook(history,i,a,b)&&!uncertain(history,i,a)&&!bodyTurn(history)&&
  !folded(history,i,a)&&!stretched(history)&&!rollCover(history,i,a)
}
export function transverse(history,i,a,b){
 if(raisedHook(history,i,a,b))return 'hook'
 if(crossing(history,i,a,b))return 'hook'
 if(opening(history,i,a,b))return 'straight'
 if(!(a.q>.16&&a.q>2*b.q&&a.vis>.68&&a.ev>.52&&a.speed>2.9&&a.speed<18))return
 const z=history.at(-1),p=z.arms[i],h=p.hrough-least(.02,z)
 if(!(h>least(.085,z)&&h<.60&&p.ny>-.25*h&&p.ny<.5*h))return
 const sweep=a.speed<8.5&&a.q<.5&&p.depth>-.3&&a.cover&&a.vis>.92&&a.ev>.9&&p.u>.15*h&&p.v<.10*h&&p.x<-.06*h&&p.zf>.24
 const far=a.shift<.48&&p.depth<-.25&&p.x>.40*h&&p.u>.2*h&&p.v<.19*h&&p.reach>.85
 if(!(sweep||far)||uncertain(history,i,a)||bodyTurn(history)||folded(history,i,a)||stretched(history)||rollCover(history,i,a))return
 for(const row of history){
  if(z.t-row.t<75||z.t-row.t>290)continue
  const q=row.arms[i]
  if(q.vis<.58||q.ev<.40)continue
  const rise=(q.v-p.v)/h,ext=p.reach-q.reach,dx=(p.x-q.x)/h
  if(sweep&&q.v<.10*h&&q.x>.17*h&&dx<-.35&&q.u>.29*h&&p.depth-q.depth>.09&&Math.abs(q.y-p.y)<.10*h)return 'hook'
  if(far&&q.depth<-.25&&q.x>.08*h&&q.v>.23*h&&rise>.14){
   if(a.q>.29&&dx>.18&&ext>.075&&a.speed>4.2&&p.x>.52*h)return 'straight'
   if(p.x-p.u<.28*h&&p.zf>.22&&p.v<.10*h&&(p.u-q.u)>.1*h&&rise>.19&&p.depth-q.depth>.04)return 'hook'
  }
 }
}
