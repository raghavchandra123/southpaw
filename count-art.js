// The referee's count and the view from the canvas, in the ring's own ink.
const ink='#0e1020',latex='#4fb4dd',dim='#2b7fae',pale='#b9ecff',shirt='#dfe7ee',cuff='#8fa3b4'
const {PI,cos,sin,min}=Math

const joints=[[-43,-62,-.17,118],[-12,-74,-.045,134],[20,-70,.08,122],[49,-52,.22,96]]
function hand(p,n){
 const {c,start,end,path,stroke}=p
 const finger=(x,y,angle,length,width)=>{
  start(x,y,1,1,angle)
  c.lineCap='round'
  for(const [w,col] of [[width+13,ink],[width,latex]]){
   c.strokeStyle=col;c.lineWidth=w
   c.beginPath();c.moveTo(0,18);c.lineTo(0,-length);c.stroke()
  }
  stroke(`M-7 ${10-length*.1}V${-length+4}`,6,pale)
  stroke(`M-10 ${-length*.42}Q0 ${-length*.42+6} 10 ${-length*.42}`,3,dim)
  end()
 }
 if(n>=5)finger(-62,22,-.98,92,33)
 joints.forEach(([x,y,angle,length],i)=>{if(i<n)finger(x,y,angle,length,31)})
 path('M-68 -52Q-60 -88 -6 -90Q54 -90 71 -48L76 34Q72 92 44 118H-42Q-74 86 -76 26Z',latex,ink,7)
 path('M-60 -34Q-52 -72 -14 -76L-26 -30L-40 60L-58 34Z',pale)
 path('M62 -32L66 34Q60 84 38 108H4Q46 70 48 -20Z',dim)
 joints.forEach(([x],i)=>{if(i>=n){start(x,-58);path('M-17 12Q-19 -20 0 -21Q19 -20 17 12Q14 34 0 35Q-15 34 -17 12Z',latex,ink,5);stroke('M-8 -8Q0 -14 8 -8',4,pale);end()}})
 if(n<5)path('M-70 34Q-60 6 -26 14L14 24Q30 34 16 46L-24 52Q-46 70 -66 62Z',latex,ink,6)
 path('M-52 112H52L60 156H-60Z',cuff,ink,7)
}

export function drawFingers(p,w,{n,pop}){
 if(!n)return
 const {c,start,end,shape}=p,fit=min(1,w/1100),x=min(w*.27,470),y=412
 const s=fit*(1.02+.16*pop**2)
 start(x,y,s,s,.1)
 p.glow(0,-20,300,'#071020c4','#07102000')
 if(pop>.45){
  c.globalAlpha=(pop-.45)*1.5
  c.strokeStyle='#fff7d2';c.lineWidth=9*pop
  c.beginPath();c.arc(0,-34,176+150*(1-pop),0,2*PI);c.stroke()
  c.globalAlpha=1
 }
 shape([-66,150,66,150,250,980,-40,980],ink)
 shape([-57,150,57,150,238,980,-28,980],shirt)
 shape([24,150,57,150,238,980,140,980],cuff)
 hand(p,n)
 end()
}

// Drawn only. The round ignores punches while the picture is tipped over.
export function drawFloor(canvas,p,w,{tilt,lids},still){
 const {c}=p,W=canvas.width,H=canvas.height
 if(tilt>.004&&!still){
  const q=min(.13,.23*H/W)*tilt,s=1+.36*tilt
  c.save()
  c.setTransform(s*cos(q),s*sin(q),-s*sin(q),s*cos(q),W/2,H*(.5+.06*tilt))
  c.drawImage(canvas,-W/2,-H/2)
  c.setTransform(1,0,0,1,0,0)
  c.globalAlpha=.34*tilt
  c.drawImage(canvas,H*.02*tilt,-H*.006*tilt)
  c.restore()
 }
 if(lids<=.01)return
 c.save()
 c.globalAlpha=min(1,lids*5)
 c.fillStyle='#04060c'
 c.beginPath();c.rect(-w/2,0,w,900)
 c.ellipse(0,440,w*.74,Math.max(1,650*(1-lids)),0,0,2*PI)
 c.fill('evenodd')
 c.restore()
}

export function drawDazed(p,t,groggy,front){
 const {start,end,shape}=p
 if(groggy<.45)return
 p.c.save()
 p.c.globalAlpha=min(1,(groggy-.45)*5)
 for(let i=0;i<4;i++){
  const a=t*.0048+i*PI/2
  if(sin(a)>0!==front)continue
  const k=.8+.28*sin(a)
  start(118*cos(a),-118+27*sin(a),k,k,t*.003+i)
  for(const [r,col] of [[25,ink],[18,'#ffd35e']])shape(Array.from({length:10},(_,j)=>{const m=j%2?r*.42:r;return [m*sin(j*PI/5),-m*cos(j*PI/5)]}).flat(),col)
  end()
 }
 p.c.restore()
}
