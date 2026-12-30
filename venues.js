// Scenic layers are painted at resize or on a change of room. None of
// this runs in pose inference, contact mapping or the per-frame draw loop.
const ink='#0e1020'
const {ceil,abs,sin,cos,PI}=Math

function arches(p,h,rand){
 const {rect,path,start,end,shape,oval,grad,glow,stroke}=p
 rect(-h,-80,h*2,1090,grad(0,0,0,720,'#0e1a29','#244253','#1c3040','#111824'))
 // Distressed masonry, with the old paint still on the bottom half.
 for(let y=10,a=0;y<665;y+=23,a++){
  for(let x=-h-(a%2)*28;x<=h;x+=57){
   rect(x,y,55,21,rand()>.65?'#ff987315':rand()>.5?'#07111e2d':'#10243155')
  }
 }
 rect(-h,424,h*2,285,'#1e55547d')
 rect(-h,423,h*2,4,'#7cbba946')
 for(let i=-ceil(h/580);i<=ceil(h/580);i++){
  start(540*i,67)
  path('M-259 604V319C-259 26 259 26 259 319V604H221V320C220 80 -221 80 -221 320V604Z','#152133','#354653',6)
  path('M-226 305C-225 74 225 74 226 305V372H-226Z',
    grad(0,166,0,365,i<0?'#e4f6db':'#5c939c',i<0?'#82b8b0':'#325062','#27384b'),ink,10)
  for(let k=-4;k<=4;k++){
   const top=132+Math.pow(abs(k),2.52)*3.1
   rect(k*50-4,top,7,371-top,'#132736')
  }
  rect(-221,298,446,8,'#223247')
  rect(-205,236,410,8,'#223247')
  for(let n=0;n<13;n++){
   const a=(n-6)*.242
   start(231*sin(a),326-209*cos(a),1,1,a)
   rect(-3,-22,4,33,'#080f1d90');end()
  }
  rect(-258,320,3,285,'#7bb7be91')
  end()
 }
 // A second rope, hooks for the jump ropes and an old radiator.
 for(const s of [-1,1]){
  start(s*362,474,s,1)
  rect(-5,0,215,12,'#0f1621')
  for(let j=0;j<25;j++){
   rect(j*8,92,7,81,'#41596a');rect(j*8,92,1,80,'#7a898b')
  }
  for(let j=0;j<5;j++){
   start(20+j*35,5,1,.64+rand()*.5)
   oval(0,0,6,7,'#896355')
   stroke('M-3 4Q-32 137 1 135Q32 136 2 8',4,j%2?'#9c5d3d':'#0c1a29')
   end()
  }
  end()
 }
 for(let j=0;j<7;j++){
  const x=-760+55*j
  shape([x,240,x+rand()*100,240,x+830,737,x+467,737],grad(x,260,x+430,680,'#bcffff2c','#62fff100'))
 }
 // Hanging leather bags, farther back than the interactive one.
 for(const x of [-668,594,771]){
  start(x,348,.83,.83)
  stroke('M-58 4L5 -113L52 2M5 -111V-379',7,'#09131f')
  path('M-67 -4Q-66 -24 0 -21Q67 -21 70 2V280Q67 313 0 310Q-65 310 -68 284Z',grad(-72,0,71,0,'#1c2131','#34404b','#101a29','#0d1522'),ink,7)
  for(const y of [6,266])rect(-69,y,139,16,'#49363c')
  rect(-49,27,7,211,'#8ec4b459')
  end()
 }
 // The old round clock and club sparrow insignia.
 start(-275,326)
 oval(0,0,54,54,ink);oval(0,0,46,46,'#fbeac1')
 for(let i=0;i<12;i++){start(0,0,1,1,i*PI/6);rect(-2,-43,4,9,ink);end()}
 stroke('M-18 -15L0 0L28 -20',4,ink);oval(0,0,4,4,'#f06135');end()
 start(269,315)
 path('M-66 -46L0 -71L63 -45V29L0 86L-64 29Z','#172939','#ea9d63',6)
 path('M-84 -29L-17 -15L0 4L25 -39L36 -30L94 -49L26 7L3 53L-10 29L-62 15L-26 11Z','#b6dcd0')
 oval(26,-26,3,3,ink);end()
 // Low beams, strip lighting and the railway vault.
 for(let j=-2;j<=2;j++){
  start(j*480,116,1,1,-.026*j)
  rect(-231,-27,470,44,ink)
  rect(-176,23,353,8,'#abbec1');rect(-180,18,360,6,'#f8ffcb')
  glow(0,19,245,'#a8ffdd58','#9afaf800')
  end()
 }
 glow(-513,275,365,'#ffd89161')
 rect(-h,380,2*h,305,grad(0,340,0,691,'#19273f00','#0b1b3344','#061321f0'))
}

function underground(p,h,rand){
 const {rect,start,end,path,shape,stroke,glow,oval,grad}=p
 rect(-h,-85,h*2,1030,grad(0,120,0,616,'#1b1724','#693f3a','#3b2731','#10101c'))
 for(let n=-ceil(h/210);n<=ceil(h/210);n++){
  start(n*210,225)
  rect(-104,0,205,356,'#9a746f20')
  rect(97,2,6,339,'#47353a')
  for(let i=0;i<50;i++)rect(-96+rand()*180,18+rand()*324,1+rand()*10,rand()*40,rand()>.5?'#bf8c6e17':'#291e292a')
  end()
 }
 for(const s of [-1,1]){
  start(0,0,s,1)
  for(let n=0;n<4;n++){
   const dx=31*n
   shape([86+dx,278,628+dx*5,-18,929+dx*4,-19,324+dx,278],'#352130')
  }
  path('M196 222L835 23V52L192 244Z',ink)
  path('M203 224L834 41V48L206 231Z','#925041')
  start(399,202)
  rect(-63,-180,126,557,'#1d1b26')
  rect(-63,-126,43,543,'#583733');rect(-59,14,4,320,'#fe8748')
  for(let j=0;j<4;j++){start(-59,171+39*j);shape([0,12,34,0,34,23,0,37],j%2?'#151521':'#d98b43');end()}
  end();end()
 }
 for(let i=0;i<4;i++){
  const y=153+28*i
  rect(-h,y,2*h,27,ink);rect(-h,y+2,2*h,8,i===2?'#ae5634':'#47414a')
  for(let x=-780;x<h;x+=310)rect(x,y-5,13,37,'#181622')
 }
 for(let j=-2;j<=2;j++){
  start(j*306,284+rand()*42)
  stroke('M0 -52V7',5,ink);path('M-35 21L-16 0H15L35 21Z',ink)
  oval(0,20,31,5,'#ffdd7e')
  shape([-31,23,30,23,181,369,-184,369],grad(0,21,0,343,'#ff9b3547','#ff560700'))
  glow(0,22,191,'#ff913cce','#ff530000')
  end()
 }
 rect(-h,301,h*2,404,grad(0,304,0,660,'#93221307','#69211652','#160f20'))
}

function empire(p,h,rand){
 const {start,end,rect,path,shape,oval,stroke,grad,glow}=p
 rect(-h,-80,2*h,940,grad(0,20,0,650,'#251735','#903647','#52283a','#191629'))
 for(let j=-ceil(h/256);j<=ceil(h/256);j++){
  start(j*256,136)
  rect(-126,0,252,506,'#541f32')
  for(let i=0;i<13;i++)rect(-125+19*i,23,14,310,grad(0,0,0,300,'#371326','#8e283d','#381a32'))
  path('M-129 -12Q0 90 129 -12V57Q0 169 -129 52Z','#8b2539','#c87544',6)
  rect(-128,-19,256,11,'#a06345')
  for(const s of [-1,1]){
   start(s*98,0,s,1);rect(-10,47,26,399,'#b78751');rect(-6,63,7,340,'#f2c177')
   path('M-19 59L-29 25L-10 44L4 11L9 42L28 24L18 59Z','#c89d5e')
   end()
  }
  for(let k=0;k<16;k++){
   const x=k*14-103,y=209+39*rand()
   oval(x,y,8,11,'#201524');rect(x-7,y+7,14,24,'#181826')
  }
  rect(-126,246,252,66,'#292032')
  rect(-128,246,256,6,'#ffc874')
  for(let k=-4;k<=4;k++)oval(k*25,278,4,14,'#b77b54')
  rect(-128,307,256,5,'#985638')
  end()
 }
 for(let j=-2;j<=2;j++){
  start(j*487,239+abs(j)*22,.94)
  stroke('M0 -321V12',4,'#c58e51')
  oval(0,12,78,11,'#b47345')
  for(let i=-4;i<=4;i++){
   const d=sin(i*1.86+1)*9
   rect(i*17,5,3,67-abs(i)*11+d,'#db9c62')
   oval(i*17,72-abs(i)*11+d,5,11,'#fff9bd')
   oval(i*17,-6,4,12,'#fffcd7')
  }
  glow(0,15,191,'#ffd07395');end()
 }
 rect(-h,339,h*2,360,grad(0,336,0,690,'#7a1e3300','#551b2d90','#100e20'))
}

function stadium(p,h,rand){
 const {rect,start,end,shape,oval,path,grad,glow}=p
 rect(-h,-70,h*2,940,grad(0,15,0,735,'#07132a','#15395b','#103549','#101425'))
 for(let row=0;row<4;row++){
  // Elliptical tiers, screens and aisles.
  for(let x=-h;x<h;x+=15){
   const y=204+row*75-.00015*x*x
   if(y<0)continue
   for(let i=0;i<7;i++){
    rect(x+rand()*8,y-10+rand()*48,rand()*6+2,5,rand()<.71?'#141f3c':rand()>.5?'#80bfdb':'#806666')
   }
   rect(x,y+38,18,20,'#070d1e')
   rect(x,y+39,18,4,row%2?'#be3c46':'#7ce3ee')
   if(row===1||row===3)rect(x,y+48,8,4,'#e58647')
  }
 }
 for(const s of [-1,1]){
  start(0,0,s,1)
  for(let k=0;k<6;k++){
   const x=116+k*117
   shape([x,110,x+24,114,120+k*209,698,-250+k*210,696],grad(x,130,x-120,620,'#93faff3e','#3995ee00'))
  }
  path('M0 150L1074 -42V28L0 181Z','#060e25')
  for(let j=0;j<14;j++){
   start(119+j*55,157-j*9,.76,.76,-.13)
   rect(-35,-32,69,71,'#0c1933')
   for(let i=-1;i<2;i++){oval(i*20,-10,8,9,'#fffdeb');oval(i*20,11,8,9,'#ace4ff')}
   glow(0,1,109,'#aeeeff65','#6497ff00')
   end()
  }
  glow(470,143,396,'#2da1ff6e','#2da1ff00')
  end()
 }
 for(let i=0;i<63;i++){
  const x=rand()*h*2-h,y=219+rand()*280-.00017*x*x
  glow(x,y,10+rand()*14,'#b4fdffa8','#55a4ff00')
  oval(x,y,2.5,2.5,'#fcfff1')
 }
 rect(-h,393,2*h,248,grad(0,378,0,643,'#196db700','#1332598c','#0b1631'))
}

const layers={gym:arches,cellar:underground,show:empire,big:stadium}
export function room(p,place,h,rand){
 const paint=Object.hasOwn(layers,place)&&layers[place]
 if(paint)paint(p,h,rand)
 return !!paint
}
export const audience={
 hall:['#392736','#292134','#172034','#0d1423','#ffcd79','#cc875c'],
 big:['#193354','#152947','#121e38','#0a1129','#87c5f8','#b4afc7'],
 cellar:['#542f31','#49232b','#221a29','#100e1b','#fe8147','#ce7348'],
 show:['#421b34','#311931','#23152e','#110e21','#ffd480','#e88962']
}
export const floors={
 gym:['#425f5d','#1d3c50','#101522'],
 hall:['#61413b','#213042','#101522'],
 cellar:['#63392e','#3b2030','#141120'],
 show:['#8f513e','#41283b','#161321'],
 big:['#275998','#163c6f','#111829']
}
