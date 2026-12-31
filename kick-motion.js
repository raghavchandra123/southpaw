// His leg on the screen, and what a kick does to the man in front of him.
// The camera's reading of a kicking leg jumps about and now and then swaps legs,
// so it is eased here, once for each picture.
const LOCK=100,OUT=55,HOLD=165,BACK=390,RISE=38,FALL=105,SNAP=20
const cap=n=>Math.max(0,Math.min(1,n)),ease=n=>cap(n)**2*(3-2*cap(n))
const none=Object.freeze({back:0,fold:0})
const still=()=>({lift:0,from:0,at:-Infinity,hit:null})

export class LegMotion{
 constructor(){this.clear()}
 clear(){this.legs=[still(),still()];this.side=null;this.other=null;this.kick=null;this.t=null}
 // The same leg until the camera has insisted on the other one for a while.
 watch(leg,t){
  const i=leg==='right'?1:leg==='left'?0:null
  if(i===null||this.side===null||i===this.side){this.side=i;this.other=null}
  else if(t-(this.other??=t)>=LOCK){this.side=i;this.other=null}
 }
 reach(l,t){
  const age=t-l.at
  return age<BACK?(l.from+(1-l.from)*ease(age/OUT))*(1-ease((age-HOLD)/(BACK-HOLD))):0
 }
 view(k,t){
  const dt=this.t===null?16:Math.max(0,Math.min(80,t-this.t));this.t=t
  this.watch(k.leg,t)
  if(!k.hit)this.kick=null
  else if(k.hit.kick!==this.kick){
   this.kick=k.hit.kick
   if(k.age<BACK){
    const i=k.hit.leg==='right'?1:0,l=this.legs[i],{x,y,anchor,level,power,braced}=k.hit
    l.from=Math.max(.3,this.reach(l,t));l.at=t-k.age;l.hit={x,y,anchor,level,power,braced:!!braced}
    if(k.leg)this.side=i
   }
  }
  const legs=[]
  this.legs.forEach((l,i)=>{
   const live=i===this.side?cap((Math.max(k.foot,.8*k.knee)-.1)/.5):0,age=t-l.at,out=age<HOLD
   const want=out?1:live
   l.lift+=(want-l.lift)*(1-Math.exp(-dt/(out?SNAP:want>l.lift?RISE:FALL)))
   const reach=this.reach(l,t)
   if(l.lift>.02||reach>0)legs.push({side:i?1:-1,lift:l.lift,reach,age:age<BACK?age:null,...(age<BACK?l.hit:{})})
  })
  return {...k,legs}
 }
}
// How far he is sent back and doubled over, from 0 to 1. Drawn only: the picture
// that judges the next punch does not move.
export function shove(age,level,power){
 if(!(age>=0))return none
 const huge=level==='huge',touch=level==='touch',size=huge?1:touch?.2:.38+.3*cap(power)
 const [hold,gone]=huge?[230,800]:touch?[90,320]:[140,500]
 const n=size*ease(age/45)*(1-ease((age-hold)/(gone-hold)))
 return n>0?{back:n,fold:size*ease(age/38)*(1-ease((age-hold*.8)/(gone*.82-hold*.8)))}:none
}
