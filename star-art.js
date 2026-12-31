import {corners,surface} from './star-shape.js?v=60'

// How dark the room is before the first star. Turn this down if the
// projector makes the start of a round look muddy.
const darkness=.35
const ink='#05090f',ice='#7df3ea',pace='#6cc4ff',TAU=Math.PI*2
const lights={amber:['#ffb04a','#f2612b','255,140,50'],gold:['#ffdf6b','#ffa61f','255,196,70'],white:['#fffdf0','#ffd768','255,226,150']}
const cap=n=>Math.max(0,Math.min(1,n))
const hop=n=>n<.72?(n/.72)**2:1-.16*Math.sin((n-.72)/.28*Math.PI)
let star
function trace(){
 if(star)return star
 star=new Path2D()
 corners.forEach(([x,y],i)=>i?star.lineTo(x,y):star.moveTo(x,y))
 star.closePath()
 return star
}
// Far enough out that his own right glove hardly ever covers it, as it would
// at x 430. Squarer screens have no room out there, and his left glove reaches
// far less high and wide.
export const spot=w=>({x:w<1590?145-w/2:650,y:246,R:96})

function glow(c,x,y,r,rgb,strength){
 if(strength<=0)return
 const g=c.createRadialGradient(x,y,r*.12,x,y,r)
 g.addColorStop(0,'rgba('+rgb+','+strength+')');g.addColorStop(1,'rgba('+rgb+',0)')
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function shape(c,x,y,r,fill,edge,line=0){
 c.save();c.translate(x,y);c.scale(r,r)
 if(edge){c.strokeStyle=edge;c.lineWidth=line/r;c.stroke(trace())}
 if(fill){c.fillStyle=fill;c.fill(trace())}
 c.restore()
}
function room(c,w,v){
 const shade=darkness*(1-v.room)*v.dim
 if(shade>.004){c.fillStyle='rgba(4,7,16,'+shade+')';c.fillRect(-w/2,0,w,900)}
 if(v.dawn>0){
  const g=c.createLinearGradient(0,0,0,900*v.dawn)
  g.addColorStop(0,'rgba(255,180,50,.4)');g.addColorStop(1,'rgba(255,140,40,.1)')
  c.fillStyle=g;c.fillRect(-w/2,0,w,900*v.dawn)
 }
}
function lamp(c,{x,y,R},v,calm){
 const {fill,line,lit,white,gold}=v,full=white===5
 const [top,deep,rgb]=lights[lit===5?'white':gold?'gold':'amber']
 const close=fill>=.75&&!full,age=v.since.at(-1)??Infinity
 const flash=calm?.35*cap(1-age/900):cap(1-age/280)
 c.strokeStyle=ink;c.lineWidth=7;c.beginPath();c.moveTo(x,-60);c.lineTo(x,y-R);c.stroke()
 glow(c,x,y,R*(gold||lit===5?2.6:2),rgb,Math.min(.75,.12+.3*fill+(gold?.12:0)+.5*flash))
 shape(c,x,y,R,ink,ink,30)
 shape(c,x,y,R,'#1b2836')
 c.save();c.translate(x,y);c.scale(R,R);c.clip(trace())
 const level=surface(fill),g=c.createLinearGradient(0,-1,0,.9)
 g.addColorStop(0,top);g.addColorStop(1,deep)
 if(fill>0){
  c.fillStyle=g;c.fillRect(-1.1,level,2.2,2.2)
  if(!full){c.fillStyle='#fff3b0';c.fillRect(-1.1,level-.032,2.2,.064)}
 }
 if(line!==null){
  const at=surface(line)
  c.beginPath();c.moveTo(-1,at);c.lineTo(1,at)
  c.strokeStyle=ink;c.lineWidth=.17;c.stroke()
  c.strokeStyle=pace;c.lineWidth=.092;c.stroke()
 }
 if(flash>0){c.fillStyle='rgba(255,255,255,'+flash+')';c.fillRect(-1.1,-1.1,2.2,2.2)}
 c.restore()
 shape(c,x,y,R,null,close||full?'#fff8dc':gold||lit===5?'#ffe39a':'#c98a4a',close?9:5)
 if(line!==null){
  const tip=x+R+8,at=y+surface(line)*R
  c.beginPath();c.moveTo(tip,at);c.lineTo(tip+27,at-17);c.lineTo(tip+27,at+17);c.closePath()
  c.strokeStyle=ink;c.lineWidth=9;c.lineJoin='round';c.stroke();c.fillStyle=pace;c.fill()
 }
}
function row(c,{x,y,R},v,calm){
 const by=y+119,step=50,s=21
 c.fillStyle='rgba(5,9,15,.84)';c.beginPath();c.roundRect(x-step*2-34,by-31,step*4+68,62,31);c.fill()
 for(let i=0;i<5;i++){
  const sx=x+(i-2)*step,age=v.since[i]??-1,pale=v.since[5+i]??-1
  shape(c,sx,by,s,'#22303f','#75889a',5)
  if(age>=0){
   const u=calm?1:hop(cap(age/360)),from=calm?1:1+2.2*(1-u)
   c.save();if(calm)c.globalAlpha=cap(age/900)
   shape(c,sx+(x-sx)*(1-u),by+(y-by)*(1-u),s*from,'#ffae3d',ink,2)
   c.restore()
  }
  if(pale>=0){
   c.save();c.globalAlpha=calm?cap(pale/900):cap(pale/120)
   glow(c,sx,by,s*2.3,'255,240,180',.75);shape(c,sx,by,s*1.16,'#fffbe6')
   c.restore()
   if(!calm&&pale<380){
    const u=pale/380
    c.strokeStyle='rgba(255,248,214,'+(1-u)+')';c.lineWidth=5;c.beginPath()
    for(let k=0;k<8;k++){const a=k*TAU/8+.2,r=s*(1.3+1.5*u);c.moveTo(sx+Math.cos(a)*r,by+Math.sin(a)*r);c.lineTo(sx+Math.cos(a)*(r+s*.55),by+Math.sin(a)*(r+s*.55))}
    c.stroke()
   }
  }
 }
}
function ring(c,{x,y,R},job,calm){
 const bx=x-R*1.06,by=y+R*.5,r=25,pop=job.done?calm?cap(job.age/900):cap(job.age/220):0
 const size=job.done&&!calm?1+.45*Math.sin(Math.PI*cap(job.age/420)):1
 c.save();c.translate(bx,by);c.scale(size,size)
 c.fillStyle=ink;c.beginPath();c.arc(0,0,r+9,0,TAU);c.fill()
 c.lineWidth=8;c.strokeStyle='#31475a';c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()
 c.strokeStyle=ice;c.beginPath();c.arc(0,0,r,-TAU/4,-TAU/4+TAU*job.part);c.stroke()
 if(job.done){
  c.globalAlpha=pop;c.lineWidth=9;c.beginPath();c.moveTo(-12,1);c.lineTo(-3,11);c.lineTo(13,-11);c.stroke()
 }else if('high' in job)for(const [on,way] of [[job.high,-1],[job.low,1]]){
  c.fillStyle=on?ice:'#56718a';c.beginPath();c.moveTo(-11,way*3);c.lineTo(11,way*3);c.lineTo(0,way*16);c.fill()
 }
 c.restore()
}
// Goes behind the boxer, the bag and the gloves, so it can never cover one.
export function paintStars(c,w,v,{hide=false,calm=false}={}){
 room(c,w,v)
 if(hide)return
 const at=spot(w)
 c.save()
 lamp(c,at,v,calm);row(c,at,v,calm)
 if(v.job)ring(c,at,v.job,calm)
 c.restore()
}
