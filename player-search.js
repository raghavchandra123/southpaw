// The pose model finds a body only when it fills about a third of what it is
// shown, yet once found it follows one down to a fifth of today's size. So a
// distant player is found in a zoomed crop, and the crop is widened over a few
// frames until the ordinary whole-picture tracker is following them. Every
// result is in whole-picture coordinates.
const mean=(a,b)=>(a+b)/2
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const within=(n,l,h)=>n>l&&n<h
const steady=4,memoryMs=3000,strangerMs=1000,oddMs=700,firmMs=650,doubtMs=1200,maxLooks=3,small=.4

export function body(p,aspect){
 if(!p||![0,11,12,23,24,25,26,27,28].every(i=>p[i]?.slice(0,2).every(Number.isFinite)))return null
 const least=(...ids)=>Math.min(...ids.map(i=>p[i][3]??1)),head=p[0][1]
 const sx=mean(p[11][0],p[12][0])*aspect,sy=mean(p[11][1],p[12][1])
 const hx=mean(p[23][0],p[24][0])*aspect,hy=mean(p[23][1],p[24][1])
 const ky=mean(p[25][1],p[26][1]),foot=mean(p[27][1],p[28][1])
 const torso=Math.hypot(hx-sx,hy-sy),tall=foot-head,x=mean(sx,hx)/aspect
 if(!(torso>0))return null
 const upright=(hy-sy)/torso,neck=(sy-head)/torso,seen=p.reduce((s,a)=>s+(a[3]??1),0)/p.length
 const trunk=least(0,11,12)>.5&&upright>.6&&neck>-.1,loose=trunk&&least(23,24)>.5&&seen>.55
 // Furniture read as a body is faint all over, and mostly slumped with the
 // nose level with the shoulders.
 const plain=trunk&&seen>.65,firm=plain&&least(0,11,12)>.9&&upright>.85&&within(neck,.12,.6)
 // Side-on, one leg hides the other.
 const whole=loose&&least(11,12,23,24)>.9&&Math.max(least(25,27),least(26,28))>.5&&seen>.72&&upright>.85&&
  within(neck,.05,.6)&&within((ky-hy)/torso,.4,1.2)&&within((foot-ky)/torso,.5,1.25)&&within(torso/tall,.25,.48)&&
  head>-.02&&foot<1.03&&within(x,0,1)
 return {x,y:mean(sy,hy),torso,tall,mid:mean(head,foot),trunk,firm,loose,whole,clear:whole&&seen>.8,
  // So near that the legs run out of the picture.
  close:plain&&Math.max(hy+.05,foot)>1&&torso>.2}
}

// Could one person have moved from a to b in this time? The allowance grows
// by about one and a half torso lengths a second.
const apart=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y)
export function same(a,b,ms,aspect){
 const s=Math.max(0,ms)/1000,ratio=b.torso/a.torso,most=1.45+s
 return apart(a,b,aspect)<=(.6+1.5*s)*Math.max(a.torso,b.torso)&&ratio<most&&ratio>1/most
}

// Square crops in pixels, large ones first, each size from the middle outwards.
// Half the long side suits 30-75 percent of today's size, a third 19-48.
export function tiles(w,h){
 const long=Math.max(w,h)
 return [.5,.32].flatMap(part=>{
  const side=Math.round(long*part)
  const spots=n=>{
   const k=Math.max(1,Math.ceil((n-side)/(side*.45)-.05))
   return n<=side?[(n-side)/2]:Array.from({length:k+1},(_,i)=>i*(n-side)/k)
  }
  const far=q=>Math.hypot((q.x+side/2)/w-.5,(q.y+side/2)/h-.55)
  return spots(h).flatMap(y=>spots(w).map(x=>({x,y,side}))).sort((a,b)=>far(a)-far(b))
 })
}

export class PlayerSearch{
 // track(view,t) runs the video tracker on the whole picture, or on a zoomed
 // view of the same shape. forget(t) clears it. look(square) is one separate
 // still detection, or undefined while that model is not available.
 constructor({track,look,forget,now=()=>performance.now()},budgetMs=16){
  this.eye={track,look,forget};this.now=now;this.budgetMs=budgetMs
  this.who=this.other=this.found=this.view=this.odd=this.doubt=null
  this.held=this.stale=this.blind=false
  this.turn=this.turns=0
 }
 update({w,h,t}){
  const began=this.now()
  if(this.w!==w||this.h!==h){this.w=w;this.h=h;this.aspect=w/h;this.tiles=tiles(w,h);this.turn=0;this.view=null}
  if(this.stale){this.eye.forget(mean(this.t,t));this.stale=false}
  const view=this.view,raw=this.eye.track(view,t)
  this.t=t
  const got=raw&&(view?this.place(raw,view.x,view.y,view.z,view.z,view.z):raw)
  const b=got&&body(got.p,this.aspect)
  if(this.found){
   const r=this.settle(got,b,t,view)
   if(r)return r
   this.found=this.view=null
   // A find that came to nothing must not keep a doubtful player waiting: the
   // next picture is judged whole before anywhere else is looked at.
   if(this.doubt){this.doubt.t=t;return {p:null,world:null,search:{state:'looking',looks:0}}}
  }else if(got&&(this.held||this.trusts(b,t))){
   if(!this.held&&b.tall<small&&!this.doubt&&!this.recent(t)){
    this.found={b,t,count:1,since:t}
    return {p:null,world:null,search:{state:'settling'}}
   }
   const unsure=!this.held&&this.doubt!==null
   this.held=true;this.doubt=null
   if(b?.trunk){this.who={b,t};this.other=null}
   this.odd=!b||b.loose||b.close||b.firm?null:this.odd??t
   const lost=this.odd!==null&&t-this.odd>oddMs?this.look(b,t,began,true):null
   return lost||{p:got.p,world:got.world,search:unsure?{state:'unsure'}:null}
  }
  this.held=false;this.odd=null
  return this.look(b,t,began,!!raw)
 }
 trusts(b,t){
  if(!b)return false
  if(this.recent(t)){
   if(b.trunk&&this.mine(b,t)){this.doubt=null;return true}
   if(t-this.who.t<strangerMs){this.other=b;return false}
  }
  if(b.clear||b.close||b.whole&&b.tall>=small){this.doubt=null;return true}
  return this.convinced(b,t)
 }
 // Legs or hips behind something. A firm upper body only has to stay for a
 // moment. A faint or slumped one also has to be seen by the still model, if
 // there is one. Neither may depend on how many looks fit into a frame.
 convinced(b,t){
  let d=this.doubt
  if(d&&(t-d.t>400||b.trunk&&!same(d.b,b,t-d.t,this.aspect)))d=null
  if(!b.trunk){this.doubt=d;return false}
  if(!d)d=this.doubt={b,t,since:t,firm:0,agreed:0}
  if(b.firm)d.firm+=Math.min(150,t-d.t)
  d.b=b;d.t=t
  return d.firm>=(b.tall<small?doubtMs:firmMs)||t-d.since>=doubtMs&&(d.agreed>=3||this.blind)
 }
 recent(t){return !!this.who&&t-this.who.t<memoryMs}
 // Someone already seen standing elsewhere stays a stranger for a second,
 // however far the player might have moved by then.
 mine(b,t){
  return same(this.who.b,b,t-this.who.t,this.aspect)&&
   !(this.other&&t-this.who.t<strangerMs&&apart(this.other,b,this.aspect)<apart(this.who.b,b,this.aspect))
 }
 place(r,x,y,sx,sy,sz){
  return {p:r.p.map(a=>[x+a[0]*sx,y+a[1]*sy,a[2]*sz,a[3]]),world:r.world}
 }
 look(b,t,began,busy){
  const known=this.recent(t),strict=known&&t-this.who.t<strangerMs
  const elsewhere=strict&&b?.loose&&!this.held
  const near=known?this.who.b:b
  // One turn in three for the place already in question, so that the rest of
  // the picture is always looked at too.
  let looks=0,hint=near&&(strict||this.turns++%3===0)?near:null
  const still=r=>{
   const o=this.eye.look(r);looks++
   this.blind=o===undefined
   if(!o)return o
   const q=this.place(o,r.x/this.w,r.y/this.h,r.side/this.w,r.side/this.h,r.side/this.w)
   return {...q,b:body(q.p,this.aspect)}
  }
  const around=(c,share)=>{
   const side=Math.min(Math.max(this.w,this.h),Math.max(c.tall,3*c.torso)*this.h/share)
   return {x:c.x*this.w-side/2,y:(c.mid??c.y)*this.h-side/2,side}
  }
  do{
   let r
   if(hint){r=around(hint,(this.flip=!this.flip)?.5:.36);hint=null}
   else{r=this.tiles[this.turn];this.turn=(this.turn+1)%this.tiles.length}
   let q=still(r)
   if(q===undefined)return this.held?null:{p:null,world:null,search:{state:'starting',...this.doubt?.t===t&&{unsure:true}}}
   if(q?.b?.loose&&!q.b.whole)q=still(around(q.b,.5))
   if(this.doubt&&q?.b?.trunk&&same(this.doubt.b,q.b,0,this.aspect))this.doubt.agreed++
   const mine=known&&q?.b?.whole&&this.mine(q.b,t)
   if(q?.b?.whole&&(this.held?!mine&&q.b.clear:mine||!strict&&q.b.clear)){
    const agreed=!this.held&&b?.loose&&same(b,q.b,0,this.aspect)
    this.found={b:agreed?b:q.b,t,count:1,since:t,sure:mine,back:mine}
    this.view=agreed?null:this.frame(q.b);this.stale=busy&&!agreed
    if(this.held)this.who=null
    this.held=false;this.odd=null
    return mine?this.give(q,q.b,t,{state:'back',looks}):{p:null,world:null,search:{state:'settling',looks}}
   }
   if(this.held&&mine)this.odd=t
  }while(looks<maxLooks&&this.now()-began<this.budgetMs)
  return this.held?null:{p:null,world:null,search:{state:elsewhere?'other':'looking',looks}}
 }
 settle(got,b,t,view){
  const f=this.found
  if(!b?.loose||!same(f.b,b,t-f.t,this.aspect)||!f.sure&&t-f.since>1500)return null
  const sliding=!view&&apart(f.b,b,this.aspect)>(.04+2.5*(t-f.t)/1000)*b.torso
  f.b=b;f.t=t
  f.count+=sliding?0:b.whole?1:.5
  if(f.count>=steady)f.sure=true
  if(view)this.view=this.widen(b,view)
  if(!f.sure)return {p:null,world:null,search:{state:'settling'}}
  // Positions trail behind while the view is still opening.
  if(view&&!f.back)return {p:null,world:null,search:{state:'zoom',share:view.z}}
  if(!this.view){this.found=this.doubt=null;this.held=true}
  return this.give(got,b,t,view?{state:'zoom',share:view.z}:null)
 }
 give(q,b,t,search){
  this.who={b,t};this.other=null
  return {p:q.p,world:q.world,search}
 }
 // The tracker expects the body near where it last appeared, so a view that
 // is about to leave the picture's edge opens in smaller steps.
 widen(b,view){
  for(let k=1.25;;k=1+(k-1)*.7){
   const next=this.frame(b,view.z*k)||{x:0,y:0,z:1}
   const shift=Math.hypot(((b.x-next.x)/next.z-(b.x-view.x)/view.z)*this.aspect,(b.mid-next.y)/next.z-(b.mid-view.y)/view.z)
   if(k<1.03||shift<.12*b.tall/next.z)return next.z===1?null:next
  }
 }
 // The part of the picture that shows this body at about today's size.
 frame(b,z=Math.max(b.tall,3*b.torso)/.42){
  if(z>=1)return null
  return {x:clamp(b.x-z/2,0,1-z),y:clamp(b.mid-z/2,0,1-z),z}
 }
}
