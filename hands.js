import {sizeOf} from './body-scale.js?v=60'
// Sparring detector. Each arm tracks its own recent motion, irrespective of
// scoring, opponent state, stance, prompts or whether the other hand is up.
const hand=['left','right']
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const norm=(x,y)=>Math.hypot(x,y)
const dist=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]))
const sub=(p,q)=>p.map((v,i)=>v-q[i])
const med=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.5)]
const good=p=>Array.isArray(p)&&p.length>=3&&p.slice(0,3).every(Number.isFinite)
function read(f,calibrated,restore){
 const {p,t,aspect=1,world}=f
 if(!Number.isFinite(t)||!(aspect>0&&aspect<6)||![0,11,12].every(i=>good(p?.[i])&&(p[i][3]??1)>.33))return null
 const xy=i=>[p[i][0],p[i][1]/aspect]
 const nose=xy(0),projected=dist(xy(11),xy(12))
 const small=.025*sizeOf(f)
 const fallback=calibrated&&projected<small&&restore?.()
 const w=fallback?Math.min(fallback,calibrated):projected
 if(w<small||w>.94)return null
 const arms=[0,1].map(i=>{
  const ids=[11+i,13+i,15+i]
  if(!ids.every(j=>good(p[j])))return null
  const vis=Math.min(...ids.map(j=>p[j][3]??1))
  if(vis<.18||p[15+i][1]>1.13||p[15+i][1]<-.3)return null
  const [s,e,h]=ids.map(xy)
  const [a,b,c]=ids.map(j=>ids.every(k=>good(world?.[k]))?world[j].slice(0,3):[...xy(j),.6*p[j][2]])
  const reach=dist(a,c)/Math.max(.00001,dist(a,b)+dist(b,c))
  return {vis,wrist:sub(h,s),elbow:sub(e,s),cheek:sub(h,nose),depth:p[11+i][2]-p[15+i][2],reach}
 })
 const leg=[0,1].map(i=>{
  const hip=p[23+i],knee=p[25+i]
  if(!good(hip)||!good(knee)||knee[1]>1.12||Math.min(hip[3]??1,knee[3]??1)<.44)return Infinity
  return (knee[1]-hip[1])/aspect
 })
 return {t,w,nose,arms,aspect,knee:Math.min(...leg),slope:Math.abs(xy(11)[1]-xy(12)[1]),span:xy(11)[0]-xy(12)[0]}
}
// A rolling median resists a bad frame, a brief turn or one arm in flight.
// Prefer guard samples independently per side. If an arm hasn't appeared
// yet, estimate its resting position so the visible side can still play.
function reference(fs){
 const w=med(fs.map(f=>f.w))
 const stable=fs.filter(f=>f.w>.58*w&&f.w<1.48*w)
 const nose=[0,1].map(k=>med(stable.map(f=>f.nose[k])))
 const arms=hand.map((_,i)=>{
  const visible=stable.map(f=>f.arms[i]).filter(a=>a&&a.vis>.35)
  const near=visible.filter(a=>Math.abs(a.cheek[0])<1.1*w&&a.cheek[1]<.95*w&&a.cheek[1]>-.60*w)
  const samples=near.length>=2?near:visible
  if(samples.length<2)return {wrist:[(i?1:-1)*w*.2,-.1*w],elbow:[(i?-1:1)*w*.25,w*.78],cheekY:.35,depth:w,reach:.55}
  const m=fn=>med(samples.map(fn))
  return {wrist:[0,1].map(k=>m(a=>a.wrist[k])),elbow:[0,1].map(k=>m(a=>a.elbow[k])),
   cheekY:m(a=>a.cheek[1]/w),reach:m(a=>a.reach),depth:m(a=>a.depth)}
 })
 return {w,nose,arms}
}
function state(f,i,b){
 const a=f.arms[i];if(!a)return null
 const base=b.arms[i],w=b.w
 const x=a.wrist[0]/w,y=a.wrist[1]/w,ex=a.elbow[0]/w,ey=a.elbow[1]/w
 const cx=a.cheek[0]/w,cy=a.cheek[1]/w
 const lift=base.elbow[1]/w-ey,dev=dist(a.wrist,base.wrist)/w
 const axial=lift>.35&&a.reach>.75
 const guard=!axial&&Math.abs(cx)<.86&&cy<clamp(base.cheekY+.37,.60,.94)&&cy>-.62&&dev<.85
 const shield=Math.abs(cx)<.74&&cy<.16&&cy>-.78&&dev<1.1
 return {t:f.t,x,y,ex,ey,cx,cy,lift,dev,guard,shield,crop:w*Math.max(1,f.aspect),sign:i?1:-1,tilt:f.slope/w,vis:a.vis,r:a.reach,z:a.depth/w,span:f.span/w,
  home:Math.abs(cx)<.92&&cy<1.15&&cy>-.55&&dev<.56&&lift<.34}
}
// Recent displacement and elbow motion, normalized in shoulder widths.
// Depth often moves together for the two fists, so it only corroborates motion.
function motion(a,trail,cover,elapsed){
 if(!a||trail.length<1)return null
 let best=null
 for(const p of trail){
  const dt=a.t-p.t
  if(dt<16||dt>225)continue
  const dx=a.x-p.x,dy=a.y-p.y,up=p.ey-a.ey,side=Math.abs(a.ex-p.ex)
  const travel=norm(dx,dy),elbow=norm(side,up),open=a.r-p.r
  const speed=(travel+.55*elbow)*1000/Math.max(65,dt)
  // A foreshortened jab can send the wrist straight towards the lens.
  // The pose model may even swap the shoulders briefly. Count this only
  // if the elbow also cuts sideways and the hand stays in striking range.
  const turn=(a.span<0&&p.span>0||a.span>.16&&p.span>.6&&p.span-a.span>.32)&&side>.32&&a.cy<1.07
  const drive=side>.58&&a.ey<.55&&up>.12&&a.y<.33&&a.cy<.87
  const snap=(turn||drive)&&(travel>.19||side>.52)
  // Fast punches toward the lens may keep the forearm bent throughout.
  // Follow the coupled upward impulse of wrist and elbow from recent rest.
  const rise=-dy
  const repeat=elapsed<440&&up>-.05&&side>.62&&a.ey<.62&&a.cy<.33&&Math.abs(dx)>.32
  const rising=a.vis>.88&&a.cy<.35&&a.ey<.45&&rise>.36&&up>.09&&elbow>.18&&speed>3.6&&dt<185
  const clear=a.vis>.94&&p.vis>.96&&dt<190&&a.cy<.55&&a.ey<.79&&
   (up>.31&&rise>.34||up>.39&&rise>.12&&a.ey<.70)
  const burst=!cover&&(rising||clear||dt<184&&a.vis>.89&&(repeat||
   rise>.34&&up>.54&&a.cy<.55&&a.ey<.79||
   rise>1.08&&a.cy<.84&&a.ey<1.2&&a.y<.04&&a.z-p.z>1.35||
   up>.35&&a.ey<.39&&a.cy<.49&&rise>.1||
   up>.45&&Math.abs(dx)>.33&&a.cy<.76&&a.ey<.71))
  // At close range the wrist can move directly over the elbow.
  const forearm=norm(a.x-a.ex,a.y-a.ey)
  const fold=norm(p.x-p.ex,p.y-p.ey)-forearm
  const straightOn=a.cy<1.27&&a.ey<.91&&travel>.27&&speed>1.87&&
   (fold>.32&&forearm<.54&&up>.11||
    a.x*a.sign>.4&&dx*a.sign>.21&&up>.02)
  const compact=a.crop>.42&&!cover&&a.vis>.74&&(
   a.cy<1.23&&a.ey<.61&&travel>.46&&elbow>.12&&speed>3.75&&
   (fold>.35&&up>.09||Math.abs(dx)>.29&&up>-.07||rise>.57&&open>.16)||
   straightOn)
  // Follow a low body shot from the hip toward the opposite shoulder.
  const shovel=p.cy>1.8&&a.cy>.78&&a.cy<1.8&&rise>.42&&dx*a.sign>.68&&a.vis>.58
  const sweep=a.vis>.71&&a.ey<.78&&a.cy<.71&&
   travel>.5&&elbow>.33&&speed>6&&up>.25
  // Lower the speed threshold for controlled shots from a stable guard.
  const short=a.vis>.9&&p.vis>.94&&a.lift>.36&&p.dev<.22&&p.cy<.54&&p.home&&a.cy<.7&&a.ey<.45&&
   (travel>.30&&up>.32||up>.40&&a.r>.74)
  const low=p.cy<.73&&p.dev<.48&&dy>.24&&a.y>.12&&a.ey<.82&&travel>.49&&up>.08&&elbow>.23&&a.r>.79&&a.vis>.84&&a.cy<1.23
  const impulse=shovel||compact||burst||sweep||snap
  const deliberate=speed>2.35&&(short||low)
  const aligned=travel<.25&&up>.30&&a.r>.83&&open>.13
  if(!impulse&&!deliberate&&speed<4.19&&!aligned)continue
  const high=short||a.ey<.32&&up>.54&&a.y<.13
  const hook=a.ey<.66&&Math.abs(dx)>.82&&elbow>.24&&a.y<.54
  const axial=up>.2&&a.ey<.63&&(open>.37||a.z-p.z>1.37)&&a.r>.66
  const body=shovel||low||a.y>.12&&a.y<1.13&&a.ey<.82&&travel>.62&&up>.16&&elbow>.24&&a.r>.83&&a.vis>.88&&a.cy<1.23
  if(!(high||axial||hook||body||impulse))continue
  if((!shovel&&a.cy>1.45)||Math.abs(a.cx)>(short||burst||sweep||compact?1.68:1.01)||a.cy< -2)continue
  const power=travel+.72*Math.max(up,.53*elbow)+.22*Math.max(0,open)
  const value=power+.015*Math.min(13,speed)
  if(!best||best.value<value)best={value,speed,p,up,travel,dx,dy,elbow,side,snap,burst,shovel,compact,
   style:body&&!high?'body':hook&&Math.abs(dx)>Math.abs(dy)?'hook':p.y>.36&&dy<-.62?'uppercut':'straight'}
 }
 return best
}
function timing(path,trigger){
 // Preserve all event generation. When a hand visibly leaves and returns
 // home early, end the optional measurement before the torso turns again.
 // A rolled guard can end up away from the original stance. Accept a
 // second guard sample after a clear wrist retreat and elbow drop.
 // This only trims a long tail already observed by the recovery event.
 let leftHome=false,high=Infinity,furthest=0,retreated=false
 for(let i=0;i<path.length-1;i++){
  const a=path[i]
  if(a.t<trigger)continue
  if(!a.home)leftHome=true
  if(a.vis<.6||i&&a.t-path[i-1].t>145){
   high=Infinity;furthest=0;retreated=false
  }else if(!a.guard){
   const d=norm(a.x-path[0].x,a.y-path[0].y)
   high=Math.min(high,a.ey)
   if(d>furthest){furthest=d;retreated=false}
   else if(furthest>.4&&d<.85*furthest)retreated=true
  }
  const next=path[i+1]
  const rolled=path.at(-1).t-a.t>=200&&retreated&&a.ey>high+.15&&
   next.guard&&next.vis>=.6&&next.t-a.t<=100
  if(leftHome&&(a.home||rolled)&&a.guard&&a.t-trigger>=140){
   path=path.slice(0,i+1)
   break
  }
 }
 const rest=path[0]
 const travel=path.map(a=>norm(a.x-rest.x,a.y-rest.y))
 const lift=path.map(a=>Math.max(0,rest.ey-a.ey))
 const wrist=Math.max(...travel)>.5*Math.max(...lift)
 const trace=wrist?travel:lift,peak=Math.max(...trace)
 const crossing=fraction=>{
  const target=peak*fraction
  const j=trace.findIndex(value=>value>=target)
  if(j<1)return [rest.t,0]
  const k=j-1,dt=path[j].t-path[k].t
  return [path[k].t+dt*(target-trace[k])/(trace[j]-trace[k]),j]
 }
 const [start,lo]=crossing(.1),[stop,hi]=crossing(.9)
 const out=path.slice(Math.max(0,lo-1),hi+1)
 const gap=Math.max(0,...out.slice(1).map((s,j)=>s.t-out[j].t))
 return {outMs:Math.max(0,Math.round(stop-start)),samples:out.length,gapMs:Math.round(gap),
  returnMs:Math.max(0,Math.round(path.at(-1).t-stop)),timingSource:wrist?'wrist':'elbow',speedMps:null}
}
export class Hands {
 constructor(){this.reset()}
 reset(){this.base=null;this.cal=[];this.last=null;this.lastGood=null;this.clear()}
 clear(){
  this.sides=hand.map(()=>({path:[],pending:null,last:-Infinity}))
  this.duck=false;this.duckSince=null;this.kick=-Infinity
 }
 update(frame){
  const f=read(frame,this.base?.w,()=>this.turnScale?.(frame)),t=frame.t,events=[]
  const empty=(note,valid=false,progress=0)=>({valid,ready:false,progress,note,guard:[false,false],duck:false,lean:0,events})
  if(!Number.isFinite(t))return empty('Waiting for frames')
  if(this.last!=null&&(t<this.last||t-this.last>280)){this.clear();if(this.base||t<this.last||t-this.last>900)this.cal=[]}
  if(this.lastGood!=null&&(t<this.lastGood||t-this.lastGood>2800))this.reset()
  this.last=t
  if(!f)return empty('Show your head and shoulders')
  if(this.base&&(f.w<this.base.w*.35||f.w>this.base.w*1.93)){
   // Let a brief torso turn pass. A sustained distance change gets a
   // new reference automatically, without asking for another pose.
   if(this.lastGood!=null&&t-this.lastGood<500)return empty('Checking distance')
   this.reset()
   this.last=t
  }
  this.lastGood=t
  if(!this.base){
   if(t!==this.cal.at(-1)?.t)this.cal.push(f)
   const elapsed=t-this.cal[0].t
   if(elapsed<720||this.cal.length<6)return empty('Finding your stance',true,Math.min(.98,elapsed/720))
   const widths=this.cal.map(q=>q.w),w=med(widths)
   const settled=this.cal.filter(q=>Math.abs(q.w-w)<w*.30)
   if(settled.length<this.cal.length*.55&&elapsed<1250)return empty('Finding your stance',true,.98)
   this.base=reference(this.cal);this.cal=[]
  }
  const b=this.base,dy=(f.nose[1]-b.nose[1])/b.w
  const lean=clamp((b.nose[0]-f.nose[0])/(.40*b.w),-1,1)
  if(dy>.31){this.duckSince??=t;if(t-this.duckSince>=25)this.duck=true}
  else if(dy<.20||!this.duck){this.duck=false;this.duckSince=null}
  if(f.knee<.76*b.w)this.kick=t
  const arms=hand.map((_,i)=>state(f,i,b))
  const shield=arms.every(a=>a?.shield)
  const guard=arms.map(a=>shield||!!a?.guard)
  const cover=arms.every((a,i)=>a&&Math.abs(a.cx)<.74&&a.cy<.45&&this.sides[i].path.some(q=>t-q.t<=190&&q.cy-a.cy>.11))
  const moves=arms.map((a,i)=>{
   const trail=this.sides[i].path
   return trail.length&&t-trail.at(-1).t<=240?motion(a,trail,cover,t-this.sides[i].last):null
  })
  // A single glove occluding the face can move both estimated wrists.
  // Emphasise elbow displacement to resolve one impact, and treat a
  // symmetrical rise as a cover. Arms still recover independently.
  // The score for a low body shot can be negative. A missing or
  // recovering arm cannot take precedence over a visible candidate.
  const priority=moves.map((m,i)=>!m||this.sides[i].pending||t-this.sides[i].last<210?-Infinity:
   1.2*m.side+.31*m.up+.4*arms[i].vis-.28*arms[i].ey-.24*arms[i].cy+.04*m.snap+.25*m.burst)
  const paired=moves.every(m=>m&&m.dy<-.24)&&Math.abs(arms[0].cy-arms[1].cy)<.42&&
   !this.sides.some(s=>s.pending)&&Math.abs(priority[0]-priority[1])<.27
  for(let i=0;i<2;i++){
   const a=arms[i],side=this.sides[i],path=side.path
   if(!a)continue
   const last=path.at(-1)
   if(last&&last.t===t)continue
   if(last&&t-last.t>240){side.pending=null;path.length=0}
   while(path.length&&t-path[0].t>300)path.shift()
   const move=moves[i]
   path.push(a)
   if(side.pending){
    const q=side.pending
    q.path.push(a)
    const back=norm(a.x-q.start.x,a.y-q.start.y)+.65*norm(a.ex-q.start.ex,a.ey-q.start.ey)
    q.peak=Math.max(back,q.peak)
    const elapsed=t-side.last
    if(elapsed<100)continue
    if(elapsed>=211&&move?.burst&&move.p.t>=side.last+65&&(move.up>.24||move.side>.64&&Math.abs(move.dx)>.32&&a.ey<.62)){
     events.push({type:'recover',hand:hand[i],style:q.style,...timing(q.path.slice(0,-1),side.last)})
     side.pending=null
    }else if(back<=q.peak*.57||a.home&&elapsed>=210){
     events.push({type:'recover',hand:hand[i],style:q.style,...timing(q.path,side.last)})
     side.pending=null;side.path=path.filter(v=>t-v.t<115&&v.t-side.last>120);continue
    }else{
     if(elapsed>950){side.pending=null;side.path=[a]}
     continue
    }
   }
   if(!move||paired||t-side.last<210)continue
   // During a kick the balancing hand can swing far from the shoulder.
   if(t-this.kick<520&&(a.vis<.96||a.tilt>.24)&&a.ey>-.08)continue
   if(!move.shovel&&move.up<-.1&&move.p.ey<.34&&move.dy>.4)continue
   if(!move.shovel&&!move.burst&&a.tilt>.44&&Math.max(move.up,move.side)<.33)continue
   if(!move.shovel&&!move.compact&&move.dx*a.sign< -.43&&a.x*a.sign< -.4&&a.ey>.3)continue
   if(!move.compact&&t-side.last<390&&move.p.ey<.49&&move.side<.9&&(!move.burst||move.up<.41&&move.dy> -.35))continue
   if(!move.shovel&&!move.compact){
    // Loading and returning with the wrist outside the shoulder, and
    // covers rising toward the forehead, can otherwise register twice.
    if(a.x*a.sign< -.21&&a.ey>.25&&move.dy>-.05&&a.y>.03)continue
    if(a.ey>.58&&move.up<.12&&a.cy>.34&&move.dy>.41)continue
    if((!move.burst||move.dy>-.98)&&a.span>1.15&&a.ey>.43&&a.vis<.92)continue
    if((!move.burst||move.dy>-.98)&&a.r<.83&&a.ey>.34&&a.lift<.31&&move.side<.57&&a.cy>.09)continue
   }
   if(t-side.last<445&&move.p.ey<.15&&move.p.cy<-.28)continue
   const other=arms[1-i]
   if(priority[1-i]>priority[i]||t-this.sides[1-i].last<143)continue
   // Hands rising together from a dropped guard should block, not throw.
   if(!move.shovel&&!move.compact&&!move.snap&&!move.burst&&(shield&&move.up<.77||other&&Math.abs(a.cy-other.cy)<.35&&a.guard&&other.guard&&move.up<.37))continue
   if(!move.shovel&&move.style==='body'&&this.duck&&move.elbow<.4)continue
   const sinceOpposite=t-this.sides[1-i].last
   const turning=!move.snap&&!move.burst&&!move.compact&&!move.shovel
   if(turning&&sinceOpposite<212&&(a.cy>.45||a.vis<.68)&&a.lift<.62)continue
   // During a large turn, the far shoulder can pull the resting arm down.
   if(turning&&sinceOpposite<440&&a.cy>.40&&other?.dev>1&&other.cy<.38&&a.lift<.68)continue
   const q=move
   const flared=Math.abs(a.ex)>.68&&a.ey<.58
   if(flared&&!a.home) q.style='hook'
   const start=q.p
   const pathStart=path.indexOf(start)
   side.last=t
   side.pending={path:path.slice(pathStart),start,peak:q.travel+.65*q.elbow,style:q.style}
   events.push({type:'strike',hand:hand[i],style:q.style,
    strength:clamp(.14+.25*q.value+.043*q.speed,.22,1),confidence:clamp(.28+.25*q.value+.26*a.vis,.2,1),
    outMs:Math.round(t-start.t)})
  }
  for(let i=0;i<2;i++)if(this.sides[i].pending)guard[i]=false
  return {valid:true,ready:true,progress:1,note:guard.every(Boolean)?'Guard up':'Tracking',guard,duck:this.duck,lean,events}
 }
}
