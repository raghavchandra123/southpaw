// Logical ring coordinates, shared by training contact tests, journal replay
// and the painted equipment. The pendulum and pads use active play time.
import {kickZone,kickShield,shins} from './kick-art.js?v=60'
import {shieldAt} from './kick-shield.js?v=60'
const fit=w=>Math.min(1,w/735)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const {hypot,cos,sin}=Math
const sway=time=>[13*sin(time*.00173),6*cos(time*.00307)]
export const training=new Set(['bag','pads','pair','ladder'])
export const mapVersion=kind=>kind==='bag'?3:6
export function trainingMap(width,t,{kind,v=mapVersion(kind),time=0,swing=0,pattern=0,seq=0,lastPad=null,lastHeight=null,window=0,shield:down=0}){
 const s=fit(width),cy=(1-s)*375
 const bag=kind==='bag',dual=kind==='pair',belt=kind==='ladder'
 const advance=dual&&(v===4||v===6),assist=v===6&&!bag
 const top=advance?[304,480,586]:v===2||(!dual&&!belt)?[318,464,605]:[318,464,570]
 // Breathe between transitions so a jab and its follow-up arrive at
 // the pads the player actually saw. Contact never teleports a pad.
 const period=dual?5900:belt?3600:4070
 const phase=Math.floor(time/period)
 const x=clamp((time%period-(period-590))/590,0,1)
 const u=x*x*(3-2*x)
 const level=(n,i)=>{
  // Preserve the geometry of existing saved rounds. On new pads,
  // move one mitt at a time so the player can track the next target.
  if(v===2){
   if(dual)return n===0?0:[0,0,1,1,0,1,2,1,0,0,0,0][((pattern+n)%6)*2+i]
   return (n+pattern+i*(belt?2:1))%3
  }
  if(dual)return n===0?0:[0,0,0,1,0,2,1,2,2,2,2,1,2,0,1,0,1,1][((pattern+n)%9)*2+i]
  return [0,1,0,2,1,2,1,0,2,0,2,1][((pattern+n)%6)*2+i]
 }
 const gloves=bag?[{x:swing*s,y:cy+457*s,rx:137*s,ry:303*s,id:0}]:
  [-1,1].map((side,i)=>{
   const y0=top[level(phase,i)],y1=top[level(phase+1,i)]
   if(advance){
    // Raise the high pad clear of the chest. Present low pads nearer
    // to the boxer. The painted surface and hit ellipse always agree.
    const row=y0+(y1-y0)*u
    const near=clamp((row-480)/106,0,1),rx=84+14*near
    return {x:s*(side*(rx+1)+8*sin(time*.00185+pattern+i)),
     y:cy+s*(row+8*cos(time*.003+1.4*i)),rx:s*rx,ry:s*(98+32*near+5*clamp((480-row)/176,0,1)),id:i}
   }
   return {x:s*(side*(belt?85:79)+14*sin(time*.00185+pattern+i)),
    y:cy+s*(y0+(y1-y0)*u+12*cos(time*.003+1.4*i)),rx:s*(belt?74:78),ry:s*(belt?91:98),id:i}
  })
 const shield=bag?null:shieldAt(down,s,cy,sway(time))
 function nearest(x,y){
  let best
  for(const g of gloves){
   // A bag has straight flanks, rounded corners and a long vertical seam.
   const cx=bag?clamp(x,g.x-g.rx+42*s,g.x+g.rx-42*s):g.x
   const cy=bag?clamp(y,g.y-g.ry+42*s,g.y+g.ry-42*s):g.y
   const dx=x-cx,dy=y-cy,rx=bag?42*s:g.rx,ry=bag?42*s:g.ry
   const k=Math.max(1,hypot(dx/rx,dy/ry))
   const px=cx+dx/k,py=cy+dy/k,d=hypot(x-px,y-py)
   if(!best||d<best.d)best={g,d,x:px,y:py}
  }
  return best
 }
 // The side of the punch picks the pad, then the other pad gets a chance.
 // Height only says how far off it was, with more room above a low pad: a
 // camera looking up from the floor reads a fist going down as higher than
 // it really went.
 function meant(x,y,hand){
  const lean=hand==='right'?20:hand==='left'?-20:0,first=x/s+lean<0?0:1
  return [first,1-first].map(i=>gloves[i]).find(g=>{
   const low=clamp(((g.y-cy)/s-318)/287,0,1),spare=y<g.y?60+100*low:90
   return (Math.abs(x-g.x)/(g.rx+55*s))**3+(Math.abs(y-g.y)/(g.ry+spare*s))**3<=1
  })
 }
 const zone=y=>(y-cy)/s<401?'head':(y-cy)/s<545?'chest':'body'
 const centers=()=>Object.fromEntries(['head','chest','body'].map((key,i)=>[key,
    bag?{x:gloves[0].x,y:top[i]*s+cy}:gloves.find(g=>zone(g.y)===key)||null]))
 return {width,t,kind,gloves,shield,centers,zone,lastPad,lastHeight,window,time,
  equipment:{v,width,t,kind,time,swing,pattern,seq,...(shield?.down?{shield:down}:{})},
  hit(x,y,radius=0,hand=null){
   const q=nearest(x,y),valid=Number.isFinite(x+y+radius)&&radius>=0
   const near=assist&&valid&&q.d>radius?meant(x,y,hand):null
   if(near){
    const dx=x-near.x,dy=y-near.y,k=.6/Math.max(1,hypot(dx/near.rx,dy/near.ry))
    const u=dx*k,v=dy*k
    return {x:near.x+u,y:near.y+v,zone:zone(near.y),hand:null,blocked:false,pad:near.id,assisted:true,
     distance:hypot(dx-u,dy-v),anchor:{id:near.id,u,v}}
   }
   if(!valid||q.d>radius)return {x,y,zone:'miss',blocked:false,anchor:null}
   const g=q.g
   return {x:q.x,y:q.y,zone:zone(bag?q.y:g.y),hand:null,blocked:false,pad:g.id,distance:q.d,
    anchor:{id:g.id,u:q.x-g.x,v:q.y-g.y}}
  },
  missDirection(x,y){
   const q=nearest(x,y)
   return Math.abs(x-q.x)>Math.abs(y-q.y)?x<q.x?'Left':'Right':y<q.y?'High':'Low'
  },
  resolve(a){
   const g=a&&(a.id==='shield'?shield:gloves[a.id])
   return g?{x:g.x+a.u,y:g.y+a.v}:null
  }
 }
}
// Worn, it is behind the mitts. Dropped, it is in front of them.
function belly(p,{shield:{x,y,rx,down}},scale,jolt,kick){
 const push=jolt?.push??0,back=jolt?.pad==='shield'?push:0
 kickShield(p,{x:x+34*scale*back*(jolt?.side??0),y:y-10*scale*push,size:rx/122,drop:92*down,back},kick)
}
function coach(p,map,scale,jolt,kick){
 const {start,end,oval,path,shape,stroke,rect,hatch,grad}=p
 const ink='#090f20',dark='#132232',lit='#375167'
 const t=map.time*.001,level=(1-scale)*375,[drift,rise]=sway(map.time)
 const push=jolt?.push??0,back=jolt?.pad==='shield'?push:0
 const lean=drift+34*push*(jolt?.side??0),bob=rise-10*push
 start(0,level,scale)
 if(back){p.c.translate(0,430);p.c.scale(1-.1*back,1-.1*back);p.c.translate(0,-430)}
 start(lean,340+bob)
 if(kick)shins(p)
 // Club tracksuit and chest protector.
 path('M-129 232L-194 707L-31 692L0 403L42 720L203 705L134 229Z',dark,ink,8)
 path('M-151 552L-93 254L-113 464L-119 420ZM109 456L97 280L146 537L119 424Z',lit)
 path('M-36 -72L-139 -25L-177 15L-127 248L-139 319L-37 337L114 323L131 254L171 3L124 -21L52 -59Z',
  grad(-151,0,141,0,'#446374','#213646','#142331','#0c1424'),ink,9)
 path('M-113 163L-82 102L-16 126L58 86L43 181L11 264L-98 263Z','#111a28')
 path('M-87 -32L-53 -64L-33 29L-117 102L-113 13ZM98 -39L79 -55L21 34L137 130L128 3Z',lit)
 path('M-39 -71L-46 -17L5 39L49 -21L40 -69Z','#995745',ink,7)
 path('M-103 -17L-42 -54L9 57L61 -55L124 -19L87 -18L11 102L-64 -20Z','#243446',ink,6)
 stroke('M-99 -25L-58 -43L3 77L74 -38L115 -13M1 77L1 319',3,'#9dbfc1')
 path('M37 78L63 69L86 78L79 110L62 121L40 105Z','#ab734c',ink,4)
 stroke('M-103 157Q3 186 111 154',3,'#597184')
 for(let i=0;i<4;i++){start(0,169+i*38);stroke('M-111 0L-29 8L81 2',4,ink);end()}
 // Face deliberately stays in shadow behind the focus mitts.
 start(0,-99,.83,.87,.04*sin(t)+.16*push*(jolt?.side??0))
 path('M-60 -19Q-65 -86 0 -83Q71 -77 63 -6L56 42L22 83L-19 84L-56 42Z','#874638',ink,7)
 path('M-45 -12L14 -17L3 1L-1 22L-20 43L-22 61L-46 31Z','#ba6747')
 path('M-61 -24L-41 -53L42 -56L66 -16L11 8L-8 7L-55 -4Z','#331f25')
 path('M-44 -6L-17 -8L-23 -3ZM18 -7L44 -9L26 -3Z','#d7d4ae')
 path('M2 -5L-9 18L10 22L11 14L6 14Z','#bc7557',ink,3)
 path('M-58 12L-37 32L-17 31L-4 26L13 26L30 34L56 15L48 57L19 86L-24 83L-48 53Z','#48505a',ink,5)
 hatch(-43,39,5,18,6,4,'#90a0a0');hatch(6,57,5,14,9,5,lit)
 stroke('M-19 42L16 41',5,ink)
 path('M-63 -29Q-63 -99 -3 -95Q60 -98 68 -31Z','#223444',ink,6)
 path('M-80 -22Q-42 -51 50 -37L79 -25L77 -13L-83 -16Z',lit,ink,7)
 path('M-15 -59L1 -76L15 -58L0 -65Z','#d29262')
 stroke('M-68 -29L-32 -38L-14 -38',4,'#a7c3bd')
 end();end()
 if(kick&&!map.shield.down){start(0,-level/scale,1/scale);belly(p,map,scale,jolt,kick);end()}
 for(const g of map.gloves){
  const side=g.id===0?-1:1
  const hit=jolt?.pad===g.id?push:0
  const tx=g.x/scale+side*30*hit,ty=(g.y-level)/scale-26*hit
  const sx=lean+side*141,sy=352+bob
  const ex=side*(210+16*cos(t+side)),ey=clamp(ty+85,438,508)
  // Each bent arm follows the mitt. The padded sleeve ends at the wrist.
  for(const [x1,y1,x2,y2,thickness] of [[sx,sy,ex,ey,43],[ex,ey,tx,ty,37]]){
   const d=hypot(x2-x1,y2-y1)
   start(x1,y1,side,1,Math.atan2(y1-y2,x2-x1)*-1-Math.PI/2)
   const r=thickness
   oval(0,0,r+4,r+4,ink);rect(-r-4,0,2*r+8,d,ink);oval(0,d,r+4,r+4,ink)
   oval(0,0,r,r,dark);rect(-r,0,2*r,d,dark);oval(0,d,r,r,dark)
   shape([r,-4,r,d,r-31,d*.81,r-16,d*.44,r-31,11],lit)
   rect(r-9,0,4,d,'#8da399')
   end()
  }
 }
 end()
}

export function paintEquipment(p,map,s,jolt=null){
 const {start,end,rect,oval,stroke,path,grad,hatch,shape}=p,ink='#090f20',gold='#ffcf72'
 const fitX=fit(map.width)
 const hitAge=Math.min(s.leftPunch??9999,s.rightPunch??9999)
 const kicked=s.kick?.age<210?s.kick.hit?.pad:null,flash=Math.max(0,1-Math.min(hitAge,s.kick?.age??9999)/210)
 if(jolt)jolt={...jolt,pad:(s.hitLimb==='foot'?s.kick?.hit:s.contacts?.[s.hitHand])?.pad}
 if(map.kind!=='bag')coach(p,map,fitX,jolt,s.kick)
 for(const g of map.gloves){
  const fresh=flash&&(kicked===g.id||['left','right'].some(k=>s[k+'Punch']<210&&s.contacts?.[k]?.pad===g.id))
  const hit=jolt?.pad===g.id?jolt.push:0
  start(g.x,g.y,fitX,fitX)
  if(map.kind==='bag'){
   const root=-g.x/fitX
   if(jolt){
    // Swing about the hook in the ceiling, and away from the fist.
    p.c.translate(root,-521)
    p.c.rotate(-.115*jolt.side*jolt.sway)
    p.c.scale(1-.06*hit,1-.035*hit)
    p.c.translate(-root,521)
   }
   for(const i of [-1,1]){
    const dx=root-i*84,dy=-521
    const len=hypot(dx,dy+300)
    start(84*i,-275,1,1,Math.atan2(dx,dy*-1-275))
    for(let k=0;k<len/21+4;k++){
     oval(0,-19*k,10,17,ink)
     oval(0,-19*k,7,13,k%2?'#626678':'#cabba4')
     oval(0,-19*k,3,10,ink)
    }
    end()
   }
   path('M-137 -261 Q-137 -303 -95 -303 H95 Q137 -303 137 -261 V261 Q137 303 95 303 H-95 Q-137 303 -137 261Z',
     grad(-137,0,137,0,'#381627','#e5502b','#962125','#571729','#230f21'),ink,9)
   for(const i of [-1,1]){
    const y=i<0?-283:256
    rect(-127,y,254,29,'#10101e')
    rect(-111,y+5,208,4,'#51444a')
   }
   for(const y of [-201,-51,94,214]){
    rect(-135,y,270,10,ink)
    rect(-112,y+9,180,2,'#ed714a')
    for(let i=-125;i<128;i+=13)rect(i,y+4,8,1.5,'#f8ad80')
   }
   if(s.kick)kickZone(p,s.kick)
   path('M-117 -243L-96 -232L-88 202L-115 240Z','#ffb36350')
   for(const y of [-140,15,153]){
    oval(0,y,42,42,ink);oval(0,y,35,35,fresh?'#fff0ca':gold);oval(0,y,30,30,'#371c26')
    oval(0,y,12,12,'#c87539');oval(0,y,6,6,gold)
    hatch(-89,y+6,5,24,6,4,'#5a2231')
   }
   stroke('M110 -246V250M117 -251V241',4,'#1d1623')
   stroke('M-122 -228L-121 -85M-118 155L-118 223',3,'#ffd274')
  }else{
   const left=g.id===0
   const c=left?'#66e3da':'#ffce68'
   const face=left?-1:1
   start(30*face*hit,-26*hit,g.rx/(76*fitX)*(1-.13*hit),g.ry/(98*fitX)*(1-.13*hit),.24*face*hit)
   const aim=map.kind==='pair'&&map.lastPad!==null||map.kind==='ladder'&&!!map.lastHeight
   const waits=map.lastPad===g.id||map.lastHeight===map.zone(g.y)
   if(aim&&!waits){
    p.glow(0,0,179,'#99fff386','#89fff000')
    oval(0,0,85,107,'#fffada')
    if(map.window){
     rect(-54,-126,108,7,'#0c1d29');rect(-54,-126,108*map.window,7,c)
    }
   }
   if(waits)p.c.globalAlpha=.58
   path('M-48 49L-43 116L40 119L51 38Z','#253344',ink,7)
   oval(0,0,78,100,ink);oval(0,0,71,93,c);oval(0,0,65,85,'#1c2d41')
   oval(0,0,51,66,'#0d1526')
   oval(0,0,32,36,fresh?'#ffffff':c);oval(0,0,24,28,'#1a243b')
   oval(0,0,10,10,c)
   stroke('M-49 -34Q-16 -97 32 -59',4,'#fff8de')
   hatch(-41,53,4,26,5,5,'#584559')
   end()
  }
  if(fresh){p.c.globalAlpha=flash*.5;p.glow(0,0,185,'#ffd5989c')}
  end()
 }
 if(s.kick&&map.shield?.down)belly(p,map,fitX,jolt,s.kick)
}
