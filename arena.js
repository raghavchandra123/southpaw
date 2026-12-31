import {room,audience,floors} from './venues.js?v=60'
import {trainingMap,paintEquipment} from './equipment.js?v=60'
import {glovePosition} from './gloves.js?v=60'
import {paintStars} from './star-art.js?v=60'
import {opponent,palettes,vermilion} from './fighters.js?v=60'
import {arenaTargets} from './aim.js?v=60'
import {breathless,heave} from './winded.js?v=60'
import {snap,sway} from './jolt.js?v=60'
import {drawFingers,drawFloor,drawDazed} from './count-art.js?v=60'
import {paintLegs,paintCall,knockBack,thighs} from './kick-art.js?v=60'
import {shove} from './kick-motion.js?v=60'
// Original vector artwork for Southpaw. Logical viewport height is 900 units.
// The arena is rendered once per view size. Only the articulated fighters,
// dust, hit marks and camera motion need to be redrawn every frame.
const scenes=new WeakMap(),paths=new Map()
const ink='#0e1020',bone='#fff0c0',tan='#b44d30',fire='#fa8840',edge='#ffce70',deep='#572131',shade='#2a192b'
const {sin,cos,PI,atan2,hypot,max,min}=Math
const cap=n=>min(1,max(0,n)),ease=n=>cap(n)**2*(3-2*cap(n))
const pulse=(age,rise,fall)=>age>=0?ease(age/rise)*(1-ease((age-rise)/fall)):0
const impactPower=n=>Number.isFinite(n)?cap(n):1
const torsoHit=zone=>zone==='body'||zone==='chest'
function painter(c){
 c.lineCap='round';c.lineJoin='round'
 const start=(x=0,y=0,s=1,b=s,q=0)=>{c.save();c.translate(x,y);if(q)c.rotate(q);c.scale(s,b)}
 const end=()=>c.restore()
 const rect=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)}
 const line=(s,col,w=2)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke(s)}
 const path=(s,col,outline,w=3)=>{
  let u=paths.get(s)
  if(!u){u=new Path2D(s);paths.set(s,u)}
  if(col){c.fillStyle=col;c.fill(u)}
  if(outline)line(u,outline,w)
 }
 const stroke=(s,w=2,col=ink)=>path(s,null,col,w)
 const shape=(pts,col)=>{c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fillStyle=col;c.fill()}
 const oval=(x,y,a,b,col,r=0)=>{c.beginPath();c.ellipse(x,y,a,b,r,0,2*PI);c.fillStyle=col;c.fill()}
 const grad=(x,y,x2,y2,...cs)=>{let g=c.createLinearGradient(x,y,x2,y2);cs.forEach((s,i)=>g.addColorStop(i/(cs.length-1),s));return g}
 const glow=(x,y,r,col,outer='#ffd69600')=>{const g=c.createRadialGradient(x,y,.01,x,y,r);g.addColorStop(0,col);g.addColorStop(1,outer);rect(x-r,y-r,r*2,r*2,g)}
 const hatch=(x,y,n=4,w=14,h=4,d=4,col=ink)=>{for(let i=0;i<n;i++){const dy=i*d;shape([x,y+dy,x+w*(1-i/n),y+dy-h,x+1,y+dy+1.6],col)}}
 return {c,start,end,rect,line,path,stroke,shape,oval,grad,glow,hatch}
}

function backdrop(ctx,w,place){
 const {c,start,end,rect,path,stroke,shape,oval,grad,glow}=painter(ctx)
 let seed=3004
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const h=w/2
 if(!room(painter(ctx),place,h,rand)){
 rect(-h,-120,w,1140,grad(0,20,0,810,'#090f19','#233849','#885047','#111120'))
 for(let j=-Math.ceil(h/231);j<=Math.ceil(h/231);j++){
  start(j*231,106+Math.abs(j)*18)
  path('M-98 390V129 Q-98 8 0 8 Q98 8 98 129V390Z','#141d2b','#52606a',8)
  path('M-86 390V129Q-86 24 0 24Q86 24 86 129V390Z',grad(0,20,0,390,j<0?'#fffcce':'#719698',j<0?'#ffbb5e':'#cf9370','#ab5440'))
  for(let x=-60;x<=60;x+=30)rect(x,46-Math.ceil(21*cos(x*.025)),4,354,'#192334d0')
  for(let y=91;y<389;y+=49)rect(-87,y,174,5,'#192334e0')
  for(let n=0;n<20;n++)rect(-86+Math.floor(rand()*5)*30,96+Math.floor(rand()*6)*49,26,44,rand()>.5?'#fff0bd25':'#6b334b23')
  rect(99,-170,31,610,'#101827');rect(108,-170,6,580,'#354155')
  end()
 }
 // Steel gallery.
 rect(-h,390,w,15,'#121724');rect(-h,388,w,3,'#f0b079')
 for(let i=-h;i<h;i+=98){
  shape([i,408,i+49,457,i+98,408,i+83,408,i+49,442,i+14,408],ink)
  rect(i,347,5,43,'#182232')
 }
 rect(-h,346,w,4,'#182232')
 for(let s of [-1,1]){
  start(0,0,s,1)
  path('M0 120 L1100 -65V-300H0Z',ink)
  for(let i=0;i<9;i++){start(i*126,119-i*21);path('M0 0L69 33L126 -21L110 -18L65 17L13 -2Z','#181e2b');end()}
  path('M0 164L1100 -20V0L0 186Z','#141a27')
  path('M0 182L1100 -2V3L0 186Z','#a47552')
  end()
 }
 // Side light through the high windows.
 for(let j=0;j<6;j++){
  const x=-735+j*112
  shape([x,165,x+20+j*9,165,x+810,825,x+600,825],grad(x,179,x+260,652,'#ffdf8d3b','#ffd86900'))
 }
 glow(-425,255,465,'#ffb74778')
 rect(-h,266,w,530,grad(0,275,0,670,'#361e2600','#8e45315e','#050f1ff5'))
 }
 // Tiered, backlit silhouettes.
 const palette=audience[place]||audience.hall
 if(place!=='gym')for(let r=0;r<4;r++){
  const col=palette[r]
  for(let x=-h;x<h;x+=24+rand()*26){
   const y=450+r*56+rand()*47-absRow(x)
   start(x,y,1+r*.13)
   oval(0,30,21,25,col);oval(0,0,10,12,col)
   rect(-5,1,10,16,col)
   if(rand()>.45)shape([-8,-4,-5,-12,5,-11,-4,-8],x<90?palette[4]:palette[5])
   if(rand()>.8){start(11,20,1,1,rand()-.5);rect(-2,-41,9,48,col);oval(3,-44,6,7,col);end()}
   if(rand()>.79)rect(-10,12,8,2,'#9c503f')
   end()
  }
 }
 function absRow(x){return min(Math.abs(x)*.058,52)}
 rect(-h,686,w,360,grad(0,687,0,940,...(floors[place]||floors.hall)))
 for(let s of [-1,1]){
  start(0,0,s,1)
  const post=min(w*.385,655)
  // Banks of ring lamps, mounted on rods.
  if(place==='hall'){
  start(post*.73,175,1,1,.13)
  rect(-4,-200,9,200,ink)
  rect(-103,-25,206,52,'#181a22')
  for(let i=-3;i<=3;i++){oval(i*28,0,11,13,'#ffce6a');oval(i*28,-2,9,10,'#fffde0');glow(i*28,0,49,'#ffb83d60')}
  glow(0,0,175,'#ffae412e')
  end()
  }
  for(let i=0;i<4;i++){
   const y=512+i*83,col=[s<0?'#ec5938':'#d65538','#ead9bf','#36536b','#231f30'][i]
   shape([0,y,post,y-14,post,y+3,0,y+19],ink)
   shape([0,y,post,y-14,post,y-3,0,y+11],col)
   shape([0,y,post,y-14,post,y-11,0,y+3],'#ffefc085')
   const rise=(i-1)*85-27
   shape([post,y-14,h+40,y+rise-24,h+40,y+rise+11,post,y+5],ink)
   shape([post,y-14,h+40,y+rise-24,h+40,y+rise+1,post,y-2],col)
   shape([post,y-14,h+40,y+rise-24,h+40,y+rise-19,post,y-11],bone)
  }
  start(post,440)
  path('M-28 9L-17 -1L23 0L30 15L33 351L20 374H-25Z',s<0?'#7e2734':'#10374c',ink,6)
  rect(-22,5,9,343,s<0?'#be4532':'#215370')
  for(let i=0;i<3;i++){start(0,99+i*29);path('M-14 5L0 -6L17 6V15L0 4L-14 14Z','#f6e1bb99');end()}
  end();end()
 }
 rect(-h,-60,w,1040,grad(-h,0,h,0,'#070c1ac9','#10142625','#12132400','#0c142531','#040b17d8'))
 rect(-h,-60,w,1040,grad(0,0,0,964,'#071322b2','#0711241a','#1015271e','#10152750','#051022e6'))
 // Small-screen print grain.
 for(let i=0;i<12500;i++){const x=rand()*w-h,y=rand()*900;rect(x,y,rand()*2,rand()*2,i%3?'#f8d68a15':'#00000022')}
}

// Torso is under the shoulder line. The hips counter-rotate slightly as the arms load.
function torso(p,twist){
 const [tan,fire,edge,deep,shade]=p.boxer.skin
 const {start,end,path,stroke,hatch,shape}=p
 start(0,0)
 p.c.transform(1,0,twist*.07,1,0,0)
 path('M-57 -130L-66 -76L-173 -30Q-218 -1 -197 74L-152 213L-123 270L-137 393H139L125 267L162 183L200 35Q212 -12 132 -44L71 -71L53 -143Z',deep,ink,8)
 path('M-138 -28L-72 -63L-36 -28L34 1L154 -28L154 124L95 222L106 322L22 325L12 181L-13 274L-75 303L-123 206L-161 128Z',deep)
 path('M-74 -65L-57 -126L59 -142L65 -66L32 -23L12 2L-33 -22Z',shade)
 path('M-118 -35L-71 -81L-46 -40L9 6L-46 -13Z',tan)
 path('M-126 -34L-66 -80L-77 -113L-53 -70L-66 -64L-42 -44Z',fire)
 path('M-171 -35L-111 -53L-64 -79L-65 -69L-131 -32Z',edge)
 path('M-185 11L-122 -31L-16 -2L-1 29L-2 73L-32 93L-105 83L-157 60Z',tan)
 path('M-169 -3L-127 -34L-82 -22L-109 -16L-80 -6L-138 -7L-120 0L-155 19Z',fire)
 path('M-148 61L-64 82L-19 76L-4 59L-13 89L-54 103L-124 85Z',deep)
 path('M7 21L53 -6L131 -22L167 2L155 45L91 81L40 74L8 63Z',tan)
 path('M5 61Q80 95 142 37L120 77L62 103L15 85Z',deep)
 path('M67 1L108 -17L143 -17L109 -3L128 -1L70 11Z',fire)
 path('M-150 39L-91 105L-126 93L-67 138L-101 130L-67 188L-122 139Z',shade)
 path('M125 57L84 130L118 112L71 163L104 144L65 216L146 143Z',shade)
 for(let i=0;i<3;i++){
  start(0,105+i*60,1-i*.075,1)
  path('M-51 5L-8 -5L-7 40L-39 50L-59 38Z M3 1L34 -6L56 5L53 35L14 45L4 34Z',tan)
  path('M-53 32L-40 45L-4 34L-19 50L-43 52Z M6 33L28 35L52 22L44 43L12 46Z',deep)
  stroke('M-50 50L-42 52L-24 49M25 42L44 36',2,shade)
  end()
 }
 stroke('M-130 -38L-62 -28L-32 -9M14 -9L62 -25L108 -27M-130 83L-42 97L-17 86M-6 80L4 66L15 82L65 95L112 77M-5 127L-1 104M-107 161L-82 221M96 185L77 238',4)
 hatch(-60,90,6,26,8);hatch(31,92,5,35,5);hatch(22,39,5,15,5,6,deep)
 // Warm secondary light and hatch marks on the shaded planes.
 path('M-121 -11L-96 -12L-104 -6L-61 2L-111 8ZM-38 107L-11 102L-18 108L-43 115ZM-37 168L-20 164L-36 176ZM11 103L27 101L14 108Z',fire)
 stroke('M-99 3L-82 0L-85 4L-73 1M-66 5L-61 4M-14 111L-22 113M-79 -27L-55 -20',2.2,edge)
 for(let row=0;row<8;row++){
  for(let col=0;col<9-row;col++)p.oval(88+col*5-row*2,110+row*7,1.45-row*.1,1.45-row*.1,'#130f2166')
 }
 hatch(48,62,6,22,7,4,deep)
 hatch(-117,72,5,27,9,5,deep)
 path('M-71 39L-68 49L-72 55L-74 49ZM28 99L30 107L27 109ZM76 -17L72 -8L76 -10Z',edge)
 // The amateur singlet is a layer on the same animated torso.
 const [cloth,seam,shadow,glint,trim]=p.boxer.kit
 if(p.vest){
  path('M-128 -45L-73 -69Q-57 38 12 27Q64 34 81 -66L129 -40Q94 45 161 124L117 242L133 301L-140 305L-122 247L-159 118Q-93 49 -128 -45Z',shadow,ink,6)
  path('M-118 -43L-91 -59Q-38 108 90 -19L65 36L18 72L119 43L64 123L56 107L-83 160L-37 124L-108 149L-76 46Z',cloth)
  path('M-94 183L38 115L-52 188L7 182L-79 210L40 214L-15 240L-113 254L-71 230L-115 218Z',cloth)
  path('M95 72L160 123L117 235L83 279L104 194L48 218L99 141L26 185Z',seam)
  stroke('M-125 -44Q-91 49 -159 118M126 -39Q94 48 154 120M-72 -64Q-56 40 13 26Q64 33 81 -62',8,trim)
  stroke('M-111 -47L-90 -52L-78 -26M-133 132L-107 193M-82 164L-20 132',4,glint)
  path('M24 65L52 49L88 60L85 94L55 119L31 106Z',ink,trim,3)
  path('M31 71L48 74L54 89L73 61L70 83L54 106Z',trim)
 }
 const suit=p.boxer.shape[3]
 const shorts=suit===0?['#e8c08a',bone,'#c88d5b']:suit===1?[seam,shadow,ink]:
              suit===2?[cloth,glint,shadow]:['#162339','#304258','#0b1522']
 // Satin trunks and waist tape.
 path('M-137 301L-208 690L-30 698L2 514L42 698L211 690L134 294Z',shorts[0],ink,7)
 path('M-133 317L-165 610L-76 379L-96 449L-30 402L4 460L33 373L69 416L64 379L165 608L122 323Z',shorts[1])
 path('M-123 356L-150 578L-118 505L-89 379L-129 472ZM10 515L79 420L62 483L100 600ZM143 352L173 536L143 477L108 362Z',shorts[2])
 path('M-10 370L2 513L10 374L3 417Z','#926056')
 if(suit===3){
  for(const s of [-1,1]){
   start(0,0,s,1)
   path('M78 343L97 325L173 556L145 508L99 413Z',glint)
   stroke('M116 343L157 456',5,trim);end()
  }
 }else if(suit===2){
  path('M-143 349L-162 448L-110 407L-109 421L-130 358ZM107 354L169 464L150 368Z',seam)
 }
 path('M-142 268Q-4 300 142 266L143 340Q10 374 -145 337Z','#f3d6a4',ink,8)
 path('M-138 279Q-2 310 138 276L138 288Q12 323 -137 290ZM-138 315Q5 351 136 313L136 324Q14 365 -138 328Z',p.boxer.kit[0])
 path('M-40 286L40 287L43 353L-43 353Z',ink)
 path('M-24 338L-13 300H-2L-13 338ZM-8 338L3 300H14L3 338ZM7 338L18 300H29L18 338Z',bone)
 end()
}

// High-contrast features and asymmetric rim light keep the face legible on a projector.
function face(p,t,flinch,low){
 const [tan,fire,edge,deep,shade]=p.boxer.skin
 const {path,stroke,start,end,oval,hatch,shape}=p
 for(let s of [-1,1]){
  start(68*s,3,s,1)
  path('M0 5Q28 -19 22 14L12 41L-3 45Z',s===1?deep:tan,ink,5)
  path('M8 10L18 2L15 16L9 17L11 27L0 36Z',ink)
  stroke('M12 1L17 -3L22 0',4,s<0?edge:'#59888b')
  end()
 }
 path('M-74 -7L-70 -68L-38 -87L38 -88L72 -65L74 10L69 48L49 77L20 102L-23 100L-59 72L-72 37Z',deep,ink,7)
 path('M-67 -52L-42 -81L42 -74L53 -35L67 -29L52 -3L41 5L50 21L37 48L46 61L27 84L9 91L-31 88L-55 64L-64 21Z',tan)
 path('M-69 -55L-44 -77L11 -70L-43 -53L-46 -32L-57 -28L-56 -17L-67 -12ZM-63 12L-46 19L-36 28L-51 40L-48 58L-62 38Z',fire)
 path('M-69 -46L-60 -61L-63 -25L-67 5L-70 -4ZM-69 12L-62 20L-56 50L-37 81L-58 65L-70 36Z',edge)
 path('M8 -63L34 -62L56 -36L36 -32L33 -23L10 -4L-8 -27L-39 -33L-33 -51Z',fire)
 path('M4 -29L12 -15L34 -33L18 2L29 31L37 32L49 52L23 39L-6 39L10 26L1 -3Z',deep)
 path('M-56 -9L-26 -6L0 -1L-5 7L-25 19L-50 14ZM14 -4L45 -18L64 -14L51 5L42 14L14 14Z',shade)
 path('M-55 18L-27 25L-20 19L-32 40L-36 30ZM17 22L42 15L60 6L54 22L34 26Z',fire)
 // Silhouette, hairline and warm rim light are drawn in head space.
 const cut=p.boxer.hair
 if(cut==='crop'){
 // Close-cut black hair, hard part and sunlit curl tips.
 path('M-74 4L-81 -49L-78 -65L-81 -71L-74 -74L-72 -87L-62 -92L-56 -104L-36 -104L-25 -113L-17 -111L-7 -118L11 -112L27 -116L32 -109L56 -102L67 -91L79 -84L76 -76L82 -60L74 12L64 -1L59 -44L42 -61L13 -58L-15 -62L-45 -59L-61 -41L-69 -1Z',ink,ink,3)
 path('M-74 -63L-69 -85L-54 -90L-52 -97L-34 -97L-24 -105L-18 -101L-8 -110L0 -105L27 -108L39 -98L48 -99L62 -86L61 -74L34 -87L28 -81L12 -89L9 -84L-12 -91L-23 -87L-42 -87L-65 -70Z','#2d2837')
 path('M-76 -57L-78 -73L-72 -72L-67 -88L-60 -90L-55 -100L-39 -101L-24 -110L-15 -107L-11 -114L7 -109L-11 -105L-4 -100L-25 -102L-20 -98L-44 -94L-37 -91L-55 -87L-51 -83L-66 -77Z','#ed954b')
 path('M-73 -62Q-58 -83 -23 -85Q-57 -77 -74 -50Z',edge)
 path('M49 -101L64 -92L76 -81L74 -74L80 -60L75 -15L71 -51L62 -86Z','#497e87')
 for(let i=0;i<8;i++){start(-48+i*13,-75+sin(i*2)*5);path('M-1 -3L5 -5L9 1L3 -1L0 0Z','#413340');end()}
 }else if(cut==='shave'){
  path('M-73 -6L-74 -51Q-57 -96 -11 -94Q43 -98 66 -69L74 -52L71 -15L43 -47L16 -55L-31 -52L-60 -28Z',tan,ink,4)
  path('M-71 -21Q-54 -84 -11 -87Q-44 -85 -57 -59L-62 -18Z',fire)
  stroke('M-69 -50Q-46 -98 5 -90',4,edge)
  hatch(-55,-58,5,11,5,5,deep)
 }else{
  const ginger=cut==='ginger',full=cut==='curl',crest=cut==='crest'
  const base=ginger?'#753729':ink,shine=ginger?'#f89037':crest?'#e8c687':'#4a4250'
  if(cut==='bun'){
   oval(35,-108,49,38,ink,-.25);oval(38,-113,41,30,'#272432')
   stroke('M-4 -115Q17 -139 49 -138M6 -114Q24 -136 63 -135',3,fire)
   stroke('M9 -99L43 -95',7,p.boxer.kit[3])
  }
  path('M-70 11L-79 -53Q-70 -102 -13 -102Q61 -106 75 -69L73 13L63 -33L45 -51L-42 -52L-62 -32Z',base,ink,6)
  if(crest){
   path('M-44 -47L-57 -104L-41 -115L-28 -112L-17 -127L-4 -119L19 -130L31 -118L43 -117L49 -104L31 -65Z','#a87843',ink,5)
   path('M-45 -61L-49 -100L-39 -107L-32 -89L-20 -118L-17 -79L10 -116L2 -75L34 -109L25 -81Z',shine)
   stroke('M-73 -35L-55 -49M-72 -26L-57 -39',3,edge)
  }else if(cut==='braid'){
   for(let i=-4;i<=4;i++){
    start(i*15,-66,1,1,-i*.09)
    oval(0,-9,9,32,ink)
    for(let j=0;j<5;j++)shape([-7,-32+j*9,0,-29+j*9,6,-33+j*9,1,-24+j*9],i===-4?edge:shine)
    end()
   }
  }else if(full||ginger){
   for(let j=0;j<22;j++){
    const cx=68*sin(j*4.3),cy=-48-(full?66:47)*Math.sqrt(1-(cx/70)**2)+8*sin(j*2.5)
    const r=full?21+6*cos(j):12
    oval(cx,cy,r,r*1.07,base)
    oval(cx-3,cy-5,r*.7,r*.66,shine)
    oval(cx,cy-1,r*.78,r*.75,base)
   }
  }else{
   stroke('M-72 -55Q-46 -105 15 -96M-64 -61Q-39 -89 -6 -86',4,shine)
   if(cut==='fade')stroke('M-74 -30L-50 -53L39 -54L61 -44',2,fire)
  }
 }
 const brow=p.boxer.shape[2]
 const close=flinch>.38||t%4150>4060
 for(let s of [-1,1]){
  start(s*(brow===2?34:brow===1?28:30),brow===1?-4:1,s,brow===3?.83:1,[0,.115,-.09,.06][brow]*s)
  if(!close){
   path('M-16 4L14 -5L23 -6L11 6L-10 8Z',bone,ink,2)
   oval(-2,1,6.8,6.8,ink)
   oval(-3,0,1.6,1.6,'#fff')
   path('M-24 2L-4 -7L17 -11L22 -5L-7 1L-15 6Z',ink)
  }else stroke('M-18 5L7 0L20 2M1 3L14 8',4)
  if(brow===1)stroke('M-19 -10L13 -20L29 -16',6,ink)
  else if(brow===3)path('M-22 -6L-18 -14L-10 -16L-9 -6ZM-6 -17L24 -24L31 -20L-6 -8Z',ink)
  else path('M-29 -4L-21 -14L17 -27L33 -19L11 -16L-6 -7L-20 -5L-15 -11Z',ink)
  stroke('M-14 12L-1 15L12 10M16 7L27 3',2,shade)
  hatch(8,19,4,13,5,4,deep)
  end()
 }
 if(brow===3)stroke('M-48 -33L-42 1M-39 13L-33 33',2.6,edge)
 if(brow===2)hatch(23,-40,5,18,6,4,deep)
 start(0,0,brow===2?1.28:brow===1?.86:1,brow===1?1.10:1)
 path('M-2 -9L-6 18L-20 29L-10 36L7 31L4 21L3 -4Z',fire)
 path('M-5 8L-13 26L-8 27L-4 22Z',edge)
 path('M-21 33L-17 28L-14 32L-4 31L0 35L8 30L16 29L13 36L-4 41L-14 36Z',ink)
 end()
 stroke('M-25 32L-28 40L-39 50M18 35L28 44L30 53M-29 -40L-11 -34L-7 -26M4 -22L10 -35L22 -40',2,deep)
 // Trimmed beard and gum shield.
 if(p.boxer.beard===1)path('M-67 21L-55 43L-48 44L-31 59L-24 49L-11 44L-3 46L8 44L27 52L32 62L47 46L53 47L66 22L63 53L43 79L18 100L-24 98L-51 78L-63 52Z',shade)
 if(p.boxer.beard===2){
  path('M-69 4L-58 37L-27 51L-12 39L12 40L30 51L54 40L68 12L66 57L46 94L12 112L-25 110L-59 85Z',ink)
  hatch(-51,62,7,19,10,4,shade)
  hatch(26,75,6,14,8,4,'#3f3340')
 }else if(p.boxer.beard===3){
  path('M-31 54L-17 39L15 39L35 55L10 49L-16 49Z',p.boxer.hair==='ginger'?'#75261c':ink)
  hatch(-47,64,7,7,6,3,deep)
 }
 path('M-31 59L-14 51L7 49L27 56L22 69L-3 73L-21 69Z',ink)
 path('M-24 58L-15 54L6 53L21 57L-1 57L-17 60Z',bone)
 if(flinch>.25||low)path('M-15 64L12 63L17 65L-10 68Z','#9c4542')
 path('M-28 63L-12 68L12 66L17 64L11 73L-12 75Z',tan)
 path('M-25 79L-7 82L6 81L18 88L11 93L-16 92Z','#663038')
 hatch(26,68,5,13,10,3);hatch(-48,57,4,13,9,4)
 stroke('M-60 56L-49 74L-30 88M-55 29L-51 31M-53 -37L-57 -27',2,edge)
 stroke('M66 39L58 59L43 75',2,'#86a897')
 // Beads of sweat
 path('M-42 -43L-41 -35L-44 -33L-45 -36ZM49 -46L51 -38L48 -37ZM-47 27L-43 35L-46 39L-48 36Z',bone)
 if(low)path('M43 23L41 41L45 47L47 41ZM-30 -59L-31 -49L-28 -48Z',bone)
}

// Both gloves use the same construction, with the thumb on the inside.
// The player sees the back of the glove. Rook shows more knuckle on impact.
function glove(p,x,y,side,scale,angle,pov=false,forward=0){
 const {start,end,path,stroke,hatch,oval}=p
 const [main,dark,mid,hi,light]=pov?(palettes[p.ownKit]||vermilion):p.boxer.kit
 start(x,y,scale*side,scale,angle)
 path('M-55 28L-52 112L-34 126L29 126L61 110L55 25Z',dark,ink,7)
 path('M-50 42L-38 118L20 119L42 107L33 56Z',main)
 path('M-9 47L-1 116L33 112L47 100L40 50Z',hi)
 path('M-52 103Q12 121 56 97L56 118Q12 145 -47 125Z',bone,ink,4)
 path('M-51 103L-24 114L-24 129L-43 124Z','#987b70')
 stroke('M-49 111Q9 133 55 110',1.8,shade)
 path('M-40 51L39 53L39 96L9 105L-34 99Z',ink,ink,3)
 path('M-22 91L-12 65H-3L-12 91ZM-8 91L2 65H11L1 91ZM6 91L16 65H25L15 91Z',bone)
 start(0,forward*10,1+forward*.17,1+forward*.05)
 // Inner thumb and folded palm.
 path('M-35 59Q-74 47 -85 12Q-97 -22 -73 -27L-42 -22Z',mid,ink,7)
 path('M-80 13L-81 -19L-63 -20L-55 35Z',main)
 path('M-86 2Q-93 -26 -72 -23L-62 -17L-78 -13Z',light)
 if(!pov&&p.boxer.id==='bird'){
  start(-71,2,.95)
  for(let k=0;k<5;k++){
   start(0,0,1,1,k*PI*2/5)
   path('M0 0Q-9 -6 -5 -12Q0 -17 5 -12Q8 -6 0 0Z','#6ad7ff','#144d91',1.4)
   end()
  }
  path('M-4 -2L0 -5L4 -2L3 3L0 4L-3 3Z','#ffeac4','#204078',1)
  end()
 }
 path('M-59 -60Q-41 -84 -5 -83Q35 -84 54 -67Q74 -51 72 -15L68 10L70 23L63 42L62 52Q23 74 -39 56L-55 43L-62 23L-66 -4Z',dark,ink,7)
 path('M-57 -55Q-35 -83 3 -79Q65 -82 68 -27L64 4L55 14L60 23L50 37Q21 57 -36 43L-54 27L-59 4Z',main)
 path('M-36 -65Q34 -99 59 -48L64 -18L51 5L37 9L30 24L12 30L17 15L1 18L-24 3L-40 -6L-48 -37Z',hi)
 path('M-54 -59L-45 -50L-37 -11L-15 8L-5 24L-38 11L-52 -6L-45 12L-28 28L-50 25L-56 12L-62 -9Z',mid)
 path('M-55 -49L-47 -67Q-21 -86 17 -78L34 -72L-2 -69L-22 -61L-17 -65L-38 -56Z',light)
 path('M46 -63L58 -51L66 -33L64 -14L55 -37L41 -50L49 -46Z',light)
 path('M-56 21Q-19 49 23 40L15 47L46 38L62 28L57 43L25 51L9 49L13 54L-12 53L-37 44Z',dark)
 stroke('M-52 26L-25 41L-39 40M-19 37L-1 39M30 31L46 24L54 16M48 44L60 39',2.4,ink)
 stroke('M-60 -43Q-39 -72 4 -71M-57 -31Q-49 7 -36 13M-49 -17L-43 -3',2.4,mid)
 stroke('M-27 -42L-12 -53L-16 -47L-3 -55M-11 -43L-6 -48',2.3,light)
 hatch(36,5,4,17,9,4,mid);hatch(-28,24,4,16,5,3,mid)
 path('M-9 -59L0 -63L30 -62L8 -59Z M29 -54L36 -52L40 -48L33 -49Z',bone)
 if(pov){
  stroke('M-24 5L-10 11L-17 10L-9 16M27 -31L37 -37M32 -29L37 -32',1.5,light)
  path('M60 -12L55 15L67 -3L64 12L54 28L43 32L51 22L37 25Z',mid)
  // Sewn crests on the earned pairs. Never used for collision.
  if(p.ownKit==='switch'){
   path('M-33 -21L-3 -31L-5 -21L28 -32L39 -24L-13 -6L-10 -18L-31 -11Z',bone,ink,2)
   stroke('M-25 -6L-13 -1L28 -15',2,ink)
  }else if(p.ownKit==='arctic'){
   path('M-37 1L-18 -30L-7 -19L7 -41L33 0L9 -10L-6 4L-18 -8Z',light,dark,3)
   path('M-6 -7L7 -33L11 -20Z',mid)
  }else if(p.ownKit==='cardinal'){
   path('M-29 -24L-14 -32L5 -16L21 -33L37 -26L5 7Z',bone,dark,3)
   path('M-22 -39L6 -45L14 -38L4 -28Z',dark)
  }else if(p.ownKit==='crown'){
   path('M-31 -35L-11 -20L2 -42L15 -21L35 -37L23 -4L-19 0Z',light,ink,3)
   stroke('M-17 7L21 3',4,light)
  }else if(p.ownKit==='pearl'){
   path('M-34 -14L-10 -22L1 -48L11 -23L37 -12L9 -6L1 17L-8 -7Z','#512e62',ink,2)
   path('M-16 -14L-2 -20L1 -31L4 -18L19 -13L5 -10L1 2L-2 -10Z','#ffd377')
  }
 }
 end();end()
}

// Bones have explicit endpoints. Each foreshortens independently.
function limb(p,x,y,X,Y,a,b,side,fore){
 const [tan,fire,edge,deep,shade]=p.boxer.skin
 const {start,end,path,shape,hatch,stroke}=p
 const len=max(1,hypot(X-x,Y-y))
 start(x,y,side,1,atan2(y-Y,x-X)+PI/2)
 const d=len
 shape([-a,0,-a*.94,d*.3,-b,d,b,d,a,d*.38,a,0],ink)
 shape([-a+5,2,-a*.94+5,d*.31,-b+4,d,b-5,d,a-5,d*.39,a-5,0],deep)
 shape([-a*.8,0,a*.76,0,a*.8,d*.39,b*.38,d,-b*.3,d,-a*.66,d*.58],tan)
 shape([a*.13,0,a*.81,0,a*.86,d*.4,b*.35,d,a*.22,d*.62,a*.47,d*.35],side<0?fire:'#cd6132')
 shape([a*.86,0,a*.91,d*.38,b*.57,d*.82,a*.71,d*.33],side<0?edge:'#f08442')
 shape([-a*.6,d*.12,-a*.35,d*.39,-b*.3,d*.7,-a*.02,d*.49,-b*.64,d,-b*.85,d,-a*.79,d*.47],shade)
 if(fore){
  shape([-a*.57,0,-a*.58,d*.31,a*.13,d*.6,-a*.27,d*.34],deep)
  shape([a*.2,d*.14,a*.62,d*.45,a*.25,d*.2],side<0?edge:fire)
  hatch(-a*.42,d*.2,5,15,9,5,deep)
  start(0,0,a/50,a/50)
  path('M-43 4Q-21 -34 36 -19L21 -37L-13 -42L-37 -24Z',tan)
  stroke('M-24 -20L-11 -28L11 -31M26 -24L31 -15',2.4,deep)
  end()
 }
 if(!fore){
  start(0,0,a/56,a/56)
  path('M-55 19Q-57 -27 -31 -46Q-11 -64 25 -51Q57 -38 56 15L51 41L33 58L5 66L-23 54Z',tan)
  path('M-55 7Q-56 -49 -9 -57Q49 -63 56 -10L53 10L40 -23L18 -35L-17 -39Z',side<0?fire:'#d86131')
  stroke('M-51 -10Q-43 -54 2 -55Q52 -56 56 4',6,ink)
  stroke('M-30 -40Q-7 -59 21 -46L36 -35L16 -40',4,side<0?edge:'#e58544')
  stroke('M-49 28L-23 49L-10 47M-21 58L8 65L37 49',4,deep)
  hatch(11,48,5,22,15,4,deep)
  end()
 }
 end()
}

// Each shoulder, elbow and wrist has a distinct path. A coiled hook leaves
// the side of the body, while a straight retracts beside the chin.
function boxingArm(p,side,F){
 const [tan,fire,edge,deep,shade]=p.boxer.skin
 const {start,end,oval,shape}=p
 const {t,arc,flinch,blow,down,twist,delivery,stagger}=F
 const firing=side===delivery
 const attack=firing?F.blast:0, wind=firing?F.prep:0
 // Show the change of level during the windup. The glove, forearm,
 // and contact geometry all follow the same path down to the midsection.
 const low=F.low*(wind+attack)
 const rising=F.rising*(wind+attack)
 // Coil beneath the chin, then travel up and in through the centre.
 const coil=F.rising*wind,upper=F.rising*attack
 const other=firing?0:F.blast, shield=side===F.hand?F.covered:0
 const drops=(side>0?F.dropR:F.dropL)*(1-wind)*(1-attack)*(1-shield)
 const retreat=flinch*(side===blow?.85:.42)+down+stagger*.27
 // Pull the near elbow toward the ribs on a torso hit.
 const tuck=F.fold*(side===-blow?1:.52)
 const rock=sin(t*.0044+side)+.25*sin(t*.011-side)
 const near=F.stance*side*(1-wind)*(1-attack)
 const shoulder=170+twist*side*12-attack*44+6*near
 const sx=side*shoulder,sy=-5+side*twist*16-attack*48-13*near+low*36+coil*52-upper*12
 let ex=side*(181+side*9-10*near+drops*47+wind*(45+72*arc)+attack*(5+arc*119)-coil*77-upper*38+retreat*36-tuck*36)
 let ey=182+rock*7+drops*27-wind*(45+82*arc)-attack*(190+arc*90)+retreat*13-shield*24-tuck*21+low*68+coil*84+upper*89
 let x=side*(126-9*near+drops*72+rock*6+wind*(35+134*arc)-other*27-attack*(82+arc*65)-coil*89-upper*32+retreat*84-shield*37-tuck*(18+drops*24))
 let y=-81+side*12+13*near+rock*9+drops*206+wind*(-43+26*arc)-attack*45+low*174+attack*F.low*69+coil*224+upper*(91-125*attack)-other*12+retreat*191-shield*34+tuck*(42-drops*68)+F.gas*44*(1-wind)*(1-attack)
 const a=-.22*side+twist*.11+rock*.055+side*(drops*.22+wind*.61-attack*(.16+arc*.94)-rising*1.04+retreat*.62-shield*.06)
 const size=1.1+side*.04+.115*near+attack*1.35-wind*.06-drops*.1+shield*.04
 if(F.contact){
  // Use the closest point between the knuckle and cuff. The elbow
  // follows partway so the guard stays articulated during the deflection.
  const dx=F.contact.x-x,dy=F.contact.y-y
  const along=max(-6,min(70,(-sin(a)*dx+cos(a)*dy)/size))
  const ax=-sin(a)*along*size-dx,ay=cos(a)*along*size-dy,d=hypot(ax,ay)
  const reach=(90+10*attack-17*cap(along/70))*size+23
  const k=F.contact.k*min(33+attack*28,max(0,reach-d))/max(88,d)
  x+=ax*k;y+=ay*k;ex+=ax*k*0.34;ey+=ay*k*0.34
 }
 limb(p,sx,sy,ex,ey,67,48,side,false)
 oval(ex,ey,51,53,ink)
 oval(ex,ey,46,47,deep)
 oval(ex,ey-4,39,44,tan)
 const cuffX=x-sin(a)*60*size,cuffY=y+cos(a)*60*size
 limb(p,ex,ey,cuffX,cuffY,51,57,side,true)
 if(attack>.09){
  start(x,y,side,1)
  p.c.globalAlpha=cap((attack-.08)*1.4)
  for(let j=0;j<12;j++){
   const theta=-.56+2.16*j/11-arc*.26
   const s=sin(theta),v=cos(theta)
   const r=70*size,k=r+attack*(87+105*(1+sin(j*78)))
   shape([v*r,s*r,v*k+arc*198,s*k*.84,v*r+10,s*r+10],j%3?'#fff6bc9c':ink)
  }
  end()
 }
 if(wind>.015){
  start(x,y)
  p.c.globalAlpha=wind
  p.glow(0,-4,172,F.rising?'#d670ffed':F.low?'#42e2f3dc':arc>.5?'#ff5437d0':'#ffb547dc')
  end()
 }
 F.targets.arm(F.still,{side,sx,sy,ex,ey,cuffX,cuffY,x,y,size,a,attack})
 glove(p,x,y,side,size,a,false,attack)
 if(wind>.015){
  // Rim light follows the glove instead of a floating marker.
  start(x,y,size*side,size,a)
  p.c.globalAlpha=wind*(1-attack)
  const hue=F.rising?'#ec8bff':F.low?'#66f0ff':arc>.5?'#ff5736':'#ffad3b'
  const rim='M-68 -42Q-65 -88 1 -88Q69 -90 74 -38L73 1'
  F.highlight={m:p.c.getTransform(),opacity:wind*(1-attack),hue,rim}
  p.stroke(rim,11,hue)
  p.stroke('M-65 -55Q-47 -96 24 -85M39 -82Q70 -73 73 -42',4,bone)
  p.glow(1,-62,111,'#ffcf5e70')
  end()
 }
}

function fighter(p,s,F){
 const {t,flinch,fold,blow,down,twist,blast,prep,delivery,stagger,pressure}=F
 const {start,end,shape}=p
 const tired=F.fatigue
 const sway=(sin(t*.0036)*17+cos(t*.0061)*6+sin(t*.00171)*25)*(1-.55*blast)
 const bob=sin(t*.008)*7+sin(t*.0043)*5+(tired*13)*(1+sin(.01*t))+F.groggy*(12+14*sin(t*.0067))+heave(t,F.gas)
 const recoil=flinch*blow
 const shift=17*(F.dropR-F.dropL)+57*recoil+delivery*(36*prep-24*blast)+14*stagger*blow+9*fold*blow
 const zoom=1+.012*sin(t*.006)+blast*.094-flinch*.084-stagger*.035+(pressure-.52)*.22-.04*fold
 const [build,jaw,,,dip]=p.boxer.shape
 const breadth=zoom*build
 const height=zoom*(1-.06*fold)*(1-.002*dip)
 const headX=-6-8*F.stance+F.roll+sin(t*.0036)*8+24*recoil+14*(F.dropR-F.dropL)+delivery*(26*prep-27*blast)
 const headY=-129+dip+sin(t*.009)*3-flinch*29+blast*4+stagger*21+18*fold+heave(t-90,F.gas)*.6
 const cx=sway+shift+F.footwork,cy=445+p.boxer.height+bob+flinch*9+down*624-F.flat*290+prep*11+F.low*(prep+blast)*52+F.rising*(prep*49-blast*22)+(1-zoom)*105+17*fold
 const turn=.025*sin(t*.004)+twist*.03+recoil*.1+down*.57+F.flat*.62+stagger*.091*blow+.024*fold*blow
 F.targetX=cx+breadth*headX*cos(turn)-height*headY*sin(turn)
 F.targetY=cy+height*headY*cos(turn)+breadth*headX*sin(turn)
 // A huge hit throws the whole figure back. The scoring map reads through
 // F.still, which takes that throw out again.
 const {c}=p,{back,fold:bent}=F.shove,rest=F.jolt||back?c.getTransform():null
 if(F.jolt){
  c.translate(cx+30*blow*F.jolt,900)
  c.rotate(.05*blow*F.jolt)
  c.scale(1-.05*F.jolt,1-(torsoHit(F.zone)?.085:.05)*F.jolt)
  c.translate(-cx,-900)
 }
 if(back)knockBack(c,cx,cy,blow,F.shove)
 const undo=rest?.multiply(c.getTransform().inverse())
 F.still=undo?{canvas:c.canvas,getTransform:()=>undo.multiply(c.getTransform())}:c
 start(cx,cy,breadth,height,turn)
 F.targets.torso(F.still,twist)
 if(back)thighs(p,p.boxer.skin)
 torso(p,twist)
 start(headX,headY,1.12*jaw/Math.sqrt(build),1.12*(1.36-.36*jaw),-.057+twist*.08+recoil*.29+sin(t*.0041)*.043)
 F.targets.head(F.still)
 if(F.jolt&&!torsoHit(F.zone)){
  c.translate(14*blow*F.jolt,88)
  c.rotate(.34*blow*F.jolt)
  c.translate(0,-92-4*F.jolt)
 }
 if(bent){c.translate(0,34*bent);c.scale(1+.07*bent,1+.07*bent)}
 if(F.groggy)c.rotate(.12*F.groggy*sin(t*.0052))
 drawDazed(p,t,F.groggy,false)
 face(p,t,max(flinch+.52*fold,F.jolt,bent,F.flat,F.groggy>.6?.3:0),s.hp<.34)
 breathless(p,t,max(F.gas,bent))
 drawDazed(p,t,F.groggy,true)
 end()
 if(flinch>.12&&F.power>.52){
  start(headX,headY,blow,1)
  p.c.globalAlpha=cap(flinch*1.2)
  for(let k=0;k<18*F.power+(F.huge?20:0);k++){
   const x=94+F.spray*(114+cos(k*5)*80)*(F.huge?1.5:1)
   const y=sin(k*31.8)*(x*.72)+F.spray**2*65
   const l=(11+sin(4.4*k)*7)*(1-F.spray*.7)
   shape([x,y,x+6,y-5,x+l,y-6+y*.052],k%3?bone:'#85bfba')
  }
  end()
 }
 // Resolve the last landed contact in the opponent's moving chest frame.
 // Let a late guard brush the punch aside without moving its scoring point.
 const key=F.left.age<F.right.age?'left':'right'
 const age=F[key].age,e=s.contacts?.[key]
 if(e?.anchor&&!e.blocked&&e.zone!=='miss'&&age>0&&age<186){
  const q=F.targets.resolve(e.anchor)
  if(q){
   const m=F.still.getTransform(),r=p.c.canvas.height/900
   const u=(q.x+F.targets.width/2)*r-m.e,v=q.y*r-m.f,d=m.a*m.d-m.c*m.b
   F.contact={x:(m.d*u-m.c*v)/d,y:(m.a*v-m.b*u)/d,
    k:ease(age/54)*(1-ease((age-86)/100))}
  }
 }
 // Lead fist sits nearest the viewer. Swap the layer order on crosses.
 const front=prep+blast>.075?delivery:F.covered>.1?F.hand:1
 boxingArm(p,-front,F)
 boxingArm(p,front,F)
 end()
}

// A tight starburst for glove contact, edged in cool blue on a shield.
// It is attached to the point of contact throughout the motion.
function contact(p,x,y,block,phase,side,weight,power=1,level){
 if(phase<=0||phase>=1)return
 if(level==='touch'){tap(p,x,y,phase);return}
 const {start,end,shape,glow}=p
 const span=1-(1-phase)**2
 const radius=(block?134:202)*(1+.22*weight)
 const core=block?'#72ffe2':'#fff4b7',rim=block?'#43c5d5':'#ff8439'
 const scale=.57+.43*power
 start(x,y,side*scale,scale)
 p.c.globalAlpha=(1-phase)**1.4
 glow(0,0,153,block?'#65ffeab9':'#ffbc508a')
 for(let j=0;j<19;j++){
  const theta=2*PI*j/19+.19*sin(j*31)
  const mag=radius*(.82+.25*sin(j*5.6))
  const a=sin(theta),b=cos(theta),x0=mag*(.18+span*.67)
  const x1=x0+mag*(1-phase)*(.32+.71*(j%2)),k=(1-phase)*(j%4?5:14)
  shape([a*x0-b*k,b*x0+a*k,a*x1,b*x1,a*x0+b*k,b*x0-a*k],j%3?core:rim)
  if(!block&&j%4===1){
   const tx=a*(x1+31),ty=b*(x1+31)
   shape([tx,ty-7,tx+3,ty,tx,ty+9,tx-5,ty],bone)
  }
 }
 end()
}

function tap(p,x,y,phase){
 const {c,start,end,oval}=p
 start(x,y)
 c.globalAlpha=(1-phase)*.8
 c.strokeStyle='#cfe3ff';c.lineWidth=5*(1-phase)+1
 c.beginPath();c.arc(0,0,24+38*phase,0,2*PI);c.stroke()
 oval(0,0,15*(1-phase),15*(1-phase),'#e8f1ff')
 end()
}

// A huge one opens past the glove and takes its time to clear.
function burst(p,x,y,age){
 const {c,start,end,shape,glow}=p
 const phase=age/420
 if(phase<=0||phase>=1)return
 const open=1-(1-phase)**3
 start(x,y)
 c.globalAlpha=(1-phase)**1.2
 glow(0,0,270,'#fff3c4a8','#ff7a2a00')
 for(let j=0;j<16;j++){
  const q=2*PI*j/16+.17*sin(j*17),a=sin(q),b=cos(q)
  const from=70+190*open,to=from+(1-phase)*(150+90*sin(j*5.3)),k=(1-phase)*(j%2?18:9)
  shape([a*from-b*k,b*from+a*k,a*to,b*to,a*from+b*k,b*from-a*k],j%2?'#fff7d2':'#ff6a2b')
 }
 c.strokeStyle='#fff7d2';c.lineWidth=16*(1-phase)
 c.beginPath();c.arc(0,0,60+250*open,0,2*PI);c.stroke()
 end()
}

// Hold the fist on target from the first flash through at least one frame
// at 24 Hz. The two glove clocks can overlap during a combination.
const punchMotion=age=>age>=0&&age<290?
 (.28+.72*ease(age/43))*(1-ease((age-86)/204)):0

function povArm(p,F,side,w){
 const {start,end,shape}=p
 const {t,duck,hurt,down}=F
 const r=side<0?F.leftUp:F.rightUp
 const {age,style,strike}=side<0?F.left:F.right
 const hook=/hook/i.test(style),upper=/upper/i.test(style)
 const dx=min(566,w*.325)+sin(t*.004+side)*12+hurt*49+down*35
 const inGuard=r*(1-hurt*.45)
 const hand=F.gloves?.[side<0?0:1]
 // Give tracked hands a small recoil on contact. The full keyboard
 // block would pull a tucked body guard and the spare glove up to the face.
 const tracking=hand?.weight||0
 const block=F.block*(1-.92*tracking)
 const live=hand&&tracking?glovePosition(hand,side,w):null
 const blend=(rest,tracked)=>tracking?rest+tracking*(tracked-rest):rest
 const homeX=blend(side*(dx-(dx-min(369,w*.262))*inGuard),live?.x)
 const homeY=blend(905-inGuard*221+sin(t*.005+side)*13+hurt*75+duck*39,live?.y)
 const arc=4*strike*(1-strike)
 const scale=(1.29+min(.55,w*.00031))*(1-strike*.37)*(1+(blend(1,live?.scale)-1)*(1-strike))+block*.18*(1-strike)
 const rot=blend(side*(-.32-.013*sin(t*.007)),live?.rot)*(1-strike)+side*strike*(-.32-.013*sin(t*.007))+side*(strike*(upper?.32:hook?-.95:-.1)+block*.2*(1-strike))
 const aim=(side<0?F.left:F.right).aim
 const targetX=aim?aim.x-10*sin(rot)*scale:F.targetX+side*(hook?82:upper?24:62)
 const targetY=aim?aim.y+10*cos(rot)*scale:F.targetY+(upper?72:hook?28:15)
 const readyX=homeX+(side*139-homeX)*block
 const readyY=homeY+(407-homeY)*block
 const x=readyX+(targetX-readyX)*strike+side*arc*(hook?115:upper?-131:-26)
 const y=readyY+(targetY-readyY)*strike+arc*(hook?-201:upper?88:-14)+470*F.floor
 if(strike>.006||block>.05||tracking>0){
  // Anchor the forearm to the cuff rather than the screen corner. The
  // elbow swings horizontally through a hook and stays tight on an uppercut.
  const wx=x-sin(rot)*68*scale,wy=y+cos(rot)*68*scale
  const ex=blend(side*(dx+109),live?.elbow)*(1-strike)+side*strike*(dx+109+(hook?14:upper?-dx*.67:0))
  const ey=1096-(hook?624*strike:0)
  if(hook && ey<1050){
   // On a hook the elbow crosses the edge of the field of view.
   // Continue the upper arm out of frame, with a rounded elbow in front.
   start(ex,ey,side,1)
   shape([-124,-12,-41,-106,70,-109,120,-65,361,669,-79,668],ink)
   shape([-112,-3,-37,-103,68,-101,114,-58,353,660,-66,665],deep)
   shape([-62,-46,61,-89,99,-54,302,652,68,656,-24,290,17,344],tan)
   shape([21,-37,55,-101,87,-54,238,422,123,244,149,353],fire)
   shape([-48,71,-13,156,49,176,12,188,-19,160,-37,196],shade)
   p.oval(0,0,124,124,ink)
   p.oval(0,0,116,116,deep)
   p.oval(18,-23,92,86,tan)
   p.hatch(-65,103,9,42,12,5,deep)
   end()
  }
  const d=max(5,hypot(wx-ex,wy-ey))
  start(wx,wy,side,1,atan2(wy-ey,wx-ex)+PI/2)
  const a=57*scale,b=max(90,95*scale)
  shape([-a,-27,-a-3,d*.39,-b,d,b,d,a+10,d*.33,a,-27],ink)
  shape([-a+6,-20,-a+2,d*.4,-b+8,d,b-7,d,a+4,d*.32,a-7,-20],deep)
  shape([-a*.54,-20,-a*.08,d*.72,-b*.12,d,b*.85,d,a*.88,d*.29,a*.78,-18],tan)
  shape([a*.11,-18,a*.55,d*.52,a*.24,d*.32,b*.52,d,a*.91,d*.27,a*.75,-18],fire)
  shape([a*.58,-17,a*.87,d*.39,a*.76,-17],bone)
  end()
  if(strike>.14&&age<116){
   start(x,y,side,1)
   p.c.globalAlpha=strike*.76*(1-ease((age-55)/61))
   for(let i=0;i<8;i++){
    const cx=101+sin(46*i)*129,k=185+cos(i*9.3)*126
    const v=hook?dx*.85:upper?28:dx*.52
    const h=hook?45:122+k
    shape([cx,59,cx+5,51,cx+v,h],i%2?'#ffd684bf':ink)
   }
   end()
  }
 }
 glove(p,x,y,side,scale,rot,true)
}

function pov(p,F,w){
 const first=F.left.strike||F.right.strike?(F.left.age<F.right.age?1:-1):
  (F.gloves?.[0]?.extension||0)>(F.gloves?.[1]?.extension||0)?-1:1
 povArm(p,F,first,w)
 povArm(p,F,-first,w)
}

function background(canvas,W,H,w,place){
 const layer=typeof OffscreenCanvas==='function'?new OffscreenCanvas(W,H):canvas.ownerDocument.createElement('canvas')
 layer.width=W;layer.height=H
 const ctx=layer.getContext('2d')
 ctx.setTransform(H/900,0,0,H/900,W/2,0)
 backdrop(ctx,w,place)
 return layer
}

// Save the drawing parameters only. A replay does not rerun detection or
// store canvas pixels, camera frames or a mutable rendering context.
const motionKeys=['delivery','isHook','isBody','rising','arc','pressure','stagger','blast','prep','dl','dr','pl','pr','ko','duck','dx','pose','step','roll','stance','gas']
export function drawnFrame(canvas,state){
 const scene=scenes.get(canvas)
 if(!scene||scene.last!==state.t)return null
 const motion={width:canvas.width,height:canvas.height}
 for(const key of motionKeys)motion[key]=scene[key]
 const contacts={}
 for(const side of ['left','right']){
  const q=state.contacts?.[side]
  if(!q)continue
  const {x,y,anchor,blocked,zone,power,level,pad,missDirection}=q
  contacts[side]={x,y,anchor,blocked,zone,power,level,pad,missDirection}
 }
 return {...state,motion,contacts,guard:state.guard?.slice(),opponentGuard:state.opponentGuard?.slice()}
}

export function paintRing(canvas,s={}){
 const h=Math.max(1,canvas.clientHeight||900),w0=Math.max(1,canvas.clientWidth||1600)
 const ratio=Math.min(globalThis.devicePixelRatio||1,1600/h,2800/w0)
 const W=s.motion?.width??Math.max(1,Math.round(w0*ratio)),H=s.motion?.height??Math.max(1,Math.round(h*ratio)),w=W*900/H
 const place=Object.hasOwn(floors,s.place)?s.place:'hall'
 let scene=scenes.get(canvas)
 if(!scene||scene.place!==place||W!==canvas.width||H!==canvas.height){
  canvas.width=W;canvas.height=H
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)return
  scene={p:painter(ctx),place,bg:background(canvas,W,H,w,place),last:0,reduce:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')}
  scenes.set(canvas,scene)
 }
 if(s.motion){
  // Recreate the exact easing values, even after a cut or a resize.
  for(const k of motionKeys)scene[k]=s.motion[k]
  scene.last=s.t
 }
 const {p,bg}=scene
 p.boxer=opponent(s.fighter);p.ownKit=s.ownKit;p.vest=s.vest
 const {c,start,end,rect,oval,shape}=p
 const t=Number.isFinite(s.t)?s.t:performance.now(),dt=min(80,max(0,t-scene.last))
 const hand=s.hand==='right'?1:-1,progress=cap(s.progress||0)
 // A subsequent miss or block must not reverse a hit already in progress.
 const hitHand=s.hitHand??s.hand,blow=hitHand==='right'?-1:1
 const lastHit=s.contacts?.[hitHand]
 const zone=s.hitZone??lastHit?.zone
 const power=impactPower(s.hitPower??lastHit?.power)
 const lerp=(k,v,rate=85)=>{const x=scene[k];scene[k]=scene.last&&x!=null?x+(v-x)*(1-Math.exp(-dt/rate)):v;return scene[k]}
 const lobby=s.mode==='lobby'||s.mode==='over'
 const active=s.mode==='play'||s.mode==='pause'
 // Stabilize direction through contact. An attack can end on the very
 // sample that starts the CPU's post-punch recovery or the player's counter.
 const fake=active&&s.phase==='feint'
 const atk=active&&(s.phase==='windup'||s.action==='guard'||s.action==='duck')
 if(atk||fake||scene.delivery==null){
  scene.delivery=(s.attackHand??s.side)==='right'?1:-1
  scene.isHook=s.action==='duck'||s.attackKind==='hook'
  scene.isBody=s.attackKind==='body'
  scene.rising=s.attackKind==='uppercut'
 }
 const delivery=scene.delivery
 const arc=lerp('arc',scene.isHook?1:0,41)
 const pressure=lerp('pressure',active?cap(s.pressure??.52):.52,183)
 const fatigue=active?cap(1-(s.opponentStamina??100)*.01):0
 const gas=lerp('gas',active&&s.winded?1:0,210)
 const stagger=lerp('stagger',active&&s.phase==='stagger'?1:0,81)
 const covered=pulse(s.covered,45,204)
 const reaction=pulse(s.hit-38,31,287)*(.14+.86*power)
 const folded=torsoHit(zone)
 const flinch=folded?0:reaction,hurt=pulse(s.hurt,43,307)
 const fold=folded?reaction*(zone==='body'?1:.58):0
 const block=pulse(s.block,37,254)
 const incoming=atk?ease((progress-.76)/.24):0
 const evade=pulse(s.evade,20,155)
 const blast=lerp('blast',max(incoming,evade,block,hurt),atk?20:54)
 const prep=lerp('prep',fake?.82*sin(PI*progress):atk?ease(progress*4.4)*(1-ease((progress-.69)/.22)):0,48)
 const open=side=>!active?false:
   typeof s.opponentGuard?.[side==='right'?1:0]==='boolean'?
   !s.opponentGuard[side==='right'?1:0]:s.action===side||s.action==='open'
 const dropL=lerp('dl',open('left')&&!(atk&&delivery<0)?1:0,61)
 const dropR=lerp('dr',open('right')&&!(atk&&delivery>0)?1:0,61)
 const leftUp=lerp('pl',s.guard?.[0]===false?0:1,55),rightUp=lerp('pr',s.guard?.[1]===false?0:1,55)
 // Turn through the shoulders as the lead foot changes. The front
 // glove sits closer to the player, with the rear hand by the cheek.
 const stance=lerp('stance',s.lead==='left'?-1:s.lead==='right'?1:0,145)*(1-blast)
 const twist=delivery*(blast-prep*.96)+(dropR-dropL)*.59+sin(t*.004)*.35+stance*.28
 const down=lerp('ko',s.fall??(s.ko?1:0),s.fall!=null?40:s.ko?333:94)
 const duck=lerp('duck',s.duck?1:0,60),dx=lerp('dx',min(1,max(-1,s.lean||0)),59)
 const pose=lerp('pose',lobby?1:0,117)
 const swing=(side,age,style)=>{
  age=age??(hand===side?s.punch:9999)??9999
  return {age,style:style||'straight',strike:punchMotion(age)}
 }
 const left=swing(-1,s.leftPunch,s.leftStyle),right=swing(1,s.rightPunch,s.rightStyle)
 const huge=s.hitLevel==='huge',calm=!!scene.reduce?.matches,kicked=s.hitLimb==='foot',thrown=huge&&!kicked&&!calm,jolt=thrown?snap(s.hit-38):0
 const F={t,stance,gloves:s.gloves,rising:scene.rising?1:0,footwork:lerp('step',active?s.stepX||0:0,163),roll:lerp('roll',active?s.slipX||0:0,100),low:scene.isBody?1:0,arc,blast,flinch,fold,power,hurt,hand,blow,twist,prep,block,down,duck,dropL,dropR,leftUp,rightUp,
   spray:cap((s.hit??9999)/346),groggy:s.groggy||0,flat:s.fall==null?0:cap((s.fall-.55)/.45),floor:s.floor?.tilt||0,huge,zone,jolt,shove:shove(kicked&&!calm?s.hit-30:-1,s.hitLevel,power),left,right,pressure,delivery,stagger,covered,fatigue,gas}
 const shake=flinch*3.8+fold*1.6+hurt*10+block*4+covered*1.8
 const trans=scene.reduce?.matches?0:1
 const offsetX=trans*(shake*sin(t*.091)-dx*83),offsetY=trans*(shake*cos(t*.079)-duck*124+hurt*42)
 scene.last=t
 // Camera motion and background parallax stay distinct from the fist paths.
 c.setTransform(1,0,0,1,0,0)
 c.drawImage(bg,-W*.045+offsetX*H/2400,-H*.065+offsetY*H/2750,W*1.09,H*1.13)
 c.setTransform(H/900,0,0,H/900,W/2,0)
 for(let i=0;i<55;i++){
  const x=sin(i*28.323)*w*.48+sin(i+t*.0007)*22
  const y=((i*149-t*(.011+.007*sin(i)))%600+600)%600+123
  oval(x,y,i%3===0?1.7:1,1.2,'#ffe39472')
 }
 if(s.stars)paintStars(c,w,s.stars,{hide:!!s.fingers,calm:!trans})
 const fit=min(1,w/735),x0=-pose*min(w*.23,max(0,(w-480)*.49))
 if(s.equipment&&!lobby){
  F.targets=trainingMap(w,t,s.equipment)
  paintEquipment(p,F.targets,s,thrown?{push:jolt,sway:sway(s.hit-38),side:blow}:kicked&&!calm?{push:F.shove.back,sway:sway(s.hit-30)*(huge?1.8:.7+.5*power),side:blow}:null)
  F.targetX=0;F.targetY=400
 }else{
  start(x0+offsetX,offsetY+(1-fit)*375,fit,fit,trans*hurt*.023)
  F.targets=arenaTargets(canvas,t)
  fighter(p,s,F)
  end()
 }
 const tx=F.targetX*fit+offsetX,ty=F.targetY*fit+offsetY+(1-fit)*375
 if(s.kick&&!lobby)paintLegs(p,F.targets,s.kick,{calm})
 if(pose<.98){
  const x=offsetX*.34,y=offsetY*.19+pose*285
  for (const [key,strike] of [['left',left],['right',right]]){
   const event=s.contacts?.[key]
   if(!event||strike.age<0||strike.age>=(event.level==='huge'?463:290))continue
   const point=F.targets.resolve(event.anchor)??event
   if(!Number.isFinite(point.x)||!Number.isFinite(point.y))continue
   strike.aim={x:point.x-x,y:point.y-y}
   strike.impact={...point,blocked:event.blocked,miss:event.zone==='miss',level:event.level,
    power:impactPower(event.power??(key===hitHand&&!event.blocked?power:1))}
  }
  F.targetX=tx-x
  F.targetY=ty-y
  start(x,y)
  c.globalAlpha=1-pose
  pov(p,F,w)
  end()
 }
 // Keep the warning edge legible behind a player's raised glove, in
 // particular when a body shot or an uppercut comes up from below.
 // Follow the exact drawn contour, including during a shoulder fake.
 if(F.highlight){
  const {m,opacity,hue,rim}=F.highlight
  c.save()
  c.setTransform(m.a,m.b,m.c,m.d,m.e,m.f)
  c.globalAlpha=.92*opacity
  p.stroke(rim,15,'#06112bd1')
  p.stroke(rim,7,hue)
  c.restore()
 }
 if(!lobby&&s.contacts){
  for(const strike of [left,right]){
   const {impact,age}=strike
   if(!impact||impact.miss||age<=43)continue
   if(impact.level==='huge')burst(p,impact.x,impact.y,age-43)
   if(age<263)contact(p,impact.x,impact.y,impact.blocked,(age-43)/220,strike===left?-1:1,strike.strike,impact.power,impact.level)
  }
 }else if(!lobby){
  // Impact happens slightly after extension starts, near knuckle contact.
  const guarded=(s.covered??9999)<(s.hit??9999)
  const age=guarded?s.covered:s.hit
  const side=hand<0?left:right
  const upper=/upper/i.test(side.style)
  if(age>43&&age<263){
   const x=tx+(guarded?106:64)*hand
   const y=ty+(upper?76:26)
   contact(p,x,y,guarded,(age-43)/220,hand,side.strike)
  }
 }
 // A missed pad leaves a brief mark where the fist actually went.
 // Wait for the glove to pull back. Pending previews have no direction.
 if(active&&s.equipment&&s.contacts){
  for(const [key,age] of [['left',left.age],['right',right.age]]){
   const event=s.contacts[key]
   if(!event?.missDirection||event.zone!=='miss'||age<155||age>=675)continue
   const px=max(-w/2+24,min(w/2-24,event.x))
   const py=max(55,min(848,event.y))
   start(px,py,fit,fit)
   c.globalAlpha=cap((age-155)/70)*cap((675-age)/225)
   p.oval(0,0,20,20,'#101521dc')
   p.stroke('M-9 -9L9 9M9 -9L-9 9',6,'#ffae80')
   end()
  }
 }
 if((hurt>.05||block>.05||flinch>.24)&&trans){
  const q=max(block,hurt,flinch*.5)
  start()
  c.globalAlpha=.41*q
  for(let i=0;i<42;i++){
   const a=i*2*PI/42,l=1+sin(i*19.72)*.22
   shape([w*.82*cos(a),445+830*sin(a),w*.82*cos(a+.026),445+830*sin(a+.026),w*.3*l*cos(a),419+350*l*sin(a)],i%3?bone:ink)
  }
  end()
 }
 if(hurt>.08)rect(-w/2,0,w,900,'rgba(223,43,17,'+(hurt*.15)+')')
 if(s.kick&&!lobby)paintCall(p,F.targets,s.kick,{calm})
 if(s.floor)drawFloor(canvas,p,w,s.floor,scene.reduce?.matches)
 if(s.fingers&&!lobby)drawFingers(p,w,s.fingers)
 return F.targets
}
