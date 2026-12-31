// A drawn stick player for the kick tests. y grows downwards and lengths are shares of picture width.
const smooth=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u)}
export const bump=(t,from,up,hold,down)=>smooth((t-from)/up)*(1-smooth((t-from-up-hold)/down))
export function stick({t=0,leg=.4,x=.5,floor=1.45,aspect=9/16,foot=[0,0],knee=[0,0],side=[0,0],hip=0,lean=0,step=[0,0],seen=1,noise=0,random=()=>.5,flat=false}={}){
 const n=()=>noise*(random()+random()+random()-1.5),q=leg/.4,at=(dx,y,v=.99)=>[x+dx*q+n(),(y+n())*aspect,0,v]
 const hipY=floor-leg+hip*leg,chest=hipY-.29*q,p=Array.from({length:33},()=>at(0,chest))
 p[0]=at(lean,chest-.13*q);p[7]=at(.03+lean,chest-.14*q);p[8]=at(-.03+lean,chest-.14*q)
 for(const i of [0,1]){
  const s=i?-1:1
  p[11+i]=at(s*.075+lean,chest);p[13+i]=at(s*.09+lean,chest+.12*q);p[15+i]=at(s*.045+lean,chest-.06*q)
  p[23+i]=at(s*.045,hipY)
  p[25+i]=at(s*.055+side[i]*.5,hipY+(floor-hipY)*.52-knee[i]*leg+step[i]*leg*.5,seen)
  p[27+i]=at(s*.06+side[i],floor-foot[i]*leg+step[i]*leg,seen)
  p[29+i]=p[27+i];p[31+i]=p[27+i]
 }
 const world=p.map(([px,py])=>[(px-x)*2.2/q,(py/aspect-hipY)*2.2/q,0])
 return {t,p,world:flat?null:world,aspect}
}
export function play(detector,ms,motion,{fps=20,start=0,options={},clock=()=>1000/fps,...body}={}){
 const events=[],states=[]
 for(let t=start;t<start+ms;t+=clock()){
  const frame=stick({...body,...motion(t-start),t}),r=detector.update(frame,typeof options==='function'?options(t-start):options)
  events.push(...r.events);states.push({t,...r})
 }
 return {events,states,kicks:events.filter(e=>e.type==='kick'),settled:events.filter(e=>e.type==='settled')}
}
export const kickAt=(i,at,{foot=1,knee=.8,side=.1,up=220,hold=60,down=260}={})=>t=>{
 const w=bump(t,at,up,hold,down),pair=v=>i?[0,v]:[v,0]
 return {foot:pair(foot*w),knee:pair(knee*w),side:pair((i?-1:1)*side*w)}
}
