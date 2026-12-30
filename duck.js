// Causal level change, in shoulder widths. Keep this separate from the
// strike detector's own motion history so defense cannot create a punch.
export class Ducks {
 constructor(){this.reset()}
 reset(){this.history=[];this.active=false}
 update({p,t,aspect=1},pose,w){
  if(!Number.isFinite(t))return false
  const last=this.history.at(-1)
  if(pose.recentered||last&&(t<last.t||t-last.t>280))this.reset()
  const good=i=>Number.isFinite(p?.[i]?.[1])&&(p[i][3]??1)>.4
  if(!pose.valid||!(aspect>0&&aspect<6)||![0,11,12].every(good))return false
  const y=i=>p[i][1]/aspect
  const n=y(0),s=(y(11)+y(12))/2
  const width=Math.hypot(p[11][0]-p[12][0],y(11)-y(12))
  if(!Number.isFinite(width))return false
  const h=good(23)&&good(24)?(y(23)+y(24))/2:null
  const k=h!=null&&good(25)&&good(26)?(y(25)+y(26))/2:null
  const height=n*.65+s*.35
  const hist=this.history
  while(hist.length&&(hist[0].t<t-950||hist.length>=96))hist.shift()
  if(hist.at(-1)?.t===t)return pose.ready&&this.active
  hist.push({t,n,s,h,k,height,width})
  if(!(w>0)||!pose.ready||hist.length<4)return false

  // Use a recent upright reference, excluding high outliers. A persistent
  // stance change must become neutral again. Turns narrow the shoulders,
  // so never use the width of the current frame alone as the scale.
  const base=hist.slice().sort((a,b)=>a.height-b.height)[Math.floor(hist.length*.10)]
  const scale=Math.max(w,hist.map(a=>a.width).sort((a,b)=>a-b)[Math.floor(hist.length*.70)])
  const head=(n-base.n)/scale,torso=(s-base.s)/scale,drop=(height-base.height)/scale
  const hip=h!=null&&base.h!=null?(h-base.h)/scale:null
  const bend=k!=null&&base.k!=null?hip-(k-base.k)/scale:null

  // When the hips lower and thigh projection does not lengthen, smaller
  // dips count. A forward fold with static hips needs a deeper level change.
  // Missing knees or hips must not prevent a legitimate waist-up read.
  const knees=hip>.14&&bend!=null&&bend>-.04
  const onset=knees ? .35 : hip==null||hip>.12 ? .40 : .53
  const threshold=this.active ? .27 : onset
  this.active=drop>threshold&&torso>threshold*.68&&head>threshold*.8
  return this.active
 }
}
