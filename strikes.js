import {idleReach} from './idle-reach.js?v=60'
import {bodyFrame,bodyDrive} from './drive.js?v=60'
import {guardFrame} from './guard-axis.js?v=60'
import {wristRay} from './wrist-ray.js?v=60'
import {turnLimit,turnWidth} from './turn.js?v=60'
import {reviewStyle} from './timing/review-style.js?v=60'
import {fistSample,projected} from './timing/projected.js?v=60'
import {SpeedReview,timingEstimate} from './timing/review.js?v=60'
import {powerLimit,sustained,returnStroke,extendedReach,slowDescent} from './quality.js?v=60'
import {elbowSpread} from './spread.js?v=60'
import {steepness,usableTilt} from './level.js?v=60'
import {sizeOf} from './body-scale.js?v=60'
// Measure the visible path in shoulder widths. Never treat inferred monocular
// depth as a ruler. Each hand has its own launch and recovery state.
const unit=(v,min=0,max=1)=>Math.max(min,Math.min(max,v))
const median=(v,p=.5)=>v.length?v.slice().sort((a,b)=>a-b)[Math.floor((v.length-1)*p)]:0
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const armDist=(a,b)=>dist(a,b)+.48*dist(a.e,b.e)
const xy=(p,i,k)=>({x:p[i][0],y:p[i][1]/k})
function sample(f,normal=.04,allowTurn=false){
 const {t,p,aspect:k=1}=f,size=sizeOf(f),minWidth=normal*size
 if(!p||![0,11,12].every(i=>p[i]?.slice(0,2).every(Number.isFinite))||!Number.isFinite(t)||!(k>0))return
 const l=xy(p,11,k),r=xy(p,12,k),n=xy(p,0,k)
 const mid={x:(l.x+r.x)/2,y:(l.y+r.y)/2},w=dist(l,r)
 const turned=w<minWidth&&allowTurn&&turnWidth(f)
 if(w<minWidth&&!turned||w>1)return
 const width=turned||w
 const tilt=(p[7]&&p[8])?(((p[7][1]+p[8][1])/2-p[0][1])/k)/width:0
 const arms=[0,1].map(i=>{
  if(![13+i,15+i].every(j=>p[j]?.slice(0,2).every(Number.isFinite)))return
  const e=xy(p,13+i,k),h=xy(p,15+i,k),s=i?r:l
  // A weak wrist can still have an agreeing thumb, index and pinky.
  // Preserve the measured wrist score. This backup is feedback only.
  const palm=[17+i,19+i,21+i].every(j=>p[j]?.[3]>.80&&dist(xy(p,j,k),h)<.42*width)
  const backed=palm&&p[13+i]?.[3]>.50&&p[15+i]?.[3]>.33
  const pts=[17+i,19+i].filter(j=>p[j]&&(p[j][3]??1)>.28).map(j=>xy(p,j,k)).filter(q=>dist(q,h)<.45*width)
  for(const a of ['x','y'])if(pts.length)h[a]+=.40*(pts.reduce((u,q)=>u+q[a],0)/pts.length-h[a])
  const world=f.world
  const z=[11+i,13+i,15+i].map(j=>world?.[j]?.slice(0,3)??[p[j][0],p[j][1]/k,p[j][2]??0])
  const D=(a,b)=>Math.hypot(...a.map((v,j)=>v-b[j]))
  const reach=unit(D(z[0],z[2])/Math.max(.01,D(z[0],z[1])+D(z[1],z[2])))
  // Express forward travel as a ratio of shoulder width. This is used
  // only for a bounded perspective correction on extended body shots.
  const depth=[11,12,15+i].every(j=>Number.isFinite(world?.[j]?.[2]))?
   ((world[11][2]+world[12][2])*.5-world[15+i][2])/Math.max(.05,D(world[11],world[12])):0
  return {backed,fist:fistSample(f,i?'right':'left'),wrist:xy(p,15+i,k),depth,aspect:k,x:h.x-s.x,y:h.y-s.y,e:{x:e.x-s.x,y:e.y-s.y},h,el:e,reach,vis:Math.min(p[13+i][3]??1,p[15+i][3]??1)}
 })
 let neutral=null
 if(!turned&&Math.abs(l.y-r.y)<.15*w&&Math.abs(n.x-mid.x)<.23*w&&[0,7,8,11,12,23,24].every(i=>p[i]?.[3]>.50&&f.world?.[i]?.length>=3)){
  const span=dist(xy(p,7,k),xy(p,8,k))
  const axis=[0,1,2].map(j=>f.world[23][j]+f.world[24][j]-f.world[11][j]-f.world[12][j])
  if(span>.01*size&&Math.hypot(...axis)>.1)neutral={yaw:(f.world[11][2]-f.world[12][2])/Math.max(.03,f.world[11][0]-f.world[12][0]),torso:((p[23][1]+p[24][1])/(2*k)-mid.y)/w,ears:-tilt*w/span,slope:axis[2]/Math.hypot(...axis)}
 }
 const hip=[23,24].every(j=>p[j]?.[3]>.55&&Number.isFinite(p[j][1]))?(p[23][1]+p[24][1])/(2*k):null
 return {t,w:width,size,mid,n,arms,neutral,hip,turned,body:bodyFrame(f),guardAxis:guardFrame(f)}
}
// Measure a change in level in shoulder widths. Require agreement between
// the hips, shoulders and face so a nod, a roll or an arm raised across
// the face cannot by itself move the target. Compare with earlier guard,
// before the latest extension could have tilted the shoulder line.
function levelChange(trail,z,w,onset){
 if(z.hip===null)return 0
 const rest=trail.filter(r=>r.hip!==null&&onset-r.t>280&&r.w>.79*w&&r.w<1.21*w&&
   r.arms.every(a=>a?.vis>.5&&a.reach<.78))
 if(rest.length<4||rest.at(-1).t-rest[0].t<135)return 0
 const shoulders=(z.mid.y-median(rest.map(r=>r.mid.y),.30))/w
 if(shoulders<.105)return 0
 const hips=(z.hip-median(rest.map(r=>r.hip),.30))/w
 const head=(z.n.y-median(rest.map(r=>r.n.y),.30))/w
 if(hips<.08||head<.08)return 0
 const agree=unit((.34-Math.abs(hips-shoulders))/.18)
 const bias=unit((Math.min(hips,shoulders)-.135)/.10)
 return unit(.65*shoulders+.35*hips,0,.63)*agree*bias
}
// Keep a punch open until the following picture would come this long after its
// first signal: that is one more picture at 24 a second and three at 60.
const SETTLE=58
const further=(next,first)=>!!next&&next.reach>=first.reach-.065&&(next.visibility>.36||
   first.turned&&first.visibility<.74&&next.sampled&&next.visibility>.33)&&
  (next.excursion>first.excursion*1.04||next.reach>first.reach+.045)
const pictureGap=trail=>median(trail.slice(-9).map((r,i,a)=>i?r.t-a[i-1].t:0).slice(1))
export function toRing(aim,width=1600){
 const fit=Math.min(1,width/735)
 return {x:aim.x*244*fit,y:(324+aim.y*167)*fit+(1-fit)*375}
}
export class Shots {
 constructor(){this.reset()}
 reset(){
  this.speedReview=new SpeedReview()
  this.trail=[]
  this.turnTrail=[]
  this.speedReview.turnTrail=this.turnTrail
  this.last=[-Infinity,-Infinity]
  this.pending=[]
  this.neutral=[];this.rows=[];this.pitch=0;this.lastTime=null
 }
 // The punches still open, as far as the picture at t shows them.
 open(t){
  return this.pending.filter(s=>s.measured===t).map(s=>{
   const e={...s.event,...s.best,timing:{triggerMs:s.time},measuredAt:t}
   return {...e,drive:bodyDrive(s.first.turned?this.turnTrail:this.trail,s.i,e)}
  })
 }
 // Finish a strike on the best available sample before a camera
 // interruption, manual pause or the bell. A flush is idempotent.
 flush(reason='interrupt'){
  return this.pending.splice(0).map(s=>{
   const limit=turnLimit(s.event,s.best)
   return {...s.event,...s.best,...(limit?{limit}:{}),timing:{triggerMs:s.time,initialMs:null},
    sampleDelay:s.measured-s.time,measuredAt:s.measured,earlyResolution:reason}
  })
 }
 update(f,pose){
  const t=f.t
  if(t===this.lastTime)return {settled:[],preview:[]}
  const z=pose.ready===false?null:sample(f,.04,true)
  if(this.turnTrail.length&&(t<this.turnTrail.at(-1).t||t-this.turnTrail.at(-1).t>425))this.reset()
  this.lastTime=t
  // Keep the native-shoulder timeline for unrotated shots. The broader
  // path may provide context for a fully extended arm during rotation
  // only if its normal timing estimate is missing.
  if((!z||z.turned)&&[0,11,12].every(j=>f.p?.[j]?.[3]>.75)){
   const extra=sample(f,.025)
   if(extra)this.speedReview.observe(extra)
   if(!z){
    const turned=extra||sample(f,.025,true)
    if(turned)this.speedReview.observe(turned,this.speedReview.turnExtra)
   }
  }
  if(z)this.turnTrail.push(z)
  if(z&&!z.turned&&this.trail.at(-1)?.t!==t){
   this.trail.push(z)
   const measured=usableTilt(f.tilt),row=z.mid.y*(f.aspect||1)
   if(z.neutral){
    this.rows.push(row)
    if(this.rows.length>90)this.rows.shift()
    this.neutral.push(z.neutral)
    if(this.neutral.length>25)this.neutral.shift()
    if(this.neutral.length>=12&&!measured){
     const ears=median(this.neutral.map(a=>a.ears)),slope=median(this.neutral.map(a=>a.slope))
     const next=Math.min(unit((.14-ears)/.08),unit((-.08-slope)/.17),unit(-1.3*slope+.98*unit(median(this.neutral.map(a=>a.torso))-1.42)))
     this.pitch=this.neutral.length===12?next:.9*this.pitch+.1*next
    }
   }
   if(measured)this.pitch=steepness(f.tilt,this.rows.length?median(this.rows):row,f.aspect||1)
  }
  for(const path of [this.trail,this.turnTrail]){
   while(path.length&&t-path[0].t>1600)path.shift()
  }
  const settled=[]
  const gap=pictureGap(this.turnTrail)
  for(const s of this.pending.splice(0)){
   const dt=t-s.time
   const next=z&&(!z.turned||s.first.turned)&&dt<=(s.held?180:100)?this.measure(s.event,z,s.i,s.time,!!s.first.turned):null
   const use=further(next,s.first)
   if(use){s.best=next;s.measured=t}
   if(z&&t-s.since+gap<SETTLE&&!pose.events.some(e=>e.hand===s.event.hand)){this.pending.push(s);continue}
   const m=s.best,measured=s.measured
   // On a steep camera a bent elbow can look like a low contact
   // before a long straight reaches eye height. Wait at most once more.
   if(!s.held&&next&&dt<=90&&s.event.style==='straight'&&s.first.pitch>.38&&
      s.first.reach<.74&&s.first.aim.y>.40&&s.first.commitment<.48&&m.reach<.87&&
      !pose.events.some(e=>e.hand===s.event.hand)){
    this.pending.push({...s,first:m,held:true,since:t})
    continue
   }
   const stroke=s.first.turned?this.turnTrail:this.trail
   const shot={...s.event,...m,sampleDelay:dt,measuredAt:measured,elbowSpreadMs:elbowSpread(stroke,s.i,s.time,t)}
   // At high frame rates the next sample can still be near the middle
   // of extension. Project a short, bounded step along the measured path
   // only when the elbow is still opening quickly and visibility is high.
   // Limit projection to fists coming across the centerline or heading
   // down toward the body. A glove already outside may turn back inward.
   const crosses=m.aim.x*(s.i?1:-1)<0
   const descends=m.aim.y>.95&&m.aim.y>s.first.aim.y
   if((crosses||descends)&&use&&!s.held&&dt>0&&dt<25&&m.visibility>.85&&s.first.visibility>.85&&
      m.reach<.955&&m.reach-s.first.reach>.022&&m.excursion-s.first.excursion>.03){
    const k=unit(Math.min((52-dt)/dt,(.975-m.reach)/(m.reach-s.first.reach)),0,1.45)
    const advance=key=>m.aim[key]+unit(k*(m.aim[key]-s.first.aim[key]),-.16,.16)
    shot.aim={x:advance('x'),y:advance('y')}
   }
   shot.timing={triggerMs:s.time,initialMs:timingEstimate(stroke,s.i,s.time,'instant')}
   if(s.first.turned)shot.timing.turned=true
   shot.limit=turnLimit(s.event,s.first,shot)??powerLimit(stroke,s.time,s.i,shot)??extendedReach(stroke,s.time,s.i,shot)??slowDescent(stroke,s.time,s.i,shot)??sustained(stroke,s.time,s.i,shot)??returnStroke(stroke,s.time,s.i,shot,s.previous)??idleReach(stroke,s.time,s.i,shot)
   // Speed in the picture plane only. The camera sees little travel
   // along its viewing axis. Keep separate from impact and hit location.
   const fistPath=this.turnTrail.map(r=>r.arms[s.i]?.fist).filter(Boolean)
   shot.projection=projected(fistPath,s.time,t,s.previous)
   shot.timing.reviewStyle=reviewStyle(stroke,s.i,s.time,shot)
   shot.aim=wristRay(stroke,shot)
   shot.drive=bodyDrive(stroke,s.i,shot)
   settled.push(shot)
  }
  const preview=[]
  for(const e of pose.events){
   if(e.type!=='strike'){settled.push(e);continue}
   const i=+(e.hand==='right')
   const arm=z?.arms[i]
   const supported=arm?.backed&&arm.reach>.80&&e.confidence>.60
   const canTurn=!z?.turned||(arm?.vis>.74||supported)&&arm.reach>.75&&(z.arms[i].h.y-z.n.y>-.35*z.w||Math.abs(z.arms[i].x)>1.1*z.w)
   const first=z&&canTurn&&this.measure(e,z,i,t)
   if(!first){settled.push({...e,commitment:0,speed:0,sampled:false,aim:{x:1.4,y:0}});continue}
   this.pending.push({time:t,since:t,i,first,best:first,event:e,measured:t,previous:this.last[i]})
   this.last[i]=t
   preview.push({...e,...first})
  }
  return {settled,preview}
 }
 measure(e,z,i,onset,turned=!!z.turned){
  const trail=turned?this.turnTrail:this.trail
  const a=z.arms[i]
  if(!a)return
  const w=Math.max(z.turned||0,median(trail.map(r=>r.w),.72)||z.w)
  
  // A camera looking upward projects a straight toward the top of the
  // frame. Correct for the viewing angle before mapping to the ring.
  const pitch=this.pitch
  const sign=i?1:-1
  const x=(z.mid.x-(.84*a.h.x+.16*a.el.x))/w
  const y=(.82*a.h.y+.18*a.el.y-z.mid.y)/w
  const headDrop=unit((z.mid.y-z.n.y)/w,.32,.72)
  // A lateral fist crossing below the jaw usually passes the clavicle.
  // The old projection often pushed shoulder-level hooks up to the chin.
  // Suppress this near the camera tilt correction and outside that transition.
  const forearm=(a.el.y-a.h.y)/w
  const jaw=(a.h.y-z.n.y)/w
  const horizontal=unit((.48-Math.abs(forearm))/.22)
  const clavicle=unit((jaw-.23)/.15)*unit((.84-jaw)/.22)
  const rising=unit((forearm-.50)/.25)*unit((.88-a.reach)/.16)
  const backup=turned&&a.backed&&e.confidence>.60
  const reliable=(backup?1:unit((a.vis-.67)/.10))*unit((1-Math.abs(a.h.x-z.n.x)/w)/.26)
  const adjust=reliable*(1-pitch)*(.27*horizontal*clavicle-.18*rising*forearm)
  // Width alone gets artificially small when the shoulders turn.
  // Bound the vertical scale with a rolling upright torso measurement.
  const torso=median(this.neutral.map(q=>q.torso))
  const compression=1-.20*unit((torso-1.42)/.42)*pitch
  // Allow for a camera a little to the side. Estimate orientation from
  // the neutral stance, never the shoulder rotation during a strike.
  // At 60 fps, a fixed 25-frame baseline can consist almost entirely
  // of the last punch. Prefer prior retracted hands for a double jab.
  const highRate=trail.length>=5&&z.t-trail.at(-5).t<108
  const rest=highRate?trail.filter(r=>r.neutral&&onset-r.t>=100&&r.arms.every(a=>a&&a.vis>.65&&a.reach<.66)).map(r=>r.neutral):[]
  const basis=rest.length>=6?rest:this.neutral
  const yaw=this.neutral.length>=12?unit(median(basis.map(q=>q.yaw)),-.28,.28):0
  const aim={x:unit(.82*(x-sign*.055+.06*pitch)+.95*yaw,-1.65,1.65),
   y:unit(((y+headDrop)*compression+1.12*pitch+.045+adjust)*.94,-1.55,3.0)}
  // For an extended low straight, or an early high-rate sample, the elbow is still outside the
  // eventual line of contact. Use the wrist ray instead of pulling that
  // ray towards the elbow, adjusting sideways for angle and parallax.
  if(this.neutral.length>=12&&(aim.y>1.05||highRate)&&a.reach>.83&&a.vis>.72&&
     pitch<.40&&Number.isFinite(a.depth)&&a.depth>.50){
   const low=(highRate?1:unit((aim.y-1.05)/.22))*unit((a.reach-.83)/.10)*unit((.40-pitch)/.24)
   const away=unit((z.mid.x-.5)*a.aspect,-.10,.10)
   const depth=unit(a.depth,.50,1.65)
   const correction=depth/unit(1-depth*w*a.aspect,.68,1)
   const wristX=(z.mid.x-a.wrist.x)/w+correction*(yaw+away)
   const wristY=(a.wrist.y-z.mid.y)/w+headDrop+1.12*pitch
   aim.x+=low*unit(wristX-aim.x,-.18,.18)
   aim.y+=low*unit(wristY-aim.y,-.08,.09)
  }
  const drop=levelChange(trail,z,w,onset)
  if(drop){
   // The elbow can be lower than a head-directed fist after ducking.
   // Prefer the wrist if visible. Correct for the change of level only
   // once, even for low shots already using a wrist-based projection.
   const ray=(a.wrist.y-z.mid.y)/w+headDrop+1.12*pitch
   const blend=unit((drop-.10)/.12)*unit((a.vis-.62)/.18)*unit((a.reach-.55)/.20)
   // A rising hand on the face line may still be a head shot.
   // Do not move it into the chest based on the knees alone.
   const below=unit((ray-.12)/.26)*unit((a.reach-.53)/.20)
   aim.y=unit(aim.y+below*(drop+blend*unit(ray-aim.y,-.36,.22)),-1.55,3.0)
  }
  // If a foreshortened arm crosses the torso, inferred wrist depth
  // can briefly reverse. A long, downward arm with a visible hip line
  // gives a second height reference in the image. Use only when both
  // wrist and fist are below the elbow and the torso is in view.
  if(e.style==='body'&&a.vis>.62&&a.reach>.86&&Math.abs(a.depth)<.34&&
     z.hip!=null&&z.hip-z.mid.y>.96*w&&z.hip-z.mid.y<2.1*w&&
     a.el.y<Math.min(a.wrist.y,a.h.y)&&aim.y>.68&&pitch<.24){
   const below=(.5*(a.wrist.y+a.h.y)-z.mid.y)/(z.hip-z.mid.y)
   const weight=unit((below-.34)/.17)*unit((.34-Math.abs(a.depth))/.17)
   // Static face to shoulder distance plus a shoulder-to-hip fraction.
   aim.y+=weight*unit(.48+1.54*below-aim.y,-.24,.27)
  }
  let excursion=0,elbow=0,pace=0,opening=0,n=1,maxGap=0,prev=z.t
  const last=this.last[i]===onset?onset-270:this.last[i]
  for(let j=trail.length-2;j>=0;j--){
   const row=trail[j],q=row.arms[i]
   const dt=z.t-row.t
   if(!q||dt>240||row.t<last+35||prev-row.t>145||q.vis<.24)break
   maxGap=Math.max(maxGap,prev-row.t);prev=row.t
   n++
   const travel=armDist(a,q)/w
   excursion=Math.max(excursion,travel)
   elbow=Math.max(elbow,dist(a.e,q.e)/w)
   opening=Math.max(opening,a.reach-q.reach)
   pace=Math.max(pace,1000*travel/Math.max(dt,83))
  }
  const speed=unit((pace-1.5)/16)
  const length=unit((excursion-.25)/1.6)
  const extension=unit((a.reach-.58)/.38)
  const drive=unit((elbow-.09)/.8)
  const arc=e.style==='hook'||e.style==='uppercut'
  const commitment=unit(.32*length+.25*drive+.24*(arc?Math.max(drive,extension):extension)+.19*unit(opening/.34))
  const coherent=backup&&n>=3&&trail.slice(-3).every(r=>r.arms[i]?.backed)
  const sampled=n>=3&&maxGap<=110&&(a.vis>=.5||coherent)
  return {aim,drop,...(z.turned?{turned:true}:{}),commitment,speed,projectedPace:sampled?pace:null,excursion,elbowTravel:elbow,reach:a.reach,
    visibility:a.vis,observations:n,maxGap,pitch,sampled}
 }
}
