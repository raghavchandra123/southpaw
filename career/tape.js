import {drawnFrame,paintRing} from '../arena.js?v=48'
import {describeShot} from '../review-round.js?v=48'

const frameSpan=1080,follow=740,hold=660
const toSeconds=at=>(at/1000).toFixed(1)+'s'
const kinds={uppercut:'Uppercut',body:'Body shot',straight:'Straight',hook:'Hook'}
const defend={
 straight:'Slip sideways or cover that side.',
 hook:'Duck under the hook or cover both sides.',
 body:'Slip or tuck your elbow over the ribs.',
 uppercut:'Slip sideways or bring both gloves together.'
}

function classify(e){
 if(e.type==='punch'){
  if(e.weak)return ['light',1]
  if(e.missed)return ['miss',2]
  if(e.blocked)return ['guard',2.5]
  if(e.braced)return ['brace',4]
  if(e.counter)return ['reply',6]
  if(e.guardBreak)return ['break',5]
  return [e.zone,e.decision?.judged===2?3.7:3]
 }
 if(e.type==='hurt')return ['hit',e.kind==='uppercut'||e.kind==='body'?3:1]
 if(e.type==='block')return ['cover',1.5]
 if(e.type==='dodge')return ['move',3.4]
 return null
}

// Breaks are brief. Keep the full explanation in the saved shot review.
const missCue={Left:'Aim a little further right.',Right:'Aim a little further left.',
 High:'Bring the next shot down.',Low:'Bring the next shot up.'}
const braceCue={sequence:'Change the order of your combination.',target:'Try the other side or change height.',
 rhythm:'Wait a beat before throwing again.',lowSupport:'Reset at your cheek. Keep shoulders visible.',
 sameHand:'Lead with the other hand.',expectsHead:'He read the head shot. Aim lower.'}
const lightCue={shortSeries:'Bring your hand home between shots.',shortStroke:'Finish the jab, then bring it back.',
 rushed:'Let that hand return before throwing again.',lowVisibility:'Keep your whole arm in view.',
 lowCommitment:'Extend from guard, then come straight back.',tired:'Let the stamina bar refill.',push:'Keep your other hand at your cheek.',
 reach:'Stay balanced as you extend.',slow:'Aim for a quick, relaxed jab.'}
function clipTip(e,kind){
 if(e.missed)return missCue[e.contact?.missDirection]||'Aim closer to the centre.'
 if(e.blocked)return 'Aim around the glove or under the elbow.'
 if(e.braced)return braceCue[e.braceReason]||'Change your target or timing.'
 if(e.weak)return lightCue[e.decision?.weakReasons?.find(k=>lightCue[k])]||'Reset your guard between punches.'
 if(kind==='pair')return 'Opposite hands, opposite pads, within a second.'
 if(kind==='ladder')return 'Change height between clean hits.'
 if(kind==='bag')return 'Let the bag swing back into range.'
 if(kind==='pads')return 'Keep finding the centre of each pad.'
 if(e.guardBreak)return 'You broke through. Look for the next opening.'
 if(e.counter)return 'Your defence opened that counter.'
 return 'Recover your glove after contact.'
}

export function caption(e,timing,kind='fight'){
 if(e.type==='punch'){
  const info=describeShot({punch:e,timing})
  const mark=kind==='fight'&&info.marks!=null?'  /  '+info.marks+(info.marks===1?' mark':' marks'):''
  const headline='#'+e.number+'   '+info.hand+'   ·   '+info.status+(info.zone?'   ·   '+info.zone:'')+mark
  const time=timing?.estimatedOutMs?'  /  '+info.extension+' extension':''
  const tip=clipTip(e,kind)
  return {label:toSeconds(e.at)+time,headline,tip}
 }
 const stopped=e.type==='block',read=e.type==='dodge'
 const result=read?e.slip?'Slipped':'Ducked':stopped?'Blocked':'Got through'
 const headline=(kinds[e.kind]||'Incoming shot')+'   ·   '+result
 const tip=read?'That movement opened a counter.':stopped?'Your guard caught it. Look for a reply.':defend[e.kind]||'Watch the angle of the incoming glove.'
 return {label:toSeconds(e.at)+'  /  Defence',headline,tip}
}

// A bounded rolling buffer. Keep at most one candidate per type of exchange,
// then take a small set that doesn't repeat the same footage. No video capture,
// extra camera work, recording query or timer in the animation loop.
export class RoundTape{
 constructor(){this.reset()}
 reset(){
  this.recents=[];this.picks=new Map()
  this.last=-Infinity
 }
 gap(){
  this.recents.length=0
  this.last=-Infinity
  for(const c of this.picks.values())c.closed=true
 }
 frame(canvas,state){
  const t=state.t
  if(t-this.last<15)return
  if(t-this.last>180)this.gap()
  const draw=drawnFrame(canvas,state)
  if(!draw)return
  this.last=t
  const a=this.recents
  a.push(draw)
  while(a[0].t<t-frameSpan)a.shift()
  for(const c of this.picks.values()){
   if(!c.closed&&t>c.at&&t<=c.at+follow)c.frames.push(draw)
  }
 }
 record(e,t){
  const info=classify(e)
  if(!info||this.recents.length<4||t-this.last>180)return
  const [key,base]=info
  const old=this.picks.get(key)
  const quality=base+Math.min(.45,(e.damage||0)*.09)
  if(old&&(!old.closed&&old.at+follow>t||old.quality>quality))return
  // Keep the decisive moment, never the raw camera packet.
  this.picks.set(key,{at:t,quality,key,e,frames:this.recents.slice(),closed:false})
 }
 finish(timing,kind){
  const time=new Map(timing.map(r=>[r.number,r]))
  const chosen=[]
  for(const k of [...this.picks.values()].sort((a,b)=>b.quality-a.quality||b.at-a.at)){
   const list=k.frames
   if(list.length<6||list.at(-1).t<k.at+155||chosen.some(c=>Math.abs(c.at-k.at)<frameSpan+follow))continue
   chosen.push({...k,text:caption(k.e,time.get(k.e.number),kind)})
   if(chosen.length>=4)break
  }
  this.reset()
  return chosen.sort((a,b)=>a.at-b.at)
 }
}

export class Replay{
 constructor(canvas,show){this.canvas=canvas;this.show=show;this.clear()}
 clear(){this.list=[];this.active=false;this.current=null;this.previous=null;this.canvas.hidden=true}
 start(items,budget){
  this.clear()
  let elapsed=0
  for(const c of items){
   const start=c.frames[0].t
   const length=(c.frames.at(-1).t-start)*2+hold
   if(elapsed+length>budget)break
   this.list.push({...c,start,length,elapsed})
   elapsed+=length
  }
  if(!this.list.length)return false
  this.elapsed=0;this.active=true;this.canvas.hidden=false
  this.step(0)
  return this.active
 }
 step(dt){
  if(!this.active)return
  this.elapsed+=dt
  const item=this.list.find(c=>this.elapsed<c.elapsed+c.length)
  if(!item){this.clear();return}
  if(this.current!==item){
   this.current=item
   this.show(item.text,this.list.indexOf(item)+1,this.list.length)
  }
  const offset=this.elapsed-item.elapsed
  const contact=(item.at+100-item.start)*2
  const at=item.start+(offset-Math.min(hold,Math.max(0,offset-contact)))/2
  const next=item.frames.findLast(f=>f.t<=at)||item.frames[0]
  if(this.previous===next)return
  this.previous=next
  try{paintRing(this.canvas,next)}catch{
   // A secondary drawing failure must never stall the reveal or the bell.
   this.clear()
  }
 }
}
