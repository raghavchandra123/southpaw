import {palettes,vermilion} from './fighters.js?v=60'
// Everything a kick looks like. Leg and burst go behind his own gloves, the
// call goes in front of them.
const ink='#0e1020',bone='#fff0c0',ice='#7df3ea',gold='#ffcf72'
const skin={base:'#572131',flesh:'#b44d30',warm:'#fa8840',rim:'#ffce70'}
const {PI,sin,cos,min,max,hypot,atan2}=Math
const cap=n=>max(0,min(1,n)),ease=n=>cap(n)**2*(3-2*cap(n)),mix=(a,b,n)=>a+(b-a)*n
const fit=w=>min(1,w/735)

// A boxing boot seen from above and behind, toes away from him. Origin at the
// ball of the foot, big toe on the left: his right one.
function boot(p,x,y,size,side,angle){
 const {start,end,path,stroke}=p,[main,dark,mid,hi,light]=palettes[p.ownKit]||vermilion
 start(x,y,size*side,size,angle*side)
 path('M-46 214L-50 150L-37 96L-39 52L-62 8Q-74 -30 -60 -62Q-44 -98 -8 -98Q34 -96 58 -58Q74 -28 68 8L49 56L43 98L57 150L55 214Z',bone,ink,9)
 path('M-41 212L-45 151L-31 97L-33 50L-53 6Q-64 -30 -51 -57Q-37 -87 -7 -87Q29 -84 48 -52Q61 -26 57 5L41 54L35 98L51 151L49 212Z',dark)
 path('M-41 212L-45 151L-31 97L-33 50L-53 6Q-64 -30 -51 -57Q-37 -87 -7 -87Q22 -85 38 -62L30 -8L14 52L12 104L22 212Z',main)
 path('M-53 2Q-63 -30 -50 -57Q-37 -85 -7 -86Q9 -85 20 -79Q-14 -72 -26 -44L-31 10L-22 52L-23 98L-34 150L-32 212H-41L-45 151L-31 97L-33 50Z',hi)
 path('M-51 -36Q-42 -78 -8 -80Q-32 -66 -38 -38L-43 -14Z',light)
 path('M57 2L41 54L35 98L51 151L49 212H33L35 154L22 100L27 52L46 6Z',mid)
 path('M-21 -26Q-1 -40 20 -25L14 46L13 96L22 150V214H-20V150L-15 96L-16 46Z',ink)
 path('M-13 -18Q0 -26 12 -17L7 46L7 96L14 152V214H-12V152L-8 96L-9 46Z',mid)
 stroke('M-22 -10L19 10M20 -12L-19 12M-20 26L16 44M17 24L-18 46M-17 62L14 78M14 60L-17 80M-17 98L14 116M14 96L-18 118M-20 136L18 156M18 134L-21 158',6.5,bone)
 path('M37 104L46 100L53 138L42 142ZM39 150L52 146L52 160L40 164ZM39 172L52 168L51 184L39 186Z',bone)
 path('M-58 164Q0 188 62 162L60 206Q0 230 -55 208Z',bone,ink,6)
 path('M-57 170L-26 179L-25 214L-54 206Z','#987b70')
 stroke('M-52 184Q2 206 57 182',2.4,dark)
 end()
}
// Shin, knee and thigh from the ankle down to where his own leg leaves the picture.
function shin(p,ax,ay,kx,ky,a,b,side){
 const {start,end,shape,oval}=p,d=max(5,hypot(kx-ax,ky-ay))
 start(ax,ay,side,1,atan2(ky-ay,kx-ax)-PI/2)
 const pts=(l,r,m)=>[-l,-8,-m*l,d*.42,-r,d,r,d,m*l,d*.36,l,-8]
 shape(pts(a+7,b+8,1.36),ink);shape(pts(a,b,1.34),skin.base)
 shape([-a*.72,-6,-a*.98,d*.42,-b*.62,d,b*.5,d,a*.72,d*.4,a*.5,-6],skin.flesh)
 shape([-a*.78,-6,-a*1.16,d*.42,-b*.8,d,-b*.42,d,-a*.5,d*.44,-a*.36,-6],skin.warm)
 shape([-a*.88,-4,-a*1.24,d*.42,-a*1.06,d*.44,-a*.7,-4],skin.rim)
 shape([a*.1,d*.04,a*.34,d*.5,a*.04,d*.86,a*.02,d*.4],skin.base)
 oval(0,d,b*1.12+8,b*1.02+8,ink);oval(0,d,b*1.12,b*1.02,skin.base);oval(-b*.1,d-b*.04,b*.94,b*.86,skin.flesh)
 shape([-b*.9,d+b*.1,-b*.78,d-b*.52,-b*.1,d-b*.86,b*.3,d-b*.74,-b*.3,d-b*.48,-b*.56,d+b*.06],skin.warm)
 end()
}
function leg(p,map,l){
 const {side,lift,reach:r}=l,{width:w}=map,u=min(1,w/945),f=fit(w)
 const at=r>0?map.resolve(l.anchor)??l:null,go=at&&Number.isFinite(at.x+at.y)?r:0
 const up=ease(lift)
 const homeX=side*mix(300,205,up)*u,homeY=mix(1190,742,up)
 const size=mix(1.62*u,1.14*f,go),bow=4*go*(1-go)
 const x=go?mix(homeX,at.x+side*8*f,go)+side*46*bow*u:homeX,y=go?mix(homeY,at.y+26*f,go):homeY
 const kx=side*mix(mix(360,262,up),205,go)*u,ky=mix(mix(1500,1130,up),1010,go)
 const turn=atan2(kx-x,ky-y)*-1,ax=x-sin(turn)*170*size,ay=y+cos(turn)*170*size
 if(l.age!==null&&l.age<150&&go>.25)streak(p,homeX,homeY,x,y,side,size,1-l.age/150)
 shin(p,ax,ay,kx,ky,50*size,mix(104,112,go)*u,side)
 boot(p,x,y,size,side,(turn+side*.1*(1-go))*side)
}
function streak(p,x0,y0,x,y,side,size,n){
 const {c,start,end,shape}=p,d=hypot(x-x0,y-y0)+240
 start(x,y,1,1,atan2(y0-y,x0-x)-PI/2)
 c.globalAlpha=.8*n
 for(const [at,len,wide,col] of [[-92,1,13,bone],[96,.86,15,gold],[-122,.6,9,gold],[126,.5,8,bone]])
  shape([at*size,-10,(at+wide)*size,40,(at+wide*.4)*size,d*len,(at-wide*.5)*size,60],col)
 end()
}
// Flat jagged star, wider and squarer than the thin rays of a glove.
const spikes=(n,far,near,turn=0)=>Array.from({length:2*n},(_,i)=>{
 const a=turn+i*PI/n,r=i%2?near:far*(.86+.2*sin(i*7.3));return [r*sin(a),-r*cos(a)]}).flat()
function burst(p,map,l,calm){
 const huge=l.level==='huge',touch=l.level==='touch',life=huge?250:touch?150:230,age=l.age-(calm?0:40)
 if(!(age>=0&&age<life))return
 const at=map.resolve(l.anchor)??l
 if(!Number.isFinite(at.x+at.y))return
 const {c,start,end,shape}=p,u=age/life,f=fit(map.width),[outer,inner]=l.braced?['#7e93b3','#dfe9f7']:['#ff6a2b','#fff3c4']
 const open=calm?.9:(.55+.45*ease(age/60))*(1-.45*ease((u-.35)/.65)),size=(huge?1.02:touch?.46:.72+.24*cap(l.power))*open*f
 start(at.x,at.y,size*1.14,size*.84)
 c.globalAlpha=1-ease(calm?(u-.4)/.6:(u-.72)/.28)
 shape(spikes(11,236,128,.1),ink);shape(spikes(11,220,122,.1),outer);shape(spikes(9,164,96,.32),inner)
 end()
 if(!huge||calm)return
 start(at.x,at.y,f)
 c.globalAlpha=(1-u)**1.3;c.lineWidth=30*(1-u);c.strokeStyle=ink;c.beginPath();c.ellipse(0,0,120+330*ease(u*1.3),84+140*ease(u*1.3),0,0,2*PI);c.stroke()
 c.lineWidth=17*(1-u);c.strokeStyle=inner;c.stroke()
 end()
}
export function paintLegs(p,map,k,{calm=false}={}){
 for(const l of k.legs??[])if(l.age!==null)burst(p,map,l,calm)
 for(const l of k.legs??[])leg(p,map,l)
}

// Where a kick goes: teal, with the boot on it. It lights up while one is asked.
const lit=k=>k.call?ease(k.call.age/140):0,struck=k=>k.age<210&&k.hit?1-k.age/210:0
export function kickZone(p,k){
 const {c,start,end,path,rect}=p,on=lit(k),hit=struck(k)
 path('M-133 103H133V209H-133Z','#174a52',ink,5)
 path('M-133 103H-96L-104 209H-133Z','#2c8a8c');path('M70 103H133V209H84Z','#0f3039')
 if(on||hit){c.save();c.globalAlpha=max(on,hit);rect(-131,105,262,102,hit?'#fff0ca':ice);c.restore()}
 for(const y of [112,196])for(let x=-125;x<128;x+=26)rect(x,y,14,4,on?'#174a52':'#7fd6d0')
 if(!on)for(const side of [-1,1]){start(side*92,156,-side*.5,.5,side*.34);mark(p,ice,ink,8);end()}
}
export function kickShield(p,{x,y,size,drop,back},k){
 const {c,start,end,path,shape,stroke}=p,on=lit(k),hit=struck(k),hip=-70-drop
 start(x,y,size*(1+.05*back),size*(1-.12*back))
 c.strokeStyle=ink;c.lineWidth=6
 for(const i of [-1,1]){shape([190*i,hip,108*i,-44,108*i,4,196*i,hip+44],'#0f3039');c.stroke()}
 path('M-94 -76H94Q126 -74 126 -40V38Q126 74 92 76H-92Q-126 74 -126 38V-40Q-126 -74 -94 -76Z','#174a52',ink,9)
 path('M-92 -68H40L-6 68H-90Q-118 66 -118 36V-38Q-118 -66 -92 -68Z','#1f6f74')
 path('M-92 -68H-40L-92 40L-118 36V-38Q-118 -66 -92 -68Z','#3aa3a1')
 if(on||hit){c.save();c.globalAlpha=max(on,hit);path('M-92 -68H92Q118 -66 118 -38V36Q118 66 90 68H-90Q-118 66 -118 36V-38Q-118 -66 -92 -68Z',hit?'#fff0ca':ice);c.restore()}
 stroke('M-98 -52Q0 -60 98 -52M-98 52Q0 60 98 52',4,on?'#174a52':'#7fd6d0')
 if(!on){start(-4,4,.7,.7,-.3);mark(p,'#2c8a8c');end()}
 end()
}
// The sign for a kick: a boxing boot from the side, toes to the right.
export function mark(p,fill,line=ink,wide=7){
 const {path,stroke}=p
 path('M-34 -52L12 -58L17 -22Q23 -8 44 -5Q66 -1 70 18L71 38Q71 46 62 46H-32Q-41 46 -40 36L-37 6Q-29 -22 -34 -52Z',fill,line,wide)
 path('M-40 30H71L71 38Q71 46 62 46H-32Q-41 46 -40 36Z',line)
 path('M-35 -44L13 -50L14 -40L-34 -33Z',line)
 stroke('M4 -30L17 -26M4 -19L20 -14M8 -8L27 -3',5,line)
}
export function paintCall(p,map,k,{calm=false}={}){
 const {call}=k,{body,chest,head}=map.centers(),at=map.shield??body??chest??head
 if(!call||!at)return
 const {c,start,end,oval}=p,f=fit(map.width),side=call.leg==='left'?-1:1
 const beat=calm?.5:.5+.5*cos(call.age/120),pop=calm?1:ease(call.age/140),r=74
 start(at.x+side*24*f,at.y+(map.shield?40*(1-map.shield.down)*f:0),f*pop*(1+.05*beat))
 oval(0,0,r+16,r+16,ink);oval(0,0,r,r,'#123039')
 c.lineWidth=11;c.strokeStyle='#2b4a55';c.beginPath();c.arc(0,0,r+3,0,2*PI);c.stroke()
 c.strokeStyle=ice;c.beginPath();c.arc(0,0,r+3,-PI/2,-PI/2+2*PI*call.left);c.stroke()
 const swing=calm?.7:ease((call.age%760)/200)*(1-ease(((call.age%760)-330)/300))
 start(side*(20-26*swing),16-20*swing,-side*.82,.82,side*(.04+.5*swing));mark(p,ice,ink,7);end()
 end()
}
// What is under his shorts and the coach's knees. A low or narrow picture shows it
// once a kick has lifted them off its bottom edge.
export const thighs=(p,skin)=>{
 p.path('M-200 640L-240 1040H-96L-24 650ZM204 640L242 1040H98L36 650Z',skin[3],ink,8)
 p.path('M-186 690L-214 1040H-168L-120 690ZM60 690L112 1040H150L128 690Z',skin[0])
}
export const shins=p=>p.path('M-188 640L-236 1100H-58L-34 640ZM196 640L242 1100H64L38 640Z','#132232','#090f20',8)
// The whole man goes back from the kick and doubles over at the belt.
export function knockBack(c,x,y,way,{back,fold}){
 const away=1-.13*back,belt=y+290
 c.translate(x+34*way*back,470);c.scale(away,away);c.translate(-x,-470)
 c.translate(x,belt);c.scale(1+.03*fold,1-.17*fold);c.translate(-x,-belt)
}
