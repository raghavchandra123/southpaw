import {paired} from './pads.js?v=60'
// A kick is work in every drill. It counts as the other half of a pair and as a
// change of height, and for a low pad, because nobody can aim a foot at one. One that
// was asked for counts by itself.
export function drillKick(round,shot){
 const {kind,pad,previous:prev}=round,other=prev&&(prev.limb!==shot.limb||prev.hand!==shot.hand)
 const ok=shot.call!=null||(kind==='pair'?other&&paired(prev,shot):kind==='ladder'?!!other:true)
 if(ok)round.progression++
 let made=false
 if(pad){
  pad.low++
  if(!pad.qualified&&round.progression>=round.goal&&pad.high>=pad.needed&&pad.low>=pad.needed)made=pad.qualified=true
 }
 round.previous=kind==='pair'&&ok||!shot.contact?null:shot
 if(kind==='bag')round.velocity=Math.max(-480,Math.min(480,round.velocity+(shot.hand==='left'?1:-1)*260))
 round.emit('training',{value:round.progression,goal:round.goal,kind,credited:!!ok,hand:shot.hand,limb:'foot',zone:shot.zone,made,pending:''})
}
