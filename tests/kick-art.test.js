import test from 'node:test'
import assert from 'node:assert/strict'
import {paintLegs,paintCall,kickShield} from '../kick-art.js'
import {LegMotion} from '../kick-motion.js'
import {trainingMap,paintEquipment} from '../equipment.js'
import {paintRing} from '../arena.js'

const numbers=d=>d.match(/[MLHVCQZ][^MLHVCQZ]*/g).flatMap(s=>{
 const n=(s.slice(1).match(/-?\d*\.?\d+/g)??[]).map(Number)
 return s[0]==='H'?n.map(x=>[x,null]):s[0]==='V'?n.map(y=>[null,y]):n.flatMap((x,i)=>i%2?[]:[[x,n[i+1]]])
})
// A painter that only remembers how far everything drawn reaches.
function sketch(){
 const stack=[[1,0,0,1,0,0]],seen=[],c={globalAlpha:1,save(){},restore(){},beginPath(){},stroke(){},arc(x,y,r){mark(x-r,y-r);mark(x+r,y+r)},ellipse(x,y,a,b){mark(x-a,y-b);mark(x+a,y+b)}}
 const mark=(x,y)=>{const [a,b,d,e,f,g]=stack.at(-1);x??=0;y??=0;assert(Number.isFinite(x+y));if(c.globalAlpha>.02)seen.push([a*x+d*y+f,b*x+e*y+g])}
 const p={c,start(x,y,sx=1,sy=sx,r=0){for(const n of [x,y,sx,sy,r])assert(Number.isFinite(n));const [a,b,d,e,f,g]=stack.at(-1),u=Math.cos(r),v=Math.sin(r);stack.push([(a*u+d*v)*sx,(b*u+e*v)*sx,(d*u-a*v)*sy,(e*u-b*v)*sy,a*x+d*y+f,b*x+e*y+g])},
  end(){stack.pop();c.globalAlpha=1},path(d){for(const [x,y] of numbers(d))mark(x,y)},stroke(d){p.path(d)},shape(v){for(let i=0;i<v.length;i+=2)mark(v[i],v[i+1])},oval(x,y,a,b){mark(x-a,y-b);mark(x+a,y+b)},rect(x,y,w,h){mark(x,y);mark(x+w,y+h)}}
 return {p,seen,top:()=>Math.min(...seen.map(q=>q[1])),left:()=>Math.min(...seen.map(q=>q[0])),right:()=>Math.max(...seen.map(q=>q[0])),depth:()=>stack.length}
}
const trunk=width=>({width,centers:()=>({body:{x:0,y:610}}),resolve:a=>a&&{x:a.u,y:445+a.v}})
const kick=(leg,age,more={})=>({leg:null,foot:0,knee:0,up:0,kicked:false,age,call:null,hit:{id:1,kick:1,leg,x:0,y:619,anchor:{id:'trunk',u:leg==='left'?-26:26,v:174},level:'solid',power:.6,...more}})

test('the boot goes in at the belly and leaves his face alone, on a wide wall and in a narrow window',()=>{
 for(const width of [506,900,1672,2400])for(const leg of ['left','right'])for(const level of ['touch','solid','huge']){
  const motion=new LegMotion(),map=trunk(width)
  for(let t=0;t<900;t+=1000/60){
   const s=sketch(),k=motion.view(kick(leg,t,{level}),t),burst=t<340
   paintLegs(s.p,map,k)
   assert.equal(s.depth(),1)
   if(s.seen.length)assert(s.top()>(burst?level==='huge'?360:395:500),level+' at '+t+' reaches '+s.top())
   if(t>420&&s.seen.length)assert(leg==='left'?s.left()<0:s.right()>0)
  }
  const s=sketch();paintLegs(s.p,map,motion.view(kick(leg,1500,{level}),1500));assert.equal(s.seen.length,0,'the leg is still there')
 }
})
test('the leg comes up on his own side while his foot is only on its way',()=>{
 for(const leg of ['left','right']){
  const motion=new LegMotion();let s
  for(let t=0;t<200;t+=16){s=sketch();paintLegs(s.p,trunk(1672),motion.view({leg,foot:.6,knee:.5,up:t,kicked:false,age:1e6,hit:null,call:null},t))}
 
 assert(s.seen.length);assert(leg==='left'?s.right()<20:s.left()>-20);assert(s.top()<880&&s.top()>540)
 }
})
test('less motion means no shock ring and no pulse, but the same kick',()=>{
 const at=calm=>{const s=sketch();paintLegs(s.p,trunk(1672),{legs:[{side:1,lift:0,reach:1,age:70,anchor:{id:'trunk',u:26,v:174},level:'huge',power:1}]},{calm});return s.seen.length}
 assert(at(true)>30&&at(true)<at(false))
 const call=(age,calm)=>{const s=sketch();paintCall(s.p,trunk(1672),{call:{id:1,age,left:.5,leg:'right'}},{calm});return s.seen}
 assert.deepEqual(call(400,true),call(900,true));assert.notDeepEqual(call(400,false),call(900,false))
})
test('the sign is on the side of the leg it asks for, over the belly, and is gone with the call',()=>{
 for(const map of [trunk(1672),trainingMap(1672,0,{kind:'pads',time:0,seq:0}),trainingMap(1672,0,{kind:'bag',time:0})]){
  const draw=leg=>{const s=sketch();paintCall(s.p,map,{call:{id:1,age:300,left:.8,leg}});return s}
  const left=draw('left'),right=draw('right')
  assert(left.left()+left.right()<0&&right.left()+right.right()>0);assert(right.top()>470)
  const none=sketch();paintCall(none.p,map,{call:null});assert.equal(none.seen.length,0)
 }
})
const bright=hex=>{const n=i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*n(1)+.7152*n(3)+.0722*n(5)}
test('the shield is quiet until he asks, and then it lights up with a bigger boot in its middle',()=>{
 const parts=(down,leg)=>{
  const s=sketch(),all=[],{path}=s.p,map=trainingMap(1672,0,{kind:'pads',time:0,seq:0,shield:down}),{x,y,rx,ry}=map.shield,call=leg?{id:1,age:300,left:.8,leg}:null
  s.p.c.restore=()=>{s.p.c.globalAlpha=1}
  s.p.path=(d,fill)=>{const n=s.seen.length;path(d);const q=s.seen.slice(n);if(q.length&&fill)all.push({fill,left:Math.min(...q.map(a=>a[0])),right:Math.max(...q.map(a=>a[0]))})}
  kickShield(s.p,{x,y,size:rx/122,drop:92*down,back:0},{call,age:1e6,hit:null})
  const shield=all.length;paintCall(s.p,map,{call},{calm:true})
  return {x,rx,ry,all,sign:all.slice(shield)}
 }
 const rest=parts(0),wide=a=>a.right-a.left,boot=rest.all.at(-3)
 assert(rest.all.every(a=>bright(a.fill)<.35),'something on the resting shield shines: '+boot.fill)
 for(const leg of ['left','right']){
  const {x,rx,all,sign}=parts(1,leg),[asked]=sign.filter(a=>bright(a.fill)>.7)
  assert(all.some(a=>bright(a.fill)>.7&&wide(a)>1.8*rx),'the whole shield lights up')
  assert(wide(asked)>1.05*wide(boot),wide(asked)+' against '+wide(boot))
  assert(Math.abs((asked.left+asked.right)/2-x)<.3*rx,'the boot is off to one side')
 }
})
test('the sign stays near the middle, clear of the glove he holds up on that side',()=>{
 for(const map of [trunk(1672),trainingMap(1672,0,{kind:'bag',time:0})])for(const leg of ['left','right']){
  const s=sketch();paintCall(s.p,map,{call:{id:1,age:300,left:.8,leg}},{calm:true})
  assert(Math.abs(s.left()+s.right())/2<30+Math.abs(map.centers().body.x));assert(s.left()<0&&s.right()>0)
 }
})
class Matrix{
 constructor(a=1,b=0,c=0,d=1,e=0,f=0){Object.assign(this,{a,b,c,d,e,f})}
 multiply(m){const {a,b,c,d,e,f}=this;return new Matrix(a*m.a+c*m.b,b*m.a+d*m.b,a*m.c+c*m.d,b*m.c+d*m.d,a*m.e+c*m.f+e,b*m.e+d*m.f+f)}
 inverse(){const {a,b,c,d,e,f}=this,n=a*d-b*c;return new Matrix(d/n,-b/n,-c/n,a/n,(c*f-d*e)/n,(b*e-a*f)/n)}
}
function ring(t){
 const paint={addColorStop(){}},ctx=canvas=>{
  let m=new Matrix();const kept=[],turn=n=>{m=m.multiply(n)}
  const o={canvas,save(){kept.push(m)},restore(){m=kept.pop()??m},translate(x,y){turn(new Matrix(1,0,0,1,x,y))},scale(x,y){turn(new Matrix(x,0,0,y))},rotate(q){const u=Math.cos(q),v=Math.sin(q);turn(new Matrix(u,v,-v,u))},transform(...n){turn(new Matrix(...n))},setTransform(...n){m=n.length>1?new Matrix(...n):n[0]??new Matrix()},getTransform:()=>m,measureText:()=>({width:10}),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})}
  return new Proxy(o,{get:(o,k)=>k in o?o[k]:k.startsWith?.('create')?()=>paint:()=>{},set:(o,k,v)=>{if(typeof v==='number')assert(Number.isFinite(v),k);o[k]=v;return true}})
 }
 const had=[globalThis.Path2D,globalThis.OffscreenCanvas]
 globalThis.Path2D=class{addPath(){}moveTo(){}lineTo(){}closePath(){}arc(){}ellipse(){}rect(){}quadraticCurveTo(){}bezierCurveTo(){}}
 globalThis.OffscreenCanvas=class{constructor(w,h){this.width=w;this.height=h}getContext(){return ctx(this)}}
 t.after(()=>{[globalThis.Path2D,globalThis.OffscreenCanvas]=had})
 return state=>{const canvas={clientWidth:1600,clientHeight:900,getContext(){return this.pen??=ctx(this)}};return paintRing(canvas,{t:5000,mode:'play',guard:[true,true],opponentGuard:[true,true],contacts:{},...state})}
}
test('driving him back is only drawn: where a punch lands is judged as if a fist had hit the same spot',t=>{
 const draw=ring(t),spots=map=>JSON.stringify(map.centers(),(k,v)=>typeof v==='number'?+v.toFixed(3):v)
 for(const hitLevel of ['touch','solid','huge'])for(const hit of [40,90,160,300,600]){
  const base={hit,hitZone:'body',hitHand:'left',hitPower:.8,hitLevel}
  const foot=draw({...base,hitLimb:'foot',kick:new LegMotion().view(kick('left',hit,{level:hitLevel}),hit)}),fist=draw({...base,hitLevel:'solid'})
  assert.equal(spots(foot),spots(fist),hitLevel+' '+hit)
 }
})
test('the shield is behind the mitts while it is worn and in front of them once it has dropped',()=>{
 const order=shield=>{
  const log=[],{p}=sketch(),rect=p.rect,start=p.start
  Object.assign(p,{c:{...p.c,translate(){},scale(){},rotate(){},stroke(){}},hatch(){},glow(){},grad:()=>'',start(...a){log.push(a);start(...a)},rect,shape(){}})
  const map=trainingMap(1672,0,{kind:'pair',time:4*5900,pattern:0,seq:0,shield})
  paintEquipment(p,map,{kick:{call:{id:1,age:300,left:.8,leg:'right'},hit:null,age:1e6}})
  const at=({x,y})=>log.findLastIndex(a=>a[0]===x&&Math.abs(a[1]-y)<.01)
  return [at(map.shield),Math.min(...map.gloves.map(at)),Math.max(...map.gloves.map(at)),map]
 }
 const [worn,first]=order(0),[down,,last,map]=order(1)
 assert(worn>=0&&worn<first);assert(down>last)
 assert(map.gloves.some(g=>g.y>550),'this is the drill with low pads')
})
