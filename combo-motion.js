export class Aux {
 constructor(){this.prev=[[],[]]}
 update(states,t){
  return states.map((s,i)=>{
   const a=s.path.at(-1),trail=this.prev[i]
   if(!a||a.t!==t)return {}
   const out={}
   const sign=i?1:-1
   while(trail.length&&(trail[0].t>=t||t-trail[0].t>210))trail.shift()
   for(const p of trail){
    const dt=t-p.t
    if(dt<55)continue
    const up=p.ey-a.ey,rise=p.y-a.y,dx=(a.x-p.x)*sign,side=(a.ex-p.ex)*sign
    const tight=a.crop>.4&&rise>.24&&a.cy<.93&&a.y<.35&&a.ey>.69&&a.ey<1.3&&a.r<.72&&a.vis>.88&&Math.abs(a.cx)<.36&&a.x*sign>.18&&a.ex*sign>-.11&&p.cy>.88&&side>.025&&Math.abs(a.cx-p.cx)<.22
    const upper=rise>.57&&p.cy>.87&&p.y>.67&&a.y<.34&&a.cy<.6&&a.z-p.z>1.1&&a.r<.82&&a.vis>.7
    const jab=up>.22&&a.cy>-.10&&a.ey<.36&&a.cy<.5&&a.r>.77&&a.r-p.r>.09&&a.vis>.76&&p.ey>.51
    const lateral=dx>.46&&a.x*sign>.55&&side>.23&&a.cy<.45&&a.ey<.56&&a.r>.77&&a.vis>.8
    const low=p.cy>.60&&dx>.15&&-rise>.18&&a.ey<1.13&&a.cy>1&&a.y>.5&&a.r>.65&&a.vis>.9&&Math.hypot(a.x-a.ex,a.y-a.ey)<.57&&Math.hypot(p.x-p.ex,p.y-p.ey)>.58&&side>.11
    if(tight)out.tight=true
    if(upper)out.upper=true
    if(jab)out.jab=true
    if(lateral)out.lateral=true
    if(low)out.bodyHit=true
   }
   trail.push(a)
   return out
  })
 }
}
