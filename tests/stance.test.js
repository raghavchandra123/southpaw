import test from 'node:test'
import assert from 'node:assert/strict'
import {Stance,stand} from '../stance.js'

import {Ready} from '../ready.js'
import {Hands} from '../current.js'

const down={wrists:[[.17,1.35],[-.17,1.35]],elbows:[[.2,.85],[-.2,.85]]}
const guard={wrists:[[.08,.25],[-.14,.22]],elbows:[[.3,.72],[-.32,.74]]}
const high={wrists:[[.5,-.75],[-.5,-.75]],elbows:[[.45,-.15],[-.45,-.15]]}
const chin={wrists:[[0,.3],[.06,.82]],elbows:[[.2,.72],[-.36,.75]]}
const crossed={wrists:[[-.12,.42],[.12,.44]],elbows:[[.25,.78],[-.25,.8]]}
const drinking={wrists:[[.26,.83],[-.32,-.08]],elbows:[[.4,1.12],[-.45,.4]]}
const crown={wrists:[[.12,-.12],[-.12,-.12]],elbows:[[.62,.02],[-.62,.02]]}
// Distances are in torso lengths from the nose, which sits .37 above the shoulders.
function body(arms=down,{x=.5,nose=.36,T=.135,half=.29,aspect=.5625,knees=.92,hips=.99,face=.99,wrist=.96}={}){
 const p=Array.from({length:33},()=>[x,nose,0,.99]),put=(i,dx,dy,c=.99)=>{p[i]=[x+dx*T/aspect,nose+dy*T,0,c]}
 p[0]=[x,nose,0,face]
 put(11,half,.37);put(12,-half,.37)
 put(23,half*.6,1.37,hips);put(24,-half*.6,1.37,hips)
 put(25,half*.6,1.37+knees);put(26,-half*.6,1.37+knees);put(27,half*.6,1.37+2*knees);put(28,-half*.6,1.37+2*knees)
 for(const i of [0,1]){put(13+i,...arms.elbows[i],wrist);put(15+i,...arms.wrists[i],wrist)}
 return {p,aspect,streamId:7}
}
function run(stance,frames,{from=0,step=42}={}){
 let t=from,at=null
 for(const [ms,make] of frames){
  const stop=t+ms,start=t
  for(;t<stop;t+=step)if(stance.update(make((t-start)/ms),t)&&at===null)at=t
 }
 return {at,t}
}

test('both fists up for about a second starts once, after the ring has filled',()=>{
 const s=new Stance(),seen=[]
 let t=0,started=[]
 for(;t<600;t+=42)assert.equal(s.update(body(),t),false)
 const raised=t
 for(;t<4000;t+=42){if(s.update(body(guard),t))started.push(t-raised);seen.push(s.progress)}
 assert.equal(started.length,1)
 assert(started[0]>=800&&started[0]<=1100,String(started))
 const filled=seen.slice(0,seen.indexOf(0,2))
 assert(filled.every((v,i)=>!i||v>=filled[i-1]))
})
test('fists already up when the first picture arrives count without lowering them',()=>{
 const {at}=run(new Stance(),[[1500,()=>body(guard)]])
 assert(at>=800&&at<=1100,String(at))
})
test('after leaving a round the hands have to come down before they can start another',()=>{
 const s=new Stance();s.lower()
 assert.equal(run(s,[[3000,()=>body(guard)]]).at,null)
 const {at}=run(s,[[400,()=>body()],[1500,()=>body(guard)]],{from:3000})
 assert(at>4100&&at<4600,String(at))
})
test('the learned gesture, both hands high and apart, starts as well',()=>{
 const {at}=run(new Stance(),[[500,()=>body()],[2000,()=>body(high)]])
 assert(at>1500&&at<2100,String(at))
})
test('everyday poses never start a round',()=>{
 for(const [name,make] of Object.entries({
  'hands down':()=>body(),
  'one hand at the chin, arm folded':()=>body(chin),
  'arms crossed over the chest':()=>body(crossed),
  'drinking':()=>body(drinking),
  'hands on the head':()=>body(crown),
  'one fist up':()=>body({wrists:[guard.wrists[0],down.wrists[1]],elbows:[guard.elbows[0],down.elbows[1]]}),
  'back turned at the desk':()=>body(guard,{half:-.29}),
  'side on, walking past':()=>body(guard,{half:.05}),
  'sitting and facing the camera':()=>body(guard,{knees:.2}),
  'behind a desk with the legs hidden':()=>body(guard,{hips:.2}),
  'leaning over the phone':()=>body(guard,{T:.62,nose:.2}),
  'head cut off':()=>body(guard,{nose:.01}),
  'half out of the picture':()=>body(guard,{x:.06}),
  'far away':()=>body(guard,{T:.05}),
  'unsure hands':()=>body(guard,{wrist:.2}),
  'nobody':()=>({p:null,aspect:.5625,streamId:7})
 }))assert.equal(run(new Stance(),[[500,()=>body()],[4000,make]]).at,null,name)
})
test('walking through the picture with raised hands waits until the player settles',()=>{
 const s=new Stance()
 assert.equal(run(s,[[1600,k=>body(guard,{x:.2+.6*k})]]).at,null)
 const {at}=run(s,[[1500,()=>body(guard,{x:.8})]],{from:1600})
 assert(at>=2350&&at<=2800,String(at))
})
test('a different body in the picture begins a new hold',()=>{
 const s=new Stance()
 run(s,[[700,()=>body(guard,{x:.3})]])
 const {at}=run(s,[[1500,()=>body(guard,{x:.7})]],{from:714})
 assert(at>=1500,String(at))
})
test('a brief tracking slip keeps the ring, a longer one empties it',()=>{
 const brief=run(new Stance(),[[500,()=>body(guard)],[120,()=>body(guard,{wrist:.1})],[1200,()=>body(guard)]])
 assert(brief.at>900&&brief.at<=1300,String(brief.at))
 const long=run(new Stance(),[[500,()=>body(guard)],[420,()=>body(guard,{wrist:.1})],[1500,()=>body(guard)]])
 assert(long.at>=1700,String(long.at))
})
test('a slow picture still starts, without crediting long silences',()=>{
 const two=run(new Stance(),[[4000,()=>body(guard)]],{step:450})
 assert.equal(two.at,1350)
 const slow=run(new Stance(),[[4000,()=>body(guard)]],{step:500})
 assert(slow.at>=1500&&slow.at<=2500,String(slow.at))
 assert.equal(run(new Stance(),[[9000,()=>body(guard)]],{step:1500}).at,null)
})
test('a new stream or a clock that steps back cannot complete an old hold',()=>{
 const s=new Stance()
 run(s,[[800,()=>body(guard)]])
 assert.equal(s.update({...body(guard),streamId:8},840),false)
 assert(s.progress<.1)
 run(s,[[800,()=>({...body(guard),streamId:8})]],{from:880})
 s.update({...body(guard),streamId:8},10)
 assert(s.progress<.1)
})
test('the player is told where to stand and which fist is up',()=>{
 assert.equal(stand(body()).place,'ready')
 assert.deepEqual(stand(body(guard)).up,[true,true])
 assert.deepEqual(stand(body(chin)).up,[true,false])
 assert.equal(stand(body(guard,{half:-.29})).place,'turned')
 assert.equal(stand(body(down,{T:.62,nose:.2})).place,'near')
 assert.equal(stand(body(down,{T:.05})).place,'far')
 assert.equal(stand(body(down,{x:.06})).place,'left')
 assert.equal(stand(body(down,{x:.95})).place,'right')
 assert.equal(stand({p:null,aspect:1}).place,'none')
})

function lobby(detector=new Hands()){
 const node={hidden:true,dataset:{},style:{setProperty(k,v){this[k]=v}}},page={dataset:{}}
 return {ready:new Ready({detector,node,page}),node,page,detector}
}
function watch(ready,ms,make,{from=0,open=true}={}){
 let t=from,at=null
 for(;t<from+ms;t+=40){const how=ready.watch({...make(),t},t,open);if(how&&at===null)at=t}
 return {at,t}
}
test('holding the guard in the lobby also calibrates the tracker for the round',()=>{
 const {ready,detector}=lobby()
 watch(ready,2000,()=>body(down,{half:-.29}))
 const {at}=watch(ready,1200,()=>body(guard),{from:2000})
 assert(at>=2900&&at<=3100,String(at))
 const pose=detector.update({...body(guard),t:at,at})
 assert.equal(pose.ready,true)
 assert(detector.base.arms[0].cheekY<.6)
})
test('nothing counts while a dialog, a save or a hidden tab blocks the lobby',()=>{
 const {ready}=lobby()
 assert.equal(watch(ready,3000,()=>body(guard),{open:false}).at,null)
 const {at}=watch(ready,1500,()=>body(guard),{from:3000})
 assert(at>=3900,String(at))
})
test('nothing is written to the page while a round is on',()=>{
 let writes=0
 const page={dataset:new Proxy({},{set(o,k,v){writes++;o[k]=v;return true}})}
 const ready=new Ready({detector:new Hands(),node:{hidden:false,dataset:{},style:{setProperty(){writes++}}},page})
 for(let t=0;t<900;t+=16)ready.draw(t,false)
 assert.equal(writes,1)
})
test('a player seen small by a wide lens is still close enough',()=>{
 assert.equal(stand(body(guard,{T:.065})).place,'ready')
 const {at}=run(new Stance(),[[1500,()=>body(guard,{T:.065})]])
 assert(at>=800&&at<=1100,String(at))
})
test('a click or key starts the hold again',()=>{
 const {ready}=lobby()
 watch(ready,800,()=>body(guard));ready.touch(800)
 const {at}=watch(ready,1500,()=>body(guard),{from:840})
 assert(at>=1800,String(at))
})
test('the figure shows where the player is, and takes over once they step back',()=>{
 const {ready,node,page}=lobby()
 ready.draw(0,false)
 assert.equal(node.hidden,true)
 watch(ready,200,()=>body(down,{half:-.29}));ready.draw(200,true)
 assert.equal(node.hidden,false);assert.equal(node.dataset.place,'turned');assert.equal(page.dataset.figure,'side')
 watch(ready,400,()=>body(chin),{from:240})
 ready.draw(640,true);ready.draw(2600,true)
 assert.equal(node.dataset.left,'true');assert.equal(node.dataset.right,'false')
 assert.equal(page.dataset.figure,'full')
 ready.pointer(2700);ready.draw(2701,true)
 assert.equal(page.dataset.figure,'side')
 watch(ready,600,()=>body(guard),{from:2720});ready.draw(3300,true)
 assert(node.style['--held']>.4&&node.style['--held']<.7)
 ready.draw(3400,false)
 assert.equal(node.hidden,true);assert.equal(page.dataset.figure,'off')
})
