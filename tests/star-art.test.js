import test from 'node:test'
import assert from 'node:assert/strict'
import {corners,surface} from '../star-shape.js'
import {paintStars,spot} from '../star-art.js'
import {glovePosition} from '../gloves.js'

test('light fills the star by area, so half a star looks half full',()=>{
 const area=pts=>Math.abs(pts.reduce((n,[x,y],i)=>{const [a,b]=pts[(i+1)%pts.length];return n+x*b-a*y},0))/2
 const below=level=>{
  const out=[]
  corners.forEach((p,i)=>{
   const q=corners[(i+1)%corners.length]
   if(p[1]>=level)out.push(p)
   if((p[1]>=level)!==(q[1]>=level)){const u=(level-p[1])/(q[1]-p[1]);out.push([p[0]+u*(q[0]-p[0]),level])}
  })
  return area(out)
 }
 for(const part of [.1,.25,.5,.75,.9])assert(Math.abs(below(surface(part))/area(corners)-part)<.012,String(part))
 let last=Infinity
 for(let i=0;i<=100;i++){const y=surface(i/100);assert(y<=last);last=y}
 assert.equal(surface(0),Math.max(...corners.map(p=>p[1])))
 assert.equal(surface(1),-1)
})
function pen(){
 const calls=[],paint={addColorStop(){}}
 return {calls,c:new Proxy({},{get:(o,k)=>k in o?o[k]:k.startsWith?.('create')?()=>paint:(...a)=>{
  for(const n of a)if(typeof n==='number')assert(Number.isFinite(n),k)
  calls.push([k,...a])
 },set:(o,k,v)=>{if(typeof v==='number')assert(Number.isFinite(v),k);o[k]=v;return true}})}
}
const view=(o={})=>({lit:2,white:0,fill:.4,line:.3,gold:false,dawn:0,dim:1,room:.4,since:[9000,8000],job:{done:false,part:.6,age:Infinity,high:true,low:false},...o})
test('every state of the lamp can be drawn, and the referee’s count hides it but keeps the light',()=>{
 globalThis.Path2D??=class{moveTo(){}lineTo(){}closePath(){}}
 const draw=(v,o)=>{const {c,calls}=pen();paintStars(c,1600,v,o);return calls.length}
 for(const calm of [false,true])for(const v of [view(),view({lit:0,since:[],line:null,job:null}),view({since:[9000,0]}),view({since:[9000,130]}),
  view({lit:5,white:2,gold:true,dawn:.5,line:null,since:[9,8,7,6,5,4,100].map(n=>n*1000)}),view({lit:5,white:5,fill:1,since:Array(10).fill(200)}),
  view({job:{done:true,part:1,age:100}})])assert(draw(v,{calm})>20)
 assert(draw(view(),{hide:true})<8)
})
test('the lamp hangs outside the reach of his own right glove, with all five stars on the screen',()=>{
 assert.deepEqual([spot(1600).x,spot(2000).x],[650,650])
 for(const w of [420,700,1000,1200,1440,1589,1590,1600]){
  const {x,R}=spot(w)
  assert(Math.abs(x)+134<=w/2,String(w))
  assert(x-R*1.06-34>=-w/2&&x+R+35<=w/2,String(w))
 }
 const reach=[.6,.9,1.2].map(x=>glovePosition({x,y:-.5,elbowX:.6,elbowY:.5,extension:.6},1,1600))
 for(const {x} of reach)assert(x+100<spot(1600).x)
})
test('a squarer screen has no room beyond his right glove, so the lamp hangs on the left',()=>{
 for(const w of [1200,1440,1500])assert(spot(w).x<0,String(w))
})
