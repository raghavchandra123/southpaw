// Recognise a rehearsed combination from the last few *finished* punches.
// The prediction is made and animated before the next strike. A wrong
// prediction can leave the other side open. Never rewrite a camera contact.
const close=(a,b)=>Math.abs(a.y-b.y)<.16&&Math.abs(a.x-b.x)<.14
const onBeat=(a,b)=>Math.abs(a-b)<Math.min(170,Math.max(70,.16*b))
const mirror=(a,b)=>a.hand===b.hand?b:{...b,x:-b.x,hand:a.hand}

export class RingMemory{
 constructor(level){
  this.level=level
  this.history=[]
  this.next=this.tempo=null
 }
 // A reset in timing, position, or hand breaks this read on that shot.
 sees(aim,hand,at){
  const f=this.next
  return !!(f&&aim&&hand===f.hand&&close(aim,f)&&onBeat(at-f.start,f.gap))
 }
 learn(aim,hand,at){
  const a=this.history
  if(this.level!=='amateur')this.readLow(aim,at)
  this.next=this.tempo=null
  if(!Number.isFinite(aim?.x)||!Number.isFinite(aim?.y)){a.length=0;return}
  const gap=at-a.at(-1)?.at
  if(!(gap>=190&&gap<2350))a.length=0
  a.push({x:aim.x,y:aim.y,hand,at,gap})
  if(a.length>20)a.shift()
  const n=a.length
  // Even without a repeating target, a regular metronome gives away
  // when to send a return. This predicts time only, never a brace.
  if(n>=7){
   const recent=a.slice(-6)
   const period=recent.reduce((d,h)=>d+h.gap,0)/recent.length
   const repeats=hand===a[n-2].hand
   if(period>=370&&period<1650&&recent.every((h,i)=>
    Math.abs(h.gap-period)<.26*period&&(h.hand===a[n-7+i].hand)===repeats)){
    this.tempo={start:at,gap:period,hand:repeats?hand:hand==='left'?'right':'left',repeats}
   }
  }
  for(let length=1;length<=6;length++){
   // Demand several consecutive matches, especially on the first level.
   const needed=Math.max(length+1,this.level==='amateur'?8:this.level==='club'?6:5)
   if(n<length+needed+1)continue
   const same=hand===a[n-length-1].hand
   let matches=0
   for(let i=n-1;i>=n-needed;i--){
    const old=a[i-length],cur=a[i]
    if((cur.hand===old.hand)!==same||!close(cur,mirror(cur,old))||!onBeat(cur.gap,old.gap))break
    matches++
   }
   if(matches<needed)continue
   const {hand:side,gap:wait,x,y}=a[n-length]
   const nextHand=same?side:side==='left'?'right':'left'
   this.next={hand:nextHand,gap:wait,x:same?x:-x,y,start:at,length}
   return this.next
  }
 }
 // Repeated shots down the middle at the ribs invite a visible step.
 // Take the cue exclusively from past targets. Following a moving target
 // still scores, and changing height brings the opponent back across.
 readLow(aim,at){
  const old=this.circle
  let to=0
  const a=this.history
  if(aim?.y>=1&&Number.isFinite(aim.x)&&a.length>=6&&at-a.at(-6).at<9400&&
     at-a.at(-1).at>=190&&at-a.at(-1).at<2350){
   const low=a.slice(-6).filter(h=>h.y>=1)
   if(low.length>=5){
    const x=low.reduce((v,h)=>v+h.x,aim.x)/(low.length+1)
    to=x>0?-.92:.92
    if(old?.to&&at-old.at<1590&&(old.to===to||Math.abs(x)<.28)){
     old.at=at
     return
    }
   }
  }
  if(!to&&(!old?.to||at-old.at>=2100))return
  const from=this.move(at)
  this.circle={at,start:at,from,to}
 }
 // Step into the open lane in the few hundred milliseconds before the
 // anticipated punch. If it never arrives, recover back to the centre.
 returnAt(at,desired){
  const t=this.tempo
  if(!t||at-t.start>t.gap*1.5)return null
  // Place the return a beat behind the expected hand, before it can
  // get back to guard. No last-minute steering after the windup starts.
  const count=Math.max(1,Math.round((at-t.start+desired-140)/t.gap))
  const duration=t.start+count*t.gap+140-at
  if(Math.abs(duration-desired)>510)return null
  const hand=t.repeats||count%2===1?t.hand:t.hand==='left'?'right':'left'
  return {duration,hand}
 }
 move(at){
  const c=this.circle
  if(c&&at-c.at<2100){
   const span=Math.max(345,Math.abs(c.to-c.from)*360)
   const progress=Math.min(1,Math.max(0,(at-c.start-(c.to?180:60))/span))
   const shift=c.from+(c.to-c.from)*progress
   const fade=Math.min(1,(c.at+2100-at)/510)
   if(fade===1&&c.to||progress<1)return shift
   if(c.to)return fade*shift+(1-fade)*this.predict(at)
  }
  return this.predict(at)
 }
 predict(at){
  const f=this.next
  if(!f)return 0
  const distance=at-f.start-f.gap
  if(distance< -475||distance>=300||at-f.start<50)return 0
  const k=distance<0?Math.min(1,(distance+475)/235):Math.min(1,(300-distance)/210)
  return (f.x>0||f.x===0&&f.hand==='right'?-1:1)*k
 }
}
