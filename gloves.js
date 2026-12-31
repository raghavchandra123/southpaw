// Camera coordinates are unmirrored. Use shoulder widths relative to the
// face so stepping towards the lens doesn't make the hands jump apart.
// Presentation only. Hits and defense still use the original camera samples.
import {sizeOf} from './body-scale.js?v=60'
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const inside=(x,a,b)=>Number.isFinite(x)&&x>a-.04&&x<b+.04
const view=([l,r,t,b]=[0,1,0,1])=>(q,min=.48)=>q?.[3]>=min&&inside(q[0],l,r)&&inside(q[1],t,b)
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const fields=['x','y','elbowX','elbowY','extension']
// A short Wi-Fi pause is no reason to draw his gloves sliding away.
const HELD=90
export class GloveTracker{
 constructor(){this.reset()}
 reset(){
  this.width=null;this.last=null
  this.hands=[null,null];this.trails=[[],[]]
  this.spots=[null,null];this.shown=[null,null];this.shownAt=null
 }
 update(f,at){
  const {p,world,aspect:k,edges}=f,seen=view(edges)
  if(!Number.isFinite(at))return
  if(this.last!=null&&(at-this.last>300||at<this.last))this.reset()
  const gap=clamp(at-this.last,1,100)
  this.last=at
  if(!(k>0)||![0,11,12].every(i=>seen(p?.[i])))return
  const span=Math.hypot(p[11][0]-p[12][0],(p[11][1]-p[12][1])/k)
  if(span<.045*sizeOf(f)&&!this.width)return
  this.width??=span
  this.width+=(clamp(span,.78*this.width,1.3*this.width)-this.width)*(1-Math.exp(-gap/550))
  const X=i=>(p[0][0]-p[i][0])/this.width,Y=i=>(p[i][1]-p[0][1])/k/this.width
  for(let i=0;i<2;i++){
   const s=11+i,e=13+i,h=15+i,j=19+i
   if(!seen(p[h]))continue
   const ex=seen(p[e],.35),finger=seen(p[j],.58)&&Math.hypot(X(j)-X(h),Y(j)-Y(h))<.43
   const x=X(h)+(finger?.55*(X(j)-X(h)):0),y=Y(h)+(finger?.55*(Y(j)-Y(h)):0)
   const elbowX=ex?X(e):X(s),elbowY=ex?Y(e):Y(s)+.55
   const hasDepth=ex&&[s,e,h].every(n=>world?.[n]?.length>=3&&world[n].slice(0,3).every(Number.isFinite))
   const reach=hasDepth?dist(world[s],world[h])/Math.max(.01,dist(world[s],world[e])+dist(world[e],world[h])):0
   // A straight arm pointing at the floor isn't a punch. Combine the bend
   // and elbow lift to bring an outstretched hand towards the opponent.
   const extension=clamp((reach-.73)/.22)*clamp((.78-elbowY+Y(h))/.57)*clamp((1.48-y)/.65)
   const next={x:clamp(x,-1.55,1.55),y:clamp(y,-1.15,2.4),elbowX,elbowY,elbowSeen:ex,extension,at}
   const prev=this.hands[i],spot=this.spots[i]=Object.fromEntries(fields.map(key=>[key,next[key]]))
   spot.ease=28
   if(prev&&at-prev.at<140){
    const delta=Math.hypot(next.x-prev.x,next.y-prev.y)
    if(delta>.14)spot.ease=10
    const a=1-Math.exp(-Math.max(8,at-prev.at)/(delta>.14?13:35))
    for(const key of fields)next[key]=prev[key]+(next[key]-prev[key])*a
   }
   this.hands[i]=next
   const path=this.trails[i]
   path.push({x:next.x,y:next.y,at})
   while(path.length>10||at-path[0].at>190)path.shift()
  }
 }
 read(at,held=0){
  return this.hands.map(h=>!h||at-h.at>=240+held?null:{...h,weight:clamp((240+held-at+h.at)/145)})
 }
 // For drawing only. Glide to the last seen place on every screen refresh
 // instead of jumping most of the way whenever a camera picture arrives.
 show(at,t){
  const gap=clamp(t-(this.shownAt??t),0,100)
  this.shownAt=t
  return this.shown=this.read(at,HELD).map((h,i)=>{
   const from=this.shown[i],to=this.spots[i]
   if(!h||!from)return h
   const a=1-Math.exp(-gap/to.ease)
   for(const key of fields)h[key]=from[key]+(to[key]-from[key])*a
   return h
  })
 }
}

// Convert the camera mirror into the player's perspective. Reserve the
// middle for the opponent until the player reaches out. Permit a cross.
export function glovePosition(h,side,w){
 const fit=Math.min(1,w/1350),extent=h.extension
 const spread=side*h.x
 // Open a clear view between a normal guard, then take the spread
 // away as a glove crosses the nose. A fixed offset strands both hands
 // on their starting sides even after the wrists have crossed.
 const space=clamp((spread+.05)/.29)
 const wide=(285*space*(2-space)+spread*315)*fit
 const x=side*clamp(wide*(1-.73*extent)+spread*80*extent*fit,-w*.21,w*.435)
 const y=clamp((517+258*h.y)*(1-extent*.62)+(332+184*h.y)*extent*.62,245,936)
 return {x,y,elbow:clamp(side*h.elbowX*340+300,300,745)*fit*side,
  rot:clamp((h.x-h.elbowX)*.56-side*.15,-.78,.78),scale:Math.min(1,w/945)*(.96-.20*extent)}
}

// A closed shell occupies the centre line. Covering the ribs takes a
// lowered glove with a tucked elbow on that side and the other fist up.
// Coordinates use the same shoulder-normalised positions as the live view.
export function coverage(hands,guard){
 const tight=[0,1].every(i=>{
  const h=hands?.[i]
  return guard?.[i]&&h?.weight>=.85&&h.extension<.38&&
    Math.abs(h.x)<.39&&h.y>-.34&&h.y<.38
 })
 const low=[0,1].map(i=>{
  const s=i?1:-1,h=hands?.[i]
  return !!(guard?.[1-i]&&h?.weight>=.85&&h.elbowSeen&&h.extension<.3&&
   s*h.x>.045&&s*h.x<.59&&h.y>.57&&h.y<1.08&&s*h.elbowX<.77&&
   s*h.elbowX>0&&h.elbowY>1.04&&h.elbowY-h.y>.26)
 })
 return {tight,low}
}
