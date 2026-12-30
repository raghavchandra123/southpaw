// Resample arm motion at centered times. No location, hand, clip or style inputs.
export function profile(trail,i,onset,lag=240){
 const a=trail.filter(f=>f.t>=onset-500&&f.t<=onset+lag&&f.arms[i]?.vis>=.35)
 if(a.length<5||a[0].t>onset-180||a.at(-1).t<onset+lag-145)return null
 const W=a.map(t=>t.w).sort((a,b)=>a-b)[a.length>>1]
 if(!(W>0))return null
 const v=[]
 for(const f of a){
  const b=f.arms[i],x=(b.el.x-f.mid.x)/W,y=(b.el.y-f.mid.y)/W,h=(b.h.x-f.mid.x)/W,k=(b.h.y-f.mid.y)/W
  if(v.length&&f.t-v.at(-1).t>180)return null
  const p=[x,y,h,k,b.x/W,b.y/W,b.reach]
  if(!p.every(Number.isFinite))return null
  v.push({t:f.t,p})
 }
 function sample(t){
  if(t<=v[0].t)return v[0].p
  const j=v.findIndex(x=>x.t>=t)
  if(j<0)return v.at(-1).p
  const a=v[j-1],b=v[j],r=(t-a.t)/(b.t-a.t)
  return a.p.map((x,k)=>x*(1-r)+b.p[k]*r)
 }
 const features=[]
 let old
 for(let t=-360;t<=lag;t+=40){
  const p=sample(t+onset)
  if(old){
   const [u,v,x,y,X,Y,r]=p.map((z,k)=>z-old[k])
   const vis=Math.hypot(u,v,x,y)
   const row=[Math.hypot(u,v),Math.hypot(x,y),Math.hypot(X,Y),vis,v,y,r,p[1],p[3],p[6]]
   if(old.last){
    const d=[u,v,x,y].reduce((q,z,k)=>q+z*old.last[k],0)
    row.push(d/(vis*Math.hypot(...old.last)+.01))
   }else row.push(0)
   features.push(row)
   p.last=[u,v,x,y]
  }
  old=p
 }
 // Normalize visible movement within a shot so template width dominates distance.
 const scales=features[0].map((_,j)=>.01+Math.max(...features.map(f=>Math.abs(f[j]))))
 return features.map(f=>f.map((x,j)=>j<7?x/scales[j]:x))
}
