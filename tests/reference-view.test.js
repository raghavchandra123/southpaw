import test from 'node:test'
import assert from 'node:assert/strict'
import {referenceView} from '../reference-view.js'
import {Hands} from '../tracking.js'
import {GloveTracker} from '../gloves.js?v=50'

const body=[[.5,.3,0,1],...Array.from({length:32},()=>[.5,.5,0,1])]
const place=(p,at)=>{for(const [i,x,y] of at)p[i]=[x,y,-.1,.99];return p}
const old=()=>place(structuredClone(body),[[11,.58,.4],[12,.42,.4],[13,.62,.52],[14,.38,.52],[15,.56,.36],[16,.44,.36],[23,.55,.65],[24,.45,.65],[25,.55,.82],[26,.45,.82]])
const near=(a,b)=>a.forEach((q,i)=>q.forEach((v,j)=>assert.ok(Math.abs(v-b[i][j])<1e-9,i+'/'+j)))

test('today’s picture passes through untouched, by identity',()=>{
 for(const f of [{p:old(),aspect:720/1280,zoom:1},{p:old(),aspect:.5625},{p:old(),aspect:.5625,zoom:null},{p:null,aspect:.5625,zoom:1},
  {p:old(),aspect:1280/720},{p:old(),aspect:480/853,zoom:1},{p:old(),aspect:4/3,source:'mac'}])assert.equal(referenceView(f),f)
})
test('a 4:3 or zoomed out picture becomes the old one again',()=>{
 for(const zoom of [1,.67]){
  const p=old(),k=.5625/.75*zoom
  const wide={t:5,aspect:.75,zoom,p:p.map(([x,y,z,v])=>[.5+(x-.5)*k,.5+(y-.5)*zoom,z*k,v])},raw=structuredClone(wide)
  const b=referenceView(wide)
  near(b.p,p);assert.equal(b.aspect,.5625);assert.equal(b.t,5)
  assert.deepEqual(wide,raw,'raw landmarks are kept')
 }
})
test('a phone on its side is matched to the old landscape picture',()=>{
 const p=old(),wide={aspect:4/3,zoom:1,p:p.map(([x,y,z,v])=>[x,.5+(y-.5)*.75,z,v])},b=referenceView(wide)
 near(b.p,p);assert.equal(b.aspect,16/9)
})
test('hands in the extra width still count as in view',()=>{
 const run=edges=>{
  const h=new Hands();let r
  for(let i=0;i<70;i++){
   const p=old(),t=i*40
   if(i>30)place(p,[[13,1.02,.42],[14,-.02,.42],[15,1.1,.4],[16,-.1,.4]])
   r=h.update({p,t,aspect:.5625,...(edges?{edges}:{})})
  }
  return r
 }
 assert.equal(run().framing,'Step back')
 assert.equal(run([-1/6,7/6,0,1]).framing,undefined)
})
test('a glove in the extra width is still drawn',()=>{
 const draw=edges=>{const g=new GloveTracker(),p=place(old(),[[13,1.0,.42],[15,1.1,.4]]);g.update({p,world:null,aspect:.5625,edges},10);return !!g.hands[0]}
 assert.equal(draw(),false);assert.equal(draw([-1/6,7/6,0,1]),true)
})
