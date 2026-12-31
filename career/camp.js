import {paired,Heights} from './pads.js?v=60'
// A practice partner scores a particular piece of ring craft. Every
// punch remains available and follows the normal contact and guard rules.
// None of these targets are active during an actual bout.
export const work={
 open:{label:'Gym bout',goal:'Win on clean hits. Committed shots and counters score double.',units:'marks'},
 balance:{label:'Both hands',goal:'Punch with both hands. The quieter hand sets your score.',units:'each hand',target:17},
 levels:{label:'High and low',goal:'Punch high, then low. Switches count more.',units:'points',target:48},
 double:{label:'Combinations',goal:'Throw in twos. Either hand first.',units:'doubles',target:14},
 move:{label:'Slip inside',goal:'Dodge or block, then punch back. A dodge counts double.',units:'points',target:14},
 middle:{label:'Inside work',goal:'Punch low. Chest and belly. Lower counts more.',units:'points',target:45},
 outside:{label:'Stick and move',goal:'Punch with your other hand up. Hand up counts double.',units:'points',target:46},
 draw:{label:'Draw the lead',goal:'Dodge his punches for two. Block and punch back for one.',units:'points',target:14}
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
  this.heights=new Heights()
  this.repliesOnly=this.focus==='move'||this.focus==='draw'
 }
 apply(type,e){
  if(this.focus==='draw'){
   if(type==='dodge')this.value+=2
   else if(type==='punch'&&e.reply==='block'&&e.decision.counted&&!e.missed)this.value++
   return
  }
  if(type!=='punch'||e.missed||!e.decision.counted)return
  const old=this.previous,foot=e.limb==='foot',low=foot||e.zone!=='head'||this.heights.lower(e.aim.y)
  if(!low)this.heights.saw(e.aim.y)
  this.previous={low,at:e.at,measuredAt:e.measuredAt}
  switch(this.focus){
   case 'balance':
    this.hands[e.hand]++
    this.value=Math.min(this.hands.left,this.hands.right)
    break
   case 'levels':
    this.value+=old&&old.low!==low?2:1
    break
   case 'double':
    if(old&&paired(old,e)){this.value++;this.previous=null}
    break
   case 'move':
    if(e.reply)this.value+=e.reply==='dodge'?2:1
    break
   case 'middle':
    this.value+=low?2:1
    break
   case 'outside':
    this.value+=(foot?e.decision.guard.some(Boolean):e.decision.guard[e.hand==='left'?1:0])?2:1
    break
   default:this.value++
  }
 }
}
export function focusText(focus){
 return Object.hasOwn(work,focus)?work[focus].goal:null
}
