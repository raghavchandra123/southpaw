// Contact map for arena.js. One map per rendered opponent. No image readback.
// Coordinates are in logical ring units: x=0 at center, y=0 at top, height=900.
// The final canvas transforms, including CSS resolution scaling, are sampled at
// draw time. This avoids another copy of the changing animation equations.
const TR=(x,y,scale=1,h=scale,r=0)=>({
 a:scale*Math.cos(r), b:scale*Math.sin(r), c:-h*Math.sin(r), d:h*Math.cos(r), e:x, f:y
})
function join(m,n){
 return {a:m.a*n.a+m.c*n.b,b:m.b*n.a+m.d*n.b,c:m.a*n.c+m.c*n.d,d:m.b*n.c+m.d*n.d,
   e:m.a*n.e+m.c*n.f+m.e,f:m.b*n.e+m.d*n.f+m.f}
}
function map(m,x,y){return {x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f}}
function unmap(m,x,y){
 const det=m.a*m.d-m.c*m.b, X=x-m.e,Y=y-m.f
 return {x:(m.d*X-m.c*Y)/det,y:(m.a*Y-m.b*X)/det}
}
function toLogical(c) {
 const u=900/c.canvas.height
 return join(TR(-c.canvas.width*u/2,0,u),c.getTransform())
}
// Flatten once at load time. Both sides reuse these local silhouettes.
const subdivisions=24
function polygon(...segments) {
 const out=[]
 for (const seg of segments){
  if(seg.length===2)out.push(seg)
  else{
   const [x0,y0]=out.at(-1), [cx,cy,x1,y1]=seg
   for(let i=1;i<=subdivisions;i++){
    const u=i/subdivisions,v=1-u
    out.push([v*v*x0+2*u*v*cx+u*u*x1,v*v*y0+2*u*v*cy+u*u*y1])
   }
  }
 }
 return out
}
// Trim the belt curve M-142 268 Q-4 300 142 266 at the two waist edges.
// The intersections lie at curve parameters .067866 and .942710.
const trunk=polygon([-57,-130],[-66,-76],[-173,-30],[-218,-1,-197,74],[-152,213],[-123,270],
 [-123.2321,272.0394],[-2.0286,296.1159,125.2977,269.6791],[125,267],
 [162,183],[200,35],[212,-12,132,-44],[71,-71],[53,-143])
const skull=polygon([-74,4],[-81,-49],[-78,-65],[-81,-71],[-74,-74],[-72,-87],[-62,-92],[-56,-104],[-36,-104],[-25,-113],[-17,-111],[-7,-118],[11,-112],[27,-116],[32,-109],[56,-102],[67,-91],[79,-84],[76,-76],[82,-60],[74,12],[69,48],[49,77],[20,102],[-23,100],[-59,72],[-72,37])
const ear=polygon([0,5],[28,-19,22,14],[12,41],[-3,45])
const shoulder=polygon([-55,19],[-57,-27,-31,-46],[-11,-64,25,-51],[57,-38,56,15],[51,41],[33,58],[5,66],[-23,54])
const elbow=Array.from({length:4*subdivisions},(_,i)=>[Math.cos(i*Math.PI/(2*subdivisions)),Math.sin(i*Math.PI/(2*subdivisions))])
const glove=polygon([-59,-60],[-41,-84,-5,-83],[35,-84,54,-67],[74,-51,72,-15],[68,10],[70,23],[63,42],[62,52],[23,74,-39,56],[-55,43],[-62,23],[-66,-4])
const thumb=polygon([-35,59],[-74,47,-85,12],[-97,-22,-73,-27],[-42,-22])
const cuff=polygon([-55,28],[-52,112],[-34,126],[29,126],[61,110],[55,25])
const tape=polygon([-52,103],[12,121,56,97],[56,118],[12,145,-47,125])
const forearm=[[-51,0],[-47.94,.30],[-57,1],[57,1],[51,.38],[51,0]]
const upperArm=[[-67,0],[-62.98,.30],[-48,1],[48,1],[67,.38],[67,0]]
// Nearest point on a polygon with a circular fist footprint. Test in logical
// space because local transforms include mirroring, shear and unequal scales.
function nearest(px,py,pts,m){
 // Transform vertices as we visit edges, without an array of temporary points.
 let inside=false,min2=Infinity,bestX,bestY
 const last=pts[pts.length-1]
 let ax=m.a*last[0]+m.c*last[1]+m.e,ay=m.b*last[0]+m.d*last[1]+m.f
 for(let i=0;i<pts.length;i++){
  const p=pts[i],bx=m.a*p[0]+m.c*p[1]+m.e,by=m.b*p[0]+m.d*p[1]+m.f
  const vx=bx-ax,vy=by-ay
  if((ay>py)!==(by>py)&&px<vx*(py-ay)/vy+ax)inside=!inside
  const f=Math.max(0,Math.min(1,((px-ax)*vx+(py-ay)*vy)/(vx*vx+vy*vy||1)))
  const x=ax+vx*f,y=ay+vy*f,d=(px-x)**2+(py-y)**2
  if(d<min2){min2=d;bestX=x;bestY=y}
  ax=bx;ay=by
 }
 return inside?{x:px,y:py,distance:0}:{x:bestX,y:bestY,distance:Math.sqrt(min2)}
}
function contact(layer,q){
 const local=unmap(layer.m,q.x,q.y)
 const zone=layer.id==='trunk'&&local.y<95?'chest':layer.zone
 return {zone,hand:layer.hand,blocked:layer.block,distance:q.distance,x:q.x,y:q.y,
   anchor:{id:layer.id,u:local.x,v:local.y}}
}
const asBone=(x,y,X,Y,side)=>TR(x,y,side,Math.max(1,Math.hypot(X-x,Y-y)),Math.atan2(y-Y,x-X)+Math.PI/2)

export function arenaTargets(canvas,t) {
 const w=canvas.width*900/canvas.height
 const layers=[],byId=new Map()
 function add(id,zone,m,points,hand=null,block=false) {
  const layer={id,zone,m,points,hand,block}
  layers.push(layer);byId.set(id,layer)
 }
 const at=(id,x,y)=>{const layer=byId.get(id);return layer?map(layer.m,x,y):null}
 return {
  t,width:w, layers,
  // Call after fighter start(cx,cy,zoom,zoom,turn), just before torso().
  torso(c,twist) {
   const m=toLogical(c)
   add('trunk','body',join(m,{a:1,b:0,c:.07*twist,d:1,e:0,f:0}),trunk)
  },
  // Call just before face(), inside its start()/end() block.
  head(c){
   const m=toLogical(c)
   for(const side of [-1,1])add('ear'+side,'head',join(m,TR(68*side,3,side,1)),ear)
   add('head','head',m,skull)
  },
  // Call at the glove() site in boxingArm, after both limb() transforms end.
  arm(c,{side,sx,sy,ex,ey,cuffX,cuffY,x,y,size,a,attack}) {
   const m=toLogical(c),hand=side<0?'left':'right'
   const base=join(m,TR(x,y,size*side,size,a))
   const pad=join(base,TR(0,attack*10,1+attack*.17,1+attack*.05))
   add(hand+'Upper','arm',join(m,asBone(sx,sy,ex,ey,side)),upperArm,hand,true)
   const shoulderAngle=Math.atan2(sy-ey,sx-ex)+Math.PI/2
   add(hand+'Shoulder','arm',join(m,TR(sx,sy,side*67/56,67/56,shoulderAngle)),shoulder,hand,true)
   add(hand+'Elbow','forearm',join(m,TR(ex,ey,51,53)),elbow,hand,true)
   add(hand+'Fore','forearm',join(m,asBone(ex,ey,cuffX,cuffY,side)),forearm,hand,true)
   add(hand+'Cuff','glove',base,cuff,hand,true)
   add(hand+'Tape','glove',base,tape,hand,true)
   add(hand+'Thumb','glove',pad,thumb,hand,true)
   add(hand,'glove',pad,glove,hand,true)
  },
  centers() {
   return {head:at('head',0,0),chin:at('head',0,72),chest:at('trunk',0,36),body:at('trunk',0,174),
     left:at('left',0,-10),right:at('right',0,-10)}
  },
  // Describe a miss relative to the closest scoring silhouette on this
  // exact frame. An intercepting forearm is not a scoring target.
  missDirection(x,y){
   if(!Number.isFinite(x)||!Number.isFinite(y))return null
   let closest
   for(const l of layers){
    if(l.block)continue
    const q=nearest(x,y,l.points,l.m)
    if(!closest||q.distance<closest.distance)closest=q
   }
   if(!closest||closest.distance===0)return null
   const dx=x-closest.x,dy=y-closest.y
   return Math.abs(dx)>Math.abs(dy)?dx<0?'Left':'Right':dy<0?'High':'Low'
  },
  // Map a point from DOM client pixels (including the canvas CSS offset).
  fromClient(clientX,clientY){
   const r=canvas.getBoundingClientRect()
   return {x:((clientX-r.left)/r.width-.5)*w,y:(clientY-r.top)/r.height*900}
  },
  toClient(x,y){
   const r=canvas.getBoundingClientRect()
   return {x:r.left+(x/w+.5)*r.width,y:r.top+y*r.height/900}
  },
  // Test foreground first. A raised glove covering a cheek intercepts a hit.
  // A lowered glove only intercepts a physically overlapping body trajectory.
  hit(x,y,radius=0,hand=null,counts=()=>true){
   if(![x,y,radius].every(Number.isFinite)||radius<0)return null
   for(let i=layers.length-1;i>=0;i--){
    if(!counts(layers[i]))continue
    const q=nearest(x,y,layers[i].points,layers[i].m)
    if(q.distance<=radius)return contact(layers[i],q)
   }
   return {zone:'miss',blocked:false,hand:null,x,y,anchor:null}
  },
  // The visible outline nearest to a point, front layer first on a tie.
  closest(x,y,counts=()=>true){
   let best,front
   for(let i=layers.length-1;i>=0;i--){
    if(!counts(layers[i]))continue
    const q=nearest(x,y,layers[i].points,layers[i].m)
    if(!best||q.distance<best.distance){best=q;front=layers[i]}
   }
   return best?contact(front,best):null
  },
  resolve(anchor){
   return anchor?at(anchor.id,anchor.u,anchor.v):null
  }
 }
}
