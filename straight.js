import {least} from './body-scale.js?v=60'
// A straight from a lowered stance can point almost directly at the
// lens. A small 2D wrist speed then understates a fast extension. Look
// for the forearm shortening in the image while the elbow drives forward.
function forwardExtension(history,i,a,b){
 if(a.vis<.8||a.ev<.8||a.q<.1||b.q>.12||b.reach>.72||a.reach<.94||
    a.extension<.35||a.fore>.38||a.v>.69||a.zf<.5||a.yHead<.65||a.shift>.66)return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i]
 if(h.deep<.76||h.ez3<.32)return false
 return history.some(row=>{
  const dt=z.t-row.t
  if(dt<70||dt>210)return false
  const p=row.arms[i],o=row.arms[1-i],w=Math.max(least(.06,z),z.w,row.w)
  // Allow a vertical step with the face moving together with the
  // shoulders. Exclude a fold at the waist and two-handed reaches.
  return p.vis>.72&&p.ev>.7&&p.ny<.85*w&&p.v>.5*w&&
   Math.abs(z.w-row.w)<.06*w&&Math.abs(p.sy-h.sy)<.09*w&&
   Math.abs(p.nx0-h.nx0)<.16*w&&Math.hypot(other.x-o.x,other.y-o.y)<.22*w&&
   p.v-h.v>.14*w&&h.ez3-p.ez3>.13&&h.deep-p.deep>.31&&
   h.reach-p.reach>Math.max(.40,.00265*dt)&&p.forearm-h.forearm>.20*w
 })
}

// A tucked elbow may already point towards the lens. A shot from that
// guard opens the folded forearm without a large vertical elbow lift.
function tucked(history,i,a,b){
 if(a.vis<.8||a.ev<.8||a.q<.08||a.cover||a.reach<.92||a.extension<.30||
    a.speed<3.1||a.burst<.72||a.dominance<1.7||a.zf<.36||a.shift>.20)return false
 if(a.height<-.06||a.height>1.29||a.yHead<.52||a.xHead>.58||a.x>.09||a.x<-.87||
    a.fore>.67||a.v>.78||b.reach>.73||b.q>.14)return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i]
 if(h.deep<.54||h.ez3<.22)return false
 return history.some(row=>{
  const dt=z.t-row.t
  if(dt<75||dt>195)return false
  const p=row.arms[i],o=row.arms[1-i],w=Math.max(least(.06,z),z.w,row.w)
  return p.vis>.68&&p.ev>.66&&p.ny<.72*w&&p.v<.78*w&&p.ez3>.225&&
   Math.abs(z.w-row.w)<.055*w&&Math.abs(p.sy-h.sy)<.075*w&&
   h.y-p.y>.28*w&&h.reach-p.reach>Math.max(.35,.0027*dt)&&h.deep-p.deep>.19&&
   p.forearm-h.forearm>.11*w&&Math.hypot(other.x-o.x,other.y-o.y)<.21*w
 })
}
// A forward body straight on the same side as the fist can show little
// sideways elbow travel. Require a rapid reach from a bent, high guard.
export function lowStraight(history,i,a,b){
 if(!history?.length||a.cover||![a.vis,a.ev,a.q,b.q,a.shift,a.x,a.xHead,a.height,a.yHead,
   a.v,a.fore,a.reach,a.extension,a.speed,a.burst,a.dominance,a.zf].every(Number.isFinite))return false
 if(a.vis<.75||a.ev<.70||a.q<.06||a.q<b.q*1.4)return false
 if(compactLow(history,i,a,b)||inclined(history,i,a,b)||tucked(history,i,a,b)||forwardExtension(history,i,a,b))return true
 if(a.shift>.22||a.x>.18||a.x<-.80||a.xHead>.68)return false
 if(a.height<.50||a.height>1.30||a.yHead<.90||a.v>.83||a.fore>.63)return false
 if(a.reach<.88||a.extension<.23||a.speed<4.8||a.burst<.68||a.dominance<1.8||a.zf<.25)return false
 const z=history.at(-1),arm=z.arms[i]
 // At a waist bend the entire upper body changes scale. Compare to
 // several earlier samples so a single jittery shoulder cannot hide it.
 const past=history.filter(r=>z.t-r.t>=150&&z.t-r.t<=320)
 const stable=past.length&&Math.abs(z.w-past.reduce((s,r)=>s+r.w,0)/past.length)<.035*z.w
 return history.some(row=>{
  const dt=z.t-row.t,prev=row.arms[i],w=Math.max(least(.06,z),z.w,row.w)
  if(!(dt>=60&&dt<=210&&prev.vis>.60&&prev.y<.36*w&&prev.ny<.88*w&&
   arm.y-prev.y>.5*w&&arm.reach-prev.reach>.28&&arm.deep-prev.deep>.16))return false
  if(a.x<=-.04&&a.x>=-.52&&a.xHead<=.48&&a.q>=.12&&a.shift<=.075&&
     a.height>=.66&&a.height<=1.22&&a.yHead>=1&&a.fore<=.58&&prev.v-arm.v>.06*w)return true
  // A forward elbow can move towards the lens without rising.
  // Allow a hip dip if the shoulder span and head position relative to
  // the shoulder stay steady. Reject folds at the waist and slow reaches.
  return stable&&dt<=175&&Math.abs(arm.sy-prev.sy)<.06*w&&
    (arm.ez3-prev.ez3>.11||prev.v-arm.v>.035*w&&arm.ez3>.255)&&
    arm.reach-prev.reach>.465&&a.speed>5.9
 })
}
// A body straight in a fast combination can start while the preceding
// hand is retracting. Require that retraction and a quick, independent
// opening of the punching arm from guard.
export function lowFollow(history,i,a,b,gap){
 // Few pictures show a quick arm opening. Its speed already rules out a
 // reach, so it may open over a longer stretch and later in the pair.
 const quick=a.speed>6
 if(!history?.length||!(gap>=140&&gap<=(quick?480:400)&&a.vis>.78&&a.ev>.76&&b.vis>.70&&b.ev>.70))return false
 if(!(a.q>.08&&a.reach>(quick?.86:.90)&&a.height>.46&&a.height<1.28&&a.shift<.28&&a.fore<.74&&a.v<.85&&a.xHead<.56&&
  a.speed>3.6&&a.burst>.72&&a.zf>.35&&b.reach<.62&&b.height<.33))return false
 const z=history.at(-1),p=z.arms[i],o=z.arms[1-i]
 if(!(p.deep>.60&&p.ez3>.2))return false
 let opening=false,recovered=false
 for(const r of history){
  const dt=z.t-r.t
  if(dt<55||dt>390)continue
  const c=r.arms[i],d=r.arms[1-i],w=Math.max(least(.06,z),z.w,r.w)
  if(d.vis>.68&&d.ev>.68&&d.reach-o.reach>.32&&d.deep-o.deep>.16)recovered=true
  if(dt>(quick?240:180)||c.vis<.68||c.ev<.68)continue
  const open=quick?Math.max(.34,.0021*dt):Math.max(.40,.0032*dt)
  if(c.y<.28*w&&p.y-c.y>.52*w&&p.reach-c.reach>open&&p.deep-c.deep>.20&&c.forearm-p.forearm>.1*w)opening=true
 }
 return opening&&recovered
}
// Low body straights may finish with downward-inclined forearms. At that
// angle the same full extension shows less depth and a longer projection.
// Require a transition through an intermediate pose from a stable guard.
function inclined(history,i,a,b){
 if(!(a.vis>.82&&a.ev>.80&&a.q>.10&&!a.cover&&a.reach>.93&&a.extension>.4&&
      a.yHead>1.28&&a.height<1.36&&a.xHead<.46&&a.x>-.86&&a.x<-.06&&
      a.fore<.79&&a.v<.8&&a.zf>.15&&a.speed>5.9&&a.burst>1&&a.shift<.17&&
      b.vis>.68&&b.ev>.68&&b.q<.12&&b.reach<.66&&b.height<.39))return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i]
 if(!(h.deep>.39&&h.ez3>.125&&h.y-h.v>.27*z.w))return false
 for(let j=history.length-2;j>=0;j--){
  const r=history[j],dt=z.t-r.t,w=Math.max(least(.06,z),z.w,r.w)
  if(dt>215)break
  if(dt<86)continue
  const p=r.arms[i],o=r.arms[1-i]
  if(!(p.vis>.74&&p.ev>.72&&p.ny<.86*w&&p.v-p.y>.42*w&&p.reach<.56&&
        h.y-p.y>.84*w&&h.reach-p.reach>Math.max(.43,.00265*dt)&&
        h.deep-p.deep>.037&&Math.abs(z.w-r.w)<.055*w&&Math.abs(h.sy-p.sy)<.07*w))continue
  const still=Math.hypot(o.x-other.x,o.y-other.y)<.2*w&&o.reach<.67
  const returning=o.reach-other.reach>.28&&o.deep-other.deep>.18
  if(!still&&!returning)continue
  for(let k=j+1;k<history.length-1;k++){
   const u=history[k].arms[i]
   // A skipped sample can take the wrist from guard all the way
   // to the peak. A second extended frame also rules out an isolated spike.
   const extended=u.reach>.90&&Math.abs(h.y-u.y)<.1*w&&z.t-history[k].t>=28
   if(u.vis>.68&&u.ev>.66&&u.y-p.y>.105*w&&(h.y-u.y>.045*w||extended)&&u.reach-p.reach>.06)return true
  }
 }
 return false
}
// A compact body straight can point down, with a trailing elbow. A
// shortened shoulder-to-wrist distance then understates how far the
// forearm opened. Require an independent extension from high guard.
function compactLow(history,i,a,b){
 if(!(a.vis>.82&&a.ev>.80&&a.q>.11&&a.reach>.87&&a.extension>.42&&
      a.yHead>1.24&&a.height>.86&&a.height<1.38&&a.xHead<.42&&a.x>-.86&&a.x<-.06&&
      a.fore<.80&&a.v<.84&&a.zf>.015&&a.speed>5.6&&a.burst>1&&a.shift<.12&&
      b.vis>.70&&b.ev>.70&&b.q<.08&&b.reach<.60&&b.height<.3))return false
 const z=history.at(-1),h=z.arms[i],other=z.arms[1-i]
 if(!(h.deep>.22&&h.ez3>.02&&h.y-h.v>.27*z.w))return false
 for(let j=history.length-2;j>=0;j--){
  const r=history[j],dt=z.t-r.t,w=Math.max(least(.06,z),z.w,r.w)
  if(dt>230)break
  if(dt<84)continue
  const p=r.arms[i],o=r.arms[1-i]
  if(!(p.vis>.74&&p.ev>.72&&p.ny<.86*w&&p.v-p.y>.39*w&&p.reach<.56&&
       h.y-p.y>Math.max(.82,.0059*dt)*w&&h.reach-p.reach>Math.max(.39,.00215*dt)&&
       Math.abs(z.w-r.w)<.042*w&&Math.abs(h.sy-p.sy)<.065*w&&
       Math.hypot(o.x-other.x,o.y-other.y)<.18*w&&o.reach<.59))continue
  for(let k=j+1;k<history.length-1;k++){
   const u=history[k].arms[i]
   const advance=Math.max(u.deep-u.ez3,h.deep-h.ez3)-(p.deep-p.ez3)
   if(u.vis>.69&&u.ev>.67&&u.y-p.y>.055*w&&u.reach-p.reach>.045&&
      u.y-h.y<.11*w&&(advance>.07||advance>.018&&h.y-p.y>1.0*w&&h.reach-p.reach>.46&&a.xHead<.22&&h.deep-p.deep>-.13))return true
  }
 }
 return false
}
