import assert from 'node:assert/strict'
import test from 'node:test'
import {Hands} from '../current.js'
import {infill} from '../infill.js'

const period=1800,smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
function frame(t){
 const p=Array.from({length:33},()=>[.5,.5,0,.99])
 p[0]=[.5,.22,-.1,.99];p[7]=[.55,.22,-.04,.99];p[8]=[.45,.22,-.04,.99]
 for(const i of [0,1]){
  const k=i?-1:1,phase=(t+(i?period/2:0))%period-900
  const r=smooth((phase+170)/170)*(1-smooth((phase-30)/190))
  p[11+i]=[.5+k*.12,.37,-.12*r,.99]
  p[13+i]=[.5+k*.13,.55-.23*r,-.15-.12*r,.99]
  p[15+i]=[.5+k*(.065+.16*r),.29-.09*r,-.17-.34*r,.99]
  for(const n of [17,19,21])p[n+i]=[p[15+i][0]+k*.01,p[15+i][1]-.04,-.2-.34*r,.99]
  p[23+i]=[.5+k*.09,.74,0,.99];p[25+i]=[.5+k*.11,.96,0,.99]
 }
 return {t,p,world:p.map(([x,y,z])=>[x-.5,y-.74,z]),aspect:1}
}
function strikes(times){
 const hands=new Hands(),found=[]
 for(const t of times)for(const e of hands.update(frame(t)).events)if(e.type==='strike')found.push({hand:e.hand,t})
 return found
}
const steady=Array.from({length:500},(_,i)=>i*45)
const peaks=(from,to)=>Array.from({length:40},(_,i)=>({hand:i%2?'left':'right',t:i*period/2})).filter(p=>p.t>from&&p.t<to)
const found=(events,peak)=>events.filter(e=>e.hand===peak.hand&&Math.abs(e.t-peak.t)<330)

test('a punch thrown while camera frames are missing still counts once for the right hand',()=>{
 const wanted=peaks(4000,20000)
 for(const hole of [170,210,250]){
  const lossy=steady.filter(t=>!wanted.some(p=>t>p.t-hole-15&&t<p.t-15)),events=strikes(lossy)
  const hits=wanted.filter(p=>found(events,p).length===1)
  assert(hits.length>=wanted.length-1,`${hits.length}/${wanted.length} with a ${hole} ms hole`)
  assert.equal(events.filter(e=>e.t>4000&&e.t<20000&&!wanted.some(p=>p.hand===e.hand&&Math.abs(e.t-p.t)<330)).length,0)
 }
})

test('only a real hole between two complete pictures is filled',()=>{
 const a=frame(1000),at=t=>frame(1000+t)
 assert.deepEqual([44,67,100,426,900,-50].map(t=>infill(a,at(t)).length),[0,0,0,0,0,0])
 const drawn=infill(a,at(250))
 assert(drawn.length>=4&&drawn.every((f,i)=>f.t>(drawn[i-1]?.t??1000)&&f.t<1250))
 assert(drawn.every(f=>[...f.p,...f.world].flat().every(Number.isFinite)))
 assert.deepEqual(infill(null,at(250)),[])
 assert.deepEqual(infill({...a,world:null},at(250)),[])
 assert.deepEqual(infill(a,{...at(250),p:null}),[])
})
class Scripted extends Hands{
 constructor(high){super();this.high=high}
 classify(f,x){
  const r=super.classify(f,x)
  r.arms?.forEach((a,i)=>Object.assign(a,i===0&&this.high.some(([from,to])=>f.t>=from&&f.t<=to)?{q:.9,speed:9}:{q:.05}))
  return r
 }
 around(hole){
  const found=[]
  for(let t=0;t<6000;t+=t===4005?hole:45)for(const e of this.update(frame(t)).events)if(e.type==='strike'&&t>3900&&t<4700)found.push([e.hand,t])
  return found
 }
}
test('a punch credited on the last picture before a hole is not credited again after it',()=>{
 for(const hole of [240,280,320,360,400])
  assert.deepEqual(new Scripted([[4000,4005+hole+60]]).around(hole),[['left',4005]],`${hole} ms hole`)
})
