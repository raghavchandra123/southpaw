// Per-arm stroke cycle. The pose score can stay high over several frames
// of one long punch. A second shot needs a release and a new excursion.
function released(stroke,arm,t){
 const age=t-stroke.at
 const recoil=Math.max(arm.v-stroke.elbow,arm.height-stroke.wrist,1.5*(stroke.reach-arm.reach))
 const settled=arm.v>.04||arm.height>-.32||recoil>.36
 if(arm.q<.30&&age>=85){
  stroke.quiet??=t
  // Save a genuine compact return independently. A subsequent low
  // extension can resemble further recoil in image height alone.
  if(arm.reach<.59&&arm.height<.34&&arm.v>.35&&arm.vis>.80&&arm.ev>.75)stroke.tuck=t
  // A partial return is sufficient. Even a compact double jab can
  // re-arm without the fist getting all the way back to the cheek.
  if(settled&&(recoil>.10||arm.q<.17&&recoil>.045||t-stroke.quiet>110&&arm.v>.25)){
   stroke.back={v:arm.v,y:arm.height,r:arm.reach,x:arm.x}
  }
 }else stroke.quiet=null
 stroke.elbow=Math.min(stroke.elbow,arm.v)
 stroke.wrist=Math.min(stroke.wrist,arm.height)
 stroke.reach=Math.max(stroke.reach,arm.reach)
 if(t-stroke.tuck>=80&&t-stroke.tuck<=230&&arm.height>.76&&arm.reach>.92&&arm.vis>.8&&arm.ev>.75)return true
 if(!stroke.back)return false
 const b=stroke.back
 const outward=Math.max(b.v-arm.v,b.y-arm.height,1.5*(arm.reach-b.r),Math.abs(b.x-arm.x))
 return outward>.07||age>650
}
export const withCycles=Policy=>class extends Policy {
 constructor(...args){
  super(...args)
  this.strokes=[null,null]
 }
 update(signal,triggers){
  const {t,arms}=signal
  if(!arms)return super.update(signal,triggers)
  const ready=this.strokes.map((s,i)=>{
   if(!s)return true
   // A long interruption invalidates any in-flight path.
   if(t<s.time||t-s.time>290){this.strokes[i]=null;return true}
   s.time=t
   return released(s,arms[i],t)
  })
  const saved=this.sides.map(s=>({last:s.last,low:s.low}))
  const i=super.update(signal,triggers)
  if(i<0)return -1
  const a=arms[i]
  if(!ready[i]){
   // Do not start a fresh cooldown for a rejected continuation.
   if(signal.audit)signal.audit[i].veto='no new extension'
   this.sides[i].last=saved[i].last
   this.sides[i].low=Math.min(saved[i].low,a.q)
   return -1
  }
  this.strokes[i]={at:t,time:t,elbow:a.v,wrist:a.height,reach:a.reach,quiet:null,back:null}
  return i
 }
}
