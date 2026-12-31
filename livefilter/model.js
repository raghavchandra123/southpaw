import {sizeOf,least} from '../body-scale.js?v=60'
// Streaming pose classifier. Features use only the current and older timestamps.
const norm=(a,b)=>Math.hypot(a,b), valid=(x)=>x?.length>=3&&x.slice(0,3).every(Number.isFinite)
const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const H=['left','right']
const diff=(a,b)=>a.map((x,i)=>x-b[i])
function row(f){
 const {p,world,t,aspect=1}=f
 if(![0,11,12,13,14,15,16].every(i=>valid(p?.[i])))return null
 const xy=i=>[p[i][0],p[i][1]/aspect]
 const w=norm(...diff(xy(11),xy(12))),size=sizeOf(f)
 const nose=xy(0),arms=H.map((_,j)=>{
  const [s,e,h]=[11+j,13+j,15+j].map(xy),sign=j?-1:1
  const [a,b,c]=[11+j,13+j,15+j].map(i=>valid(world?.[i])?world[i]:[...xy(i),.7*p[i][2]])
  const length=len(a,b)+len(b,c)+.001
  const hand=valid(p[19+j])&&valid(p[17+j])?norm(...diff(xy(19+j),xy(17+j)))+norm(...diff(xy(19+j),h)):0
  const point=n=>valid(p?.[n])?xy(n):s
  const length2=(a,b)=>norm(...diff(a,b))
  const grip=length2(h,point(19+j))+.0001
  const inside=(world?.[0]??a)
  const head=length2(point(7),point(8))+.0001
  const knee=point(25+j),hip=point(23+j)
  const hrough=length2(s,hip)+.02*size
  return {project: length2(s,e),forearm:length2(e,h),grip:length2(point(17+j),point(19+j))/grip,head,
   wr_to_nose:len(c,inside)/length,zf:(inside[2]-c[2])/length,ey3:(b[1]-a[1])/length,ez3:(a[2]-b[2])/length,
   ex3:sign*(b[0]-a[0])/length,length,hrough,knee:(knee[1]-hip[1])/hrough,
   x:(h[0]-s[0])*sign,y:h[1]-s[1],u:(e[0]-s[0])*sign,v:e[1]-s[1],nx:(h[0]-nose[0])*sign,ny:h[1]-nose[1],z:p[11+j][2]-p[15+j][2],reach:len(c,a)/length,deep:(a[2]-c[2])/length,
   jawlen:norm(...diff(nose,h)),span:norm(...diff(s,h)),vis:p[15+j][3]??1,ev:p[13+j][3]??1,hand,
   wx:sign*(c[0]-a[0])/length,wy:(c[1]-a[1])/length,sx:sign*(s[0]-nose[0]),sy:s[1]-nose[1],nx0:nose[0],ny0:nose[1],
   turn:(p[12-j][2]-p[11+j][2]),depth:(world?.[12-j]?.[2]-world?.[11+j]?.[2])/length||0}
 })
 return {t,w,size,arms}
}
function absolute(a,b,w){
 const rel=key=>a[key]-b[key]
 return [a.x/w,a.y/w,a.u/w,a.v/w,Math.abs(a.nx)/w,a.ny/w,a.reach,a.deep,a.span/w,a.jawlen/w,a.vis,a.ev,
  a.wx,a.wy,a.sx/w,a.sy/w,a.depth, a.hand/w,rel('reach'),rel('deep'),rel('v')/w,rel('y')/w,rel('jawlen')/w,rel('span')/w,
  Math.abs(a.v-a.y)/w,Math.abs(a.x-a.u)/w,rel('hand')/w,rel('vis')]
}
function delta(a,b,c,d,w){
 const dx=(a.x-b.x)/w,dy=(b.y-a.y)/w,du=(a.u-b.u)/w,dv=(b.v-a.v)/w
 const wrist=norm(dx,dy),elbow=norm(du,dv),opp=norm(c.x-d.x,c.y-d.y)/w,oppe=norm(c.u-d.u,c.v-d.v)/w
 const reach=a.reach-b.reach,stretch=(a.span-b.span)/w,deep=a.deep-b.deep
 const shift=norm(a.nx0-b.nx0,a.ny0-b.ny0)/w
 const travel=norm(a.nx-b.nx,a.ny-b.ny)/w
 return [dx,dy,du,dv,wrist,elbow,travel,reach,stretch,deep,(a.jawlen-b.jawlen)/w,(a.z-b.z)/w,(a.depth-b.depth),
  (a.hand-b.hand)/w,(a.vis-b.vis),a.wx-b.wx,b.wy-a.wy,Math.hypot(a.wx-b.wx,b.wy-a.wy,deep),shift,(b.ny0-a.ny0)/w,
  wrist-opp,elbow-oppe,dv-(d.v-c.v)/w,dy-(d.y-c.y)/w,reach-(c.reach-d.reach),stretch-(c.span-d.span)/w,deep-(c.deep-d.deep),
  wrist+elbow*.65,travel+elbow*.65,wrist+elbow*.65-opp-oppe*.65,wrist+elbow*.65-shift,
  norm(a.sx-b.sx,a.sy-b.sy)/w,(a.turn-b.turn)/w,Math.abs(dx),Math.abs(du),Math.abs(dy),Math.abs(dv),Math.abs(a.depth-b.depth)]
}
export class Featurizer{
 constructor(){this.history=[];this.widths=[]}
 update(f){
  const z=row(f)
  if(!z)return null
  const h=this.history,t=f.t
  if(h.length&&(h.at(-1).t>=t||t-h.at(-1).t>290)){h.length=0;this.widths=[]}
  h.push(z);while(h.length&&t-h[0].t>400)h.shift()
  this.widths.push(z);while(this.widths.length&&t-this.widths[0].t>1300)this.widths.shift()
  const widths=this.widths.map(a=>a.w).sort((a,b)=>a-b)
  const w=this.width=Math.max(least(.065,z),widths[Math.floor(widths.length*.72)])
  if(h.length<3||t-h[0].t<120)return null
  const points=[90,180,280].map(offset=>h.reduce((a,b)=>Math.abs(t-a.t-offset)<Math.abs(t-b.t-offset)?a:b))
  return H.map((_,i)=>{
   const a=z.arms[i],c=z.arms[1-i]
   const values=absolute(a,c,w)
   for(const p of points)values.push(...delta(a,p.arms[i],c,p.arms[1-i],w))
   const ds=h.slice(0,-1).map(p=>delta(a,p.arms[i],c,p.arms[1-i],w))
   for(const j of [1,3,4,5,6,7,8,9,10,11,13,14,17,18,20,21,22,23,24,25,26,27,28,29,30,35,36,37]) {
    values.push(Math.max(...ds.map(d=>d[j])))
   }
   const measures=h.slice(0,-1).filter(p=>t-p.t<=235&&t-p.t>=25).map(p=>{
    const b=p.arms[i],d=p.arms[1-i],r=delta(a,b,c,d,w)
    const ms=Math.max(75,t-p.t)
    const [dx,dy,du,dv,wrist,elbow,travel,reach,stretch]=r
    const speed=(wrist+.65*elbow)*1000/ms
    const elbowSpeed=elbow*1000/ms,handSpeed=wrist*1000/ms
    const alignment=(dx*du+dy*dv)/(.05+elbow*wrist)
    const opp=r[20],oppe=r[21]
    const dominance=(wrist+.6*elbow)/(.24+wrist-opp+.6*(elbow-oppe))
    const burst=wrist+.6*elbow+dy*.23+.5*dv+.5*reach-.6*r[18]
    return [burst,speed,elbowSpeed,handSpeed,dominance,alignment*elbow,wrist*alignment,
     reach+.4*dv,reach*travel,reach*wrist,dv*travel,Math.min(wrist,elbow),wrist*.6+dv,opp+.6*oppe,
     stretch+r[10],r[17]*speed,r[17]*travel,reach+dy*.6,dv+dy,travel-1.5*r[18],r[17]-r[18],dv-.7*r[18],
     r[10]*1000/ms,reach*1000/ms,dv*1000/ms,travel*1000/ms,dx*1000/ms,dy*1000/ms,
     Math.abs(dx)+.65*elbow+Math.max(0,dv),Math.abs(dx)*Math.abs(du),dy+reach,reach+dv-r[18],
     wrist,elbow,dv,dy,reach,travel,Math.abs(dx),a.reach,a.y/w,a.v/w,r[18]]
   })
   const block=Array.from({length:43},(_,j)=>measures.length?Math.max(...measures.map(m=>m[j])):0)
   // Relative change from a running reference suppresses actor-specific posture.
   const trail=this.widths.filter(p=>p.t<t-170)
   const history=trail.length?trail:[h[0]]
   const hist=history.map(p=>p.arms[i]),N=hist.length
   const means=[]
   for(const j of ['x','y','u','v','span','jawlen','hand','reach','deep','wx','wy','vis','depth']){
    const scale=['reach','deep','vis','wx','wy','depth'].includes(j)?1:w
    let sum=0,sum2=0
    for(const v of hist){sum+=v[j];sum2+=v[j]*v[j]}
    const mean=sum/N,sd=Math.sqrt(Math.max(0,sum2/N-mean*mean))
    means.push((a[j]-mean)/scale,(a[j]-mean)/Math.max(sd,.1*scale))
   }
   values.push(...means)
   const extra=a=>[a.project/w,a.forearm/w,a.grip,a.wr_to_nose,a.zf,a.ey3,a.ez3,a.ex3,Math.abs(a.ex3),a.knee,
    a.jawlen/Math.max(.18*w,a.head),a.reach-a.ey3,a.reach-a.project/w,a.ey3+a.project/w,a.reach-a.knee,
    a.project/Math.max(.3*w,a.forearm),a.hand/Math.max(.18*w,a.head)]
   const aa=extra(a),cc=extra(c)
   values.push(...aa,...aa.map((v,j)=>v-cc[j]))
   for(const g of points.slice(0,2)){
     const bb=extra(g.arms[i]),dd=extra(g.arms[1-i])
     values.push(...aa.map((v,j)=>v-bb[j]),...aa.map((v,j)=>v-bb[j]-cc[j]+dd[j]))
   }
   values.push(...block)
   return values
  })
 }
}
export function predict(model,x){
 let q=0
 for(const tree of model){
  let k=0
  while(tree[k]>=0)k=x[tree[k]]<=tree[k+1]?k+3:tree[k+2]
  q+=tree[k+1]
 }
 return q/model.length
}
export function movement(x){
 const [burst,speed,elbowSpeed,handSpeed,dominance,align,hAlign,rise,reached,forw,lift,minm,wristUp,solo,
    ext,vel,twist,dl,both,armTravel,relTurn,dvSt,px,open,elUp,noseSpeed,dxdt,dydt,hook,other,upper,dl2,
    wrist,elbow,dv,dy,reach,travel,dx,r,y,v,shift]=x.slice(-43)
 const vis=x[10]
 const active=speed>2.45&&(wrist>.28||dv>.30)&&(elbow>.15||wrist>.54)
 const head=y<.45&&v<.63&&(dv>.18||elbow>.41||dx>.58)
 const body=y<1.22&&v<.86&&r>.69&&reach>.055&&travel>.42&&wrist>.4&&elbow>.20
 const can=active&&(head||body)
 const quality=Math.min(1.6,Math.max(.30,.19+.065*Math.min(15,speed)+.25*burst+.14*Math.min(2,dominance)+.35*(.55-v)-.25*shift))
 return {quality,can,active,head,body,vis,burst,speed,dominance,rise,shift,dv,elbow,wrist,y,v,reach}
}
export class Gate{
 constructor(threshold=.28,period=265){this.threshold=threshold;this.period=period;this.last=[-1000,-1000];this.active=[false,false]}
 update(t,score){
  const events=[]
  for(const i of score[0]>=score[1]?[0,1]:[1,0]){
   if(score[i]<.5*this.threshold)this.active[i]=false
   if(score[i]>=this.threshold&&!this.active[i]&&t-this.last[i]>=this.period&&t-this.last[1-i]>=108&&score[i]>=score[1-i]){
    this.active[i]=true;this.last[i]=t
    events.push({type:'strike',hand:H[i],t,confidence:score[i]})
   }
  }
  return events
 }
}
export class Learned{
 constructor(model,threshold=.28){this.fx=new Featurizer();this.model=model;this.gate=new Gate(threshold)}
 update(f){
  const x=this.fx.update(f)
  const p=x?x.map(v=>predict(this.model,v)):[0,0]
  return {events:this.gate.update(f.t,p),ready:!!x,prob:p}
 }
}
