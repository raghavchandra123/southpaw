import {least} from './body-scale.js?v=60'
// Preserve an ordinary punch in a dim scene, even when both landmarks
// remain weak. Only veto a consistently unreliable track with supporting
// evidence of arm loss, a high outside sweep or extreme foreshortening.
export function uncertain(history,i,a){
 if(!history?.length||!(a.vis<=.60&&a.ev<=.75&&a.q<=.73))return false
 if(a.reach>.65&&a.zf>.40||a.reach>.90&&a.zf>.20)return false
 const z=history.at(-1)
 const missing=a.vis<.30&&a.ev<.45&&a.speed>15
 const outside=a.ev<.65&&a.x>.10&&a.yHead<-.10&&a.v<0
 const collapsed=a.vis<.50&&a.reach<.65&&z.arms[i].hrough>3*z.w
 if(!missing&&!outside&&!collapsed)return false
 let weak=0
 for(const row of history){
  const dt=z.t-row.t
  if(dt>335||dt<20)continue
  const x=row.arms[i]
  if(!(x.vis<=.70&&x.ev<=.80))return false
  weak=Math.max(weak,dt)
 }
 return weak>=195
}

// Balance motion when landing a turning kick can resemble a punch.
// Look for the shoulder order reversing while a raised knee comes down.
// A folded stance or a hook without a preceding leg lift stays eligible.
export function bodyTurn(history){
 const z=history?.at(-1)
 if(!z||!(z.arms[0].sx+z.arms[1].sx<0&&z.arms.every(a=>a.knee>.50)))return false
 return history.some(row=>{
  const dt=z.t-row.t
  return dt>=95&&dt<=370&&row.arms[0].sx+row.arms[1].sx>0&&
    row.arms.some((a,i)=>a.knee<.25&&row.arms[1-i].knee>.50)
 })
}

// Reject elbow-only sweeps with a folded arm and no forward travel, or a
// tightly folded arm rebounding off the waist while the elbow stays tucked.
export function folded(history,i,a){
 if(!(a.reach<.54&&a.shift<.10&&a.yHead>.15))return false
 const z=history.at(-1),p=z.arms[i]
 let stable=false,folded=true,stationary=true,low=false
 for(const r of history){
  const dt=z.t-r.t
  if(dt<55||dt>220)continue
  const c=r.arms[i],w=Math.max(z.w,r.w,least(.055,z))
  if(c.vis<.62||c.ev<.62)continue
  if(p.u-c.u>.20*w)stable=true
  if(p.reach-c.reach>.14||p.deep-c.deep>.16)folded=false
  if(Math.hypot(c.x-p.x,c.y-p.y)>.33*w)stationary=false
  if(c.reach-p.reach>.32&&a.elbow<.12&&a.v>.64&&c.y-p.y>.50*w)low=true
 }
 return stable&&folded&&stationary||low
}

// Arm circles and torso twists: both arms are already near straight out
// to the sides and both stay extended as the torso rotates.
export function stretched(history){
 const z=history?.at(-1)
 if(!z||!z.arms.every(a=>a.reach>.84))return false
 let wide=false
 for(const row of history){
  const dt=z.t-row.t
  if(dt>350||dt<0)continue
  const width=Math.max(z.w,row.w,least(.055,z))
  if(!row.arms.every(a=>a.reach>.80))return false
  if(dt>=90&&row.arms.every(a=>a.x>.6*width))wide=true
 }
 return wide
}

// After rotating into a tight shell, the far wrist may disappear behind
// the face. A pose solver can jump between the hands. Reject only when
// the torso has already turned and there is no supported extension.
export function rollCover(history,i,a){
 const z=history?.at(-1)
 if(!z||a.shift>.70)return false
 const p=z.arms[i],b=z.arms[1-i]
 const w=Math.max(least(.06,z),z.w)
 const sep=Math.hypot(p.nx+b.nx,p.ny-b.ny)/w
 const face=p.wr_to_nose<.84&&a.xHead<.66&&a.yHead<.52
 // On the near side the shoulder shields the jaw. A bent, high arm
 // by itself can also be a short hook. Require a strong shoulder tilt,
 // visible torso turn and little travel of the head in the recent swing.
 const width=Math.max(w,...history.map(r=>r.w))
 const tilt=(b.sy-p.sy)/width
 const near=face&&tilt>.275&&a.sh<.36&&p.reach<.88&&p.deep<.72&&p.depth>.45
 const hidden=sep<.70&&Math.abs(p.sx)<.18*w&&p.depth<-.10&&b.reach>.68&&a.q<.58&&(
    face||a.zf<-.35&&p.deep<-.08&&a.vis<.76)
 const far=face&&p.depth<-.16&&Math.abs(p.sx)<.22*w&&a.q<.59&&sep<.68&&b.reach>.65
 if(!(near||far||hidden))return false
 let minReach=1,turn=0,prior=1
 for(const r of history){
  const dt=z.t-r.t
  if(dt<65||dt>248)continue
  const x=r.arms[i]
  if(x.vis<.5||x.ev<.6)continue
  minReach=Math.min(minReach,x.reach)
  prior=Math.min(prior,x.deep)
  turn=Math.max(turn,Math.abs(x.depth))
 }
 if(near&&p.deep>.4&&turn>.24&&p.reach-minReach<.22&&(p.deep-prior<.15||a.shift<.20&&a.q<.38&&sep<.5))return true
 if(hidden&&turn>.30&&p.deep-prior<.08)return true
 return turn>.28&&p.reach-minReach<.25&&(far&&p.wr_to_nose<.74&&a.xHead<.60||
   near&&p.wr_to_nose<.74&&a.xHead<.60&&p.depth>.55&&tilt>.30&&a.shift<.38&&p.deep<.68)
}

// A lowered hand can drift out of guard while the elbow stays parked.
// Require a sustained, one-way opening, a stationary other fist and no
// quick phase of the extension. Do not reject a burst after a slow load.
export function drifting(history,i,a){
 if(!history?.length||!a.low||a.q>.73||a.reach<.72||a.yHead<.92||a.cover)return false
 const z=history.at(-1),end=z.arms[i],other=z.arms[1-i]
 const path=history.filter(r=>z.t-r.t<=340)
 if(path.length<6||z.t-path[0].t<225)return false
 let fastest=0,open=0,previous=-Infinity
 for(let j=0;j<path.length;j++){
  const r=path[j],p=r.arms[i],o=r.arms[1-i]
  if(!(p.vis>.79&&p.ev>.77&&o.vis>.68&&o.ev>.68&&Math.abs(p.v-end.v)<.07*z.w&&
     Math.abs(r.w-z.w)<.07*z.w&&Math.hypot(o.x-other.x,o.y-other.y)<.13*z.w&&
     p.reach>previous-.032&&(!j||r.t-path[j-1].t<94)))return false
  previous=p.reach
  open=Math.max(open,end.reach-p.reach)
  for(let k=0;k<j;k++){
   const dt=r.t-path[k].t
   if(dt>=64)fastest=Math.max(fastest,(p.reach-path[k].arms[i].reach)*100/dt)
  }
 }
 return open>.32&&fastest<.267&&end.y-path[0].arms[i].y>.48*z.w
}

// One fist rising slowly to join the other in a high guard. The forearm
// stays long in the image and the elbow bent, while a punch points the
// forearm at the camera or straightens the arm.
export function raising(history,i,a,b){
 const z=history?.at(-1)
 if(!z||!(a.speed<6&&a.reach<.88&&a.height<-.2&&a.v>.05&&b.height<-.2))return false
 const {forearm,reach}=z.arms[i],long=forearm/z.w
 if(!(long>.82))return false
 return history.every(r=>z.t-r.t<50||z.t-r.t>300||r.arms[i].forearm/r.w-long<.15&&reach-r.arms[i].reach<.26)
}
