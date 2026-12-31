import assert from 'node:assert/strict'
import test from 'node:test'
import {Hands} from '../current.js'
import {Shots} from '../strikes.js'
import {GloveTracker} from '../gloves.js'
import {HandChoice} from '../career/interval.js'
import {sizeOf,least} from '../body-scale.js'

// Left and right straights in turn, on a phone-shaped picture. The torso turns with each shot.
function source(j,size=1){
 const aspect=.5625,p=Array.from({length:33},()=>[.5,.3,0,.99]),put=(i,x,y,z)=>{p[i]=[x,y,z,.99]}
 put(0,.5,.33,-.1);put(7,.535,.325,-.04);put(8,.465,.325,-.04)
 for(let i=0;i<2;i++){
  const k=i?-1:1,phase=(j+16*i)%32,r=Math.max(0,1-Math.abs(phase-17)/5),turn=Math.max(0,1-Math.abs((j%16)-9)/5)
  put(11+i,.5+k*(.075-.06*turn),.39,-.12*r)
  put(13+i,.5+k*.09,.47-.09*r,-.15-.12*r)
  put(15+i,.5+k*(.04-.03*r),.375-.07*r,-.17-.34*r)
  for(const n of [17,19,21])put(n+i,p[15+i][0]+k*.006,p[15+i][1]-.02,-.2-.34*r)
  put(23+i,.5+k*.05,.55,0);put(25+i,.5+k*.06,.69,0);put(27+i,.5+k*.07,.82,0)
 }
 const world=p.map(([x,y,z])=>[(x-.5)*2,(y-.55)*2/aspect,z*2])
 return {t:j*42,world,aspect,p:p.map(([x,y,z,v])=>[.5+(x-.5)*size,.6+(y-.6)*size,z*size,v])}
}
function replay(size){
 const hands=new Hands(),shots=new Shots(),out=[];let ready=0
 for(let j=0;j<420;j++){
  const f=source(j,size),pose=hands.update(f);if(pose.ready)ready++
  for(const e of shots.update(f,pose).settled)out.push(e)
 }
 return {out,ready}
}

test('body size is 1 at today\'s distance, falls in proportion further away and never reaches zero',()=>{
 const at=s=>sizeOf(source(0,s))
 for(const s of [1,.9,.75])assert.equal(at(s),1)
 for(const s of [.4,.3,.2])assert(Math.abs(at(s)/at(.4)-s/.4)<1e-9)
 assert(at(.6)<1&&at(.6)>at(.5)&&at(.01)>=.1)
 assert.equal(sizeOf({p:null}),1);assert.equal(sizeOf({p:[[.5,.5,0,1]],aspect:1}),1)
 assert.equal(least(.06,{}),.06);assert.equal(least(.06,{size:.5}),.03)
})

test('the same punches are read the same way however far back the player stands',()=>{
 const near=replay(1),strikes=near.out.filter(e=>e.type==='strike')
 assert(strikes.length>=18)
 for(const size of [.45,.35,.25,.18]){
  const far=replay(size)
  assert.equal(far.ready,near.ready,'ready at '+size)
  const brief=r=>r.out.map(e=>[e.type,e.hand,e.style,e.measuredAt,e.limit||null,!!e.timing?.turned,e.sampled])
  assert.deepEqual(brief(far),brief(near),'size '+size)
  far.out.forEach((e,i)=>{for(const k of ['x','y'])if(e.aim)assert(Math.abs(e.aim[k]-near.out[i].aim[k])<1e-6)})
 }
})

test('gloves and the raised-hand choice also work far back',()=>{
 for(const size of [1,.4,.25]){
  const g=new GloveTracker(),h=new HandChoice(),y=v=>.6+(v-.6)*size;let picked=null
  for(let j=0;j<70;j++){
   const f=source(0,size),at=1+j*42
   for(const [i,k] of [[0,-1],[1,1]]){
    const up=i===1&&j>=20
    for(const n of [15,17,19,21])f.p[n+i]=[.5+k*.09*size,y(up?.2:.52),0,.99]
    f.p[13+i]=[.5+k*.1*size,y(up?.33:.46),0,.99]
   }
   g.update(f,at)
   picked??=h.update({...f,streamId:1},at)
  }
  assert(g.read(1+69*42).every(Boolean),'gloves at '+size)
  assert.equal(picked,1,'hand at '+size+' '+h.note)
 }
})
test('somebody who fills a wide picture is not taken for a distant player',()=>{
 const body=(trunk,aspect)=>{const p=[];p[11]=p[12]=[.5,.3];p[23]=p[24]=[.5,.3+trunk*aspect];return {p,aspect}}
 const tall=9/16,wide=16/9
 assert.equal(sizeOf(body(.14,wide)),1)
 assert.equal(sizeOf(body(.18/wide,wide)),1)
 assert(sizeOf(body(.05,wide))<.5)
 // The same share of the shorter side means the same distance.
 for(const share of [.08,.12,.15,.3])assert(Math.abs(sizeOf(body(share,tall))-sizeOf(body(share/wide,wide)))<1e-9)
})
