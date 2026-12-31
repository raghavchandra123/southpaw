import {least} from './body-scale.js?v=60'
// The elbow ratio alone can change very quickly midway through a slow
// reach. Project wrist and elbow travel onto the direction from the
// earlier guard to this extension. Interpolate only between old samples.
function rapidOpening(history,i){
 const z=history.at(-1),w=Math.max(least(.06,z),z.w)
 const coords=r=>{
  const a=r.arms[i],k=Math.max(w,r.w)
  return [a.x/k,a.y/k,a.u/k,a.v/k,a.z/k]
 }
 const rest=history.filter(r=>z.t-r.t>=255&&r.arms[i].vis>.65&&r.arms[i].ev>.65)
 if(!rest.length)return false
 const v=coords(z),base=Array(v.length).fill(0)
 for(const row of rest){
  const a=coords(row)
  for(let j=0;j<v.length;j++)base[j]+=a[j]/rest.length
 }
 const dir=v.map((x,j)=>x-base[j]),sq=dir.reduce((s,x)=>s+x*x,0)
 if(!(sq>.15))return false
 let first=null,prior
 for(const r of history){
  const t=r.t,p=coords(r).reduce((s,x,j)=>s+(x-base[j])*dir[j],0)/sq
  const crossing=u=>prior.t+(t-prior.t)*(u-prior.p)/(p-prior.p)
  if(prior&&prior.p<.2&&p>=.2)first=crossing(.2)
  if(first!==null&&prior.p<.8&&p>=.8)return crossing(.8)-first<=90
  prior={p,t}
 }
 return false
}

// Lifting one hand overhead starts as an outward sweep. Keep the
// guard motion distinct from a hook coming towards the center.
export function overhead(history,i,a,b){
 if(!history?.length||!(a.height<0&&a.fore>.56))return false
 const low=b.height>.77&&b.reach>.75&&b.v>.40
 if(!low&&!(a.vis>.73&&a.ev>.68&&b.vis>.65&&b.ev>.66&&b.q<.12))return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i]
 const vertical=a.height<-.99&&a.v<-.37&&a.xHead>.38&&h.z<.46*z.w
 const outside=low&&a.x>.18&&a.xHead>.58&&h.u>.40*z.w&&h.z<.86*z.w
 const upright=a.fore>.65&&a.xHead>.54&&h.v-h.y>.60*z.w&&h.z<.98*z.w
 if(!vertical&&!outside&&!upright)return false
 let wrist=0,elbow=0,rotation=0,still=false
 for(const r of history){
  const dt=z.t-r.t
  if(dt<54||dt>220)continue
  const p=r.arms[i],o=r.arms[1-i],w=Math.max(least(.06,z),z.w,r.w)
  const motion=Math.hypot(other.x-o.x,other.y-o.y)/w
  const turn=Math.abs(h.turn-p.turn)/w
  const dx=(h.x-p.x)/w,du=(h.u-p.u)/w,rise=(p.v-h.v)/w
  rotation=Math.max(rotation,turn)
  if((vertical||outside&&du>.27&&dx>.35&&rise>.14)&&motion<.21&&(!low||o.y>.73*w)&&turn<.12)return true
  // During a hook the elbow leads the fist out to the side. An
  // upright arm raised overhead carries both joints sideways together.
  if(upright&&turn<.13&&rise>.20){
   wrist=Math.max(wrist,dx)
   elbow=Math.max(elbow,du)
   if(motion<.36)still=true
  }
 }
 return still&&rotation<.05&&elbow>.22&&wrist>.27&&wrist>elbow-.09
}
// A resting hand near the waist can look more extended than the
// punching arm. Judge a fast opening independently when that other
// hand stays low and still. Exclude a drop beside the body or an
// outward reach past the shoulder.
export function uncovered(history,i,a,b){
 if(!history?.length||!(b.height>.20&&b.v>.36&&b.reach>.56&&b.vis>.70&&b.ev>.70&&b.q<.07))return false
 if(!(a.vis>.76&&a.ev>.73&&a.reach>.87&&a.fore<.73&&a.v<.8&&a.height<1.25&&
  a.xHead<.58&&a.x<.09&&a.shift<.17&&a.q>.04&&a.burst>.61&&a.speed>1.75))return false
 const low=b.height>.77&&b.reach>.75&&b.v>.40
 if(!low&&!(a.x<-.07&&a.shift<.12&&a.q>.07))return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i],last=history.at(-2)
 if(!(h.deep>.23&&h.ez3>.03))return false
 // With closely spaced samples, let the arm finish opening before
 // overriding the regular detector. Keep a short strike at low rates.
 if(last&&z.t-last.t<55&&h.reach-last.arms[i].reach>.024&&last.arms[i].reach<.925)return false
 for(let j=history.length-2;j>=0;j--){
  const r=history[j],dt=z.t-r.t
  if(dt>244)break
  if(dt<70)continue
  const p=r.arms[i],o=r.arms[1-i],w=Math.max(least(.06,z),z.w,r.w)
  if(!(o.vis>.64&&o.ev>.64&&o.y>(low?.72:.15)*w&&Math.hypot(o.x-other.x,o.y-other.y)<(low?.20:.23)*w&&
   p.vis>.70&&p.ev>.68&&p.ny<.85*w&&p.v-p.y>.35*w&&p.reach<.59&&
   Math.abs(z.w-r.w)<.065*w&&Math.abs(h.sy-p.sy)<.095*w&&
   h.reach-p.reach>Math.max(.36,.00215*dt)))continue
  // The forearm shortens in the image for a shot toward the lens.
  // A downward straight can retain a long forearm in the image.
  if(h.deep-p.deep>.20&&p.v-h.v>.13*w&&p.forearm-h.forearm>.13*w)return rapidOpening(history,i)
  if(h.y-p.y>.46*w&&p.v-h.v>.05*w&&h.z-p.z>.22*w&&h.deep-p.deep>-.08&&a.x<.02)return rapidOpening(history,i)
 }
 return false
}
