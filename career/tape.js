import {contactFrame,focusContact} from './contact.js?v=60'
import {drawnFrame,paintRing} from '../arena.js?v=60'
import {describeShot} from '../review-round.js?v=60'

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
  if(e.limb==='foot')return e.braced?null:['kick',e.counter?6:e.decision?.prepared?4.5:3]
  if(e.missed)return ['miss',2]
  if(e.blocked)return ['guard',2.5]
  if(e.braced)return ['brace',4]
  if(e.weak&&!e.drill)return ['light',1]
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
 rhythm:'Wait a beat before throwing again.',lowSupport:'Keep your torso visible. Reset between shots.',
 sameHand:'Lead with the other hand.',expectsHead:'He read the head shot. Aim lower.'}
const lightCue={spike:'Keep your wrist and elbow in view.',shortSeries:'Bring your hand home between shots.',shortStroke:'Finish the jab, then bring it back.',
 rushed:'Let that hand return before throwing again.',lowVisibility:'Keep your whole arm in view.',
 lowCommitment:'Extend from guard, then come straight back.',tired:'Let the stamina bar refill.',push:'Keep your other hand at your cheek.',
 reach:'Stay balanced as you extend.',slow:'Aim for a quick, relaxed jab.'}
function clipTip(e,kind){
 if(e.limb==='foot')return e.under?'Under his guard. His hands came down after it.':'Punch, then kick. The mix lands hardest.'
 if(e.missed)return missCue[e.contact?.missDirection]||'Aim closer to the centre.'
 if(e.blocked)return e.contact?.zone==='glove'?'Try the gap between his gloves.':'Try the other side of his guard.'
 if(e.braced)return braceCue[e.braceReason]||'He anticipated it. Vary your target or timing.'
 if(e.weak&&!e.drill)return lightCue[e.decision?.weakReasons?.find(k=>lightCue[k])]||'Reset your guard between punches.'
 if(kind==='pair')return 'Left, right. Keep the two close together.'
 if(kind==='ladder')return 'One pad, then the other.'
 if(kind==='bag')return 'Let the bag swing back into range.'
 if(kind==='pads')return 'High pad, low pad. Keep them coming.'
 if(e.guardBreak)return 'You broke through. Look for the next opening.'
 if(e.counter)return 'Your defence opened that counter.'
 return 'Recover your glove after contact.'
}

export function caption(e,timing,kind='fight'){
 if(e.type==='punch'){
  const info=describeShot({punch:e,timing})
  const mark=kind==='fight'&&info.marks!=null?'  /  '+info.marks+(info.marks===1?' mark':' marks'):''
  const headline=(e.limb==='foot'?'Kick':'#'+e.number)+'   '+info.hand+'   ·   '+info.status+(info.zone?'   ·   '+info.zone:'')+mark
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

// Keep the first usable take and a second contender for each type of exchange,
// then take a small set that doesn't repeat the same footage. No video capture,
// extra camera work, recording query or timer in the animation loop.
function clearHeight(e){
 return !!e.mark
}
function usable(c){
 return c.frames.length>=6&&c.frames.at(-1).t>=c.at+155
}
const positive=['reply','break','kick','head','body','chest','move','cover']
const issues=['brace','light','guard','miss']
const issueNames={brace:'Braced',light:'Light',guard:'Blocked',miss:'Miss'}
function cueKey(key,e){
 const topic=key==='brace'?e.braceReason:key==='light'?e.decision?.weakReasons?.find(k=>lightCue[k]):
  key==='guard'?(e.contact?.zone==='glove'?'glove':'arm'):e.contact?.missDirection
 return key+'/'+(topic||'unknown')
}
function selectClips(items,kind,counts){
 const training=['bag','pads','pair','ladder'].includes(kind)
 const defensive=kind==='guard'
 // If the player missed repeatedly, offer an aim correction first.
 const placement=counts.get('miss')>=2?['miss','guard']:['guard','miss']
 const fixes=defensive?['hit',...placement,'brace','light']:training?['miss','light']:[...placement,'brace','light','hit']
 // If bracing or light contact dominates, show that before another miss.
 const n=k=>counts.get(k)||0
 const priority=!training&&!defensive&&['brace','light'].find(k=>n(k)>=3&&issues.every(other=>n(k)>=n(other)))
 if(priority)fixes.unshift(priority)
 const best=defensive?['move','cover',...positive]:positive
 const extra=defensive?['miss','guard','reply']:counts.get('brace')>=2?['brace','move','cover']:['move','hit','brace','cover']
 const choices=items.filter(usable).sort((a,b)=>b.quality-a.quality||b.at-a.at)
 const clips=[]
 const apart=(a,b)=>a.key!==b.key&&Math.abs(a.at-b.at)>=frameSpan+follow
 function take(keys){
  const room=choices.filter(a=>clips.every(b=>apart(a,b)))
  const pairs=keys===fixes?room.filter(c=>fixes.includes(c.key)&&room.some(p=>positive.includes(p.key)&&apart(c,p))):[]
  const candidates=pairs.length?pairs:room
  for(const key of keys){
   const options=candidates.filter(c=>c.key===key)
   if(!options.length)continue
   // Prefer an example that leaves room for a nonoverlapping reply,
   // a different correction and both pad heights, where available.
   const value=c=>{
    const left=new Set(room.filter(a=>apart(a,c)).map(a=>a.key))
    const needs=training?['miss','head','body','chest']:['miss','guard','reply']
    return needs.filter(k=>left.has(k)).length*10+left.size+(training&&clearHeight(c.e)?5:0)
   }
   const pick=options.length>1&&value(options[1])>value(options[0])?options[1]:options[0]
   clips.push(pick);return
  }
 }
 // A short break can show one clear correction and a successful example.
 take(fixes)
 take(best)
 if(!priority&&!training&&clips.length===2&&clips[0].key!=='miss'&&positive.includes(clips[1]?.key)&&clips[1].at<clips[0].at)clips.reverse()
 if(training)take(['body','chest','head'])
 else{take(placement);if(priority&&clips[0]?.key===priority)take(placement);if(clips.length<4)take(extra)}
 while(clips.length<4){
  const pick=choices.find(a=>clips.every(b=>apart(a,b)))
  if(!pick)break
  clips.push(pick)
 }
 return clips
}

export class RoundTape{
 constructor(){this.reset()}
 reset(){
  this.recents=[];this.picks=new Map()
  this.first=new Map();this.counts=new Map()
  this.last=-Infinity
 }
 gap(){
  this.recents.length=0
  this.last=-Infinity
  for(const c of this.picks.values())c.closed=true
 }
 frame(canvas,state){
  const t=state.t
  // A high-refresh draw may be the exact target used for a strike.
  if(t<=this.last)return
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
  if(!info)return
  const [key,base]=info
  this.counts.set(key,(this.counts.get(key)||0)+1)
  if(issues.includes(key)){
   const id=cueKey(key,e)
   this.counts.set(id,(this.counts.get(id)||0)+1)
  }
  if(this.recents.length<4||t-this.last>180)return
  const old=this.picks.get(key)
  const quality=base+Math.min(.45,(e.damage||0)*.09)+(clearHeight(e) ? .6 : 0)
  if(old&&!old.closed&&old.at+follow>t)return
  if(old&&!this.first.has(key)&&usable(old))this.first.set(key,old)
  else if(old&&old.quality>quality&&usable(old))return
  // Keep the decisive moment, never the raw camera packet.
  this.picks.set(key,{at:t,quality,key,e,frames:this.recents.slice(),closed:false})
 }
 finish(timing,kind){return this.review(timing,kind).clips}
 review(timing,kind){
  const time=new Map(timing.map(r=>[r.number,r]))
  const all=[...this.picks.values(),...this.first.values()]
  const describe=c=>({...c,text:caption(c.e,time.get(c.e.number),kind)})
  const clips=selectClips(all,kind,this.counts).map(describe)
  // Player-initiated individual reviews are separate from the automatic reel.
  // They reuse the same frames and can surface issues outside the four cuts.
  const lessons=[]
  for(const key of issues){
   // A hard shot may be a poor example of the player's usual mistake.
   const frequency=c=>this.counts.get(cueKey(key,c.e))||0
   const c=[...clips,...all].filter(c=>c.key===key&&usable(c)).sort((a,b)=>frequency(b)-frequency(a))[0]
   if(!c)continue
   const count=this.counts.get(key)
   lessons.push({label:issueNames[key],count,clip:c.text?c:describe(c)})
  }
  const score=s=>s.clip.key==='brace'&&s.count>=3?Infinity:s.count
  lessons.sort((a,b)=>score(b)-score(a))
  this.reset()
  return {clips,lessons}
 }
}

export class Replay{
 constructor(canvas,show){this.canvas=canvas;this.show=show;this.clear()}
 clear(){this.list=[];this.active=false;this.current=null;this.previous=null;this.focused=false;this.canvas.hidden=true}
 start(items,budget){
  this.clear()
  let elapsed=0
  for(const c of items){
   const start=c.frames[0].t
   const length=(c.frames.at(-1).t-start)*2+hold
   if(elapsed+length>budget)break
   this.list.push({...c,start,length,elapsed,focus:contactFrame(c)})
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
  const contact=((item.focus?.t??(item.at+100))-item.start)*2
  const focused=!!item.focus&&offset>=contact&&offset<contact+hold
  const at=item.start+(offset-Math.min(hold,Math.max(0,offset-contact)))/2
  const next=focused?item.focus:item.frames.findLast(f=>f.t<=at)||item.frames[0]
  if(this.previous===next&&this.focused===focused)return
  this.previous=next;this.focused=focused
  try{
   const map=paintRing(this.canvas,next)
   if(focused)focusContact(this.canvas,map,item.e)
  }catch{
   // A secondary drawing failure must never stall the reveal or the bell.
   this.clear()
  }
 }
}
