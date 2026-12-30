import {punchGap} from './pads.js?v=49'
// A practice partner scores a particular piece of ring craft. Every
// punch remains available and follows the normal contact and guard rules.
// None of these targets are active during an actual bout.
export const work={
 open:{label:'Gym bout',goal:'Win on clean hits. A counter or committed shot scores two marks. No effect on your fight record.',units:'marks'},
 balance:{label:'Both hands',goal:'Score with both hands. The hand with fewer clean shots sets your total.',units:'each hand',target:6},
 levels:{label:'High and low',goal:'Switch between head and torso. Count each clean change of height.',units:'switches',target:5},
 double:{label:'Combinations',goal:'Land two clean shots within a second. Either hand can lead.',units:'doubles',target:4},
 move:{label:'Slip inside',goal:'Slip or duck an incoming shot. Reply cleanly before the opening closes.',units:'replies',target:2},
 middle:{label:'Inside work',goal:'Score cleanly on the chest or body, under the high guard.',units:'low hits',target:5},
 outside:{label:'Stick and move',goal:'Land a clean head shot behind a raised spare hand.',units:'jabs',target:6},
 draw:{label:'Draw the lead',goal:'Make him miss with a slip or duck, then slip or duck again. Every evasion counts.',units:'evades',target:5}
}
// The first visits teach the idea. Later camps revisit it against
// different partners. Two consecutive sparring rounds have different aims.
const cycle=['open','balance','open','middle','double','open','levels','outside','balance','move',
 'open','middle','levels','double','draw','open','balance','outside','middle','move','double']
export function sparFocus(index){return cycle[index%cycle.length]}
export class SparWork{
 constructor(focus){
  this.focus=Object.hasOwn(work,focus)?focus:'open'
  this.value=0
  this.hands={left:0,right:0};this.previous=null
 }
 apply(type,e){
  if(this.focus==='draw'){
   if(type==='dodge')this.value++
   return
  }
  if(type!=='punch')return
  if(e.missed||e.blocked||e.braced||e.weak){
   if(this.focus==='double')this.previous=null
   return
  }
  const old=this.previous
  this.previous={zone:e.zone,at:e.at,measuredAt:e.measuredAt}
  switch(this.focus){
   case 'balance':
    this.hands[e.hand]++
    this.value=Math.min(this.hands.left,this.hands.right)
    break
   case 'levels':
    if(old&&(old.zone==='head')!==(e.zone==='head'))this.value++
    break
   case 'double':
    if(old&&punchGap(old,e)<=1000.01){this.value++;this.previous=null}
    break
   case 'move':
    if(e.counter&&e.decision.counterFromDodge)this.value++
    break
   case 'middle':
    if(e.zone!=='head')this.value++
    break
   case 'outside':
    if(e.zone==='head'&&e.decision.guard[e.hand==='left'?1:0])this.value++
    break
   default:this.value++
  }
 }
}
export function focusText(focus){
 return Object.hasOwn(work,focus)?work[focus].goal:null
}
