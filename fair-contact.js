// What a punch meets on the opponent. An arm he is not holding up only stops
// it when that arm hides most of his head or most of what the punch is going
// for, as an attacking glove does, or when nothing is right behind it. A punch
// the camera reads just outside him lands on the nearest part of him.
export const reach=60
const samples=14
const raised=(guard,arm)=>guard[+(arm==='right')]

function hides(map,hand,zone){
 const id=zone==='head'?'head':'trunk'
 const {m,points}=map.layers.find(l=>l.id===id)
 const xs=points.map(([x,y])=>m.a*x+m.c*y+m.e),ys=points.map(([x,y])=>m.b*x+m.d*y+m.f)
 const left=Math.min(...xs),top=Math.min(...ys)
 const w=(Math.max(...xs)-left)/samples,h=(Math.max(...ys)-top)/samples
 let shown=0,hidden=0
 for(let i=.5;i<samples;i++)for(let j=.5;j<samples;j++){
  const x=left+w*i,y=top+h*j
  if(map.hit(x,y,0,null,l=>l.id===id).zone!==zone)continue
  shown++
  if(map.hit(x,y,0,null,l=>l.hand===hand).blocked)hidden++
 }
 return hidden>shown/2
}

// Pads and bags have no arms and bring their own allowance.
export function fairContact(map,{x,y},{hand,guard,reach}){
 const met=map.hit(x,y,12,hand)
 if(!map.layers||!met)return met
 const rule={guard:[...guard],reach}
 if(met.zone!=='miss'&&(!met.blocked||raised(guard,met.hand)))return {...met,rule}
 const land=counts=>{
  const under=map.hit(x,y,12,hand,counts)
  if(under.zone!=='miss')return under
  if(met.blocked)return met
  const near=map.closest(x,y,counts)
  return near.distance<=reach?{...near,assisted:true}:met
 }
 const open=land(l=>!l.block||raised(guard,l.hand))
 const low=['chest','body'].includes(open.zone),hiding={}
 const solid=arm=>raised(guard,arm)||(hiding[arm]??=hides(map,arm,'head')||low&&hides(map,arm,open.zone))
 const end=land(l=>!l.block||solid(l.hand))
 return {...end,...(met.blocked&&end.hand!==met.hand?{through:met.hand}:{}),rule}
}
