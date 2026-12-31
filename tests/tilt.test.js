import test from 'node:test'
import assert from 'node:assert/strict'
import {Level,steepness} from '../level.js'
import {Shots} from '../strikes.js'
import {Uplink} from '../uplink.js'
import {PixelReceiver} from '../pixel-receiver.js'

const rad=d=>d*Math.PI/180,near=(a,b,e=.004)=>assert(Math.abs(a-b)<e,a+' is not '+b)
const lying=(degrees,noise=0)=>({x:noise,y:9.81*Math.cos(rad(degrees)),z:9.81*Math.sin(rad(degrees))+noise})
class Phone extends EventTarget{
 at=0
 hold(g,ms=1500){for(const end=this.at+ms;this.at<end;this.at+=16){
  const e=new Event('devicemotion');e.accelerationIncludingGravity=typeof g==='function'?g(this.at):g
  this.dispatchEvent(e)
 }}
}
function watch(front=true){
 const phone=new Phone(),sent=[],level=new Level({target:phone,front,now:()=>phone.at,onChange:v=>sent.push(v)})
 level.start()
 return {phone,sent,level}
}
test('a resting phone reports how far its camera looks up, once',()=>{
 const {phone,sent,level}=watch()
 assert.equal(level.tilt,null)
 phone.hold(lying(20),300);assert.equal(level.tilt,null)
 phone.hold(t=>lying(20,.04*Math.sin(t)),4000)
 near(level.tilt,rad(20));assert.equal(sent.length,1)
 const upright=watch();upright.phone.hold(lying(0));near(upright.level.tilt,0)
 const rear=watch(false);rear.phone.hold(lying(-20));near(rear.level.tilt,rad(20))
 const side=watch();side.phone.hold({x:9.81*Math.cos(rad(20)),y:0,z:9.81*Math.sin(rad(20))});near(side.level.tilt,rad(20))
})
test('a moved phone is measured again after it settles, and a carried phone is never trusted',()=>{
 const {phone,sent,level}=watch()
 phone.hold(lying(20))
 phone.hold(t=>lying(20+30*Math.sin(t/90)),1500)
 near(level.tilt,rad(20));assert.equal(sent.length,1)
 phone.hold(lying(31),2500)
 near(level.tilt,rad(31));assert.equal(sent.length,2)
 phone.hold({x:null,y:null,z:null},500);phone.hold({x:0,y:0,z:0},2000)
 near(level.tilt,rad(31))
 level.stop();phone.hold(lying(5),2500);assert.equal(sent.length,2)
})
test('steepness combines the phone tilt with where the shoulders sit in the picture',()=>{
 near(steepness(rad(20),.5,.5625),1.65*Math.sin(rad(20)))
 near(steepness(rad(20.3),.393,.5625),1.65*Math.sin(rad(20.3)+Math.atan(.107/.695)))
 assert(steepness(rad(20),.3,.5625)>steepness(rad(20),.6,.5625))
 assert.equal(steepness(rad(-40),.5,.5625),0);assert.equal(steepness(rad(70),.5,.5625),1)
})
function stance(t,{ears=.14,lean=0,tilt}={}){
 const k=.5625,p=Array.from({length:33},()=>[.5,.5,0,.95]),world=Array.from({length:33},()=>[0,0,0])
 const at=(i,x,y)=>{p[i]=[x,y,0,.95]}
 at(0,.5,.32);at(7,.53,.32-ears*.1);at(8,.47,.32-ears*.1);at(11,.6,.4);at(12,.4,.4);at(23,.57,.6);at(24,.43,.6)
 at(13,.63,.47);at(15,.56,.4);at(14,.37,.47);at(16,.44,.4)
 world[11]=[.18,-.5,lean];world[12]=[-.18,-.5,lean];world[23]=[.1,0,0];world[24]=[-.1,0,0]
 return {t,p,world,aspect:k,...(tilt===undefined?{}:{tilt})}
}
test('a measured tilt replaces the guess from the body and holds still',()=>{
 const told=new Shots(),guess=new Shots(),off=new Shots(),seen=[],guessed=[]
 for(let i=0;i<120;i++){
  const wobble={ears:i%40<20?-.2:.6,lean:i%50<25?.25:-.05}
  told.update(stance(i*33,{...wobble,tilt:rad(20)}),{events:[]});seen.push(told.pitch)
  guess.update(stance(i*33,wobble),{events:[]});guessed.push(guess.pitch)
  off.update(stance(i*33,{...wobble,tilt:null}),{events:[]});assert.equal(off.pitch,guess.pitch)
 }
 near(Math.min(...seen),steepness(rad(20),.4,.5625));near(Math.max(...seen),Math.min(...seen),1e-9)
 assert(Math.max(...guessed)-Math.min(...guessed)>.1)
})
class LinkPeer{
 constructor(args){Object.assign(this,args)}
 async offer(stream,info){this.call={id:'call'};this.send({type:'offer',id:'call',info});return true}
 async receive(m){if(this.role==='host'&&m.type==='offer')this.onTrack({kind:'video'},m.info);return true}
 close(){}
 async stats(){return {}}
}
class Worker{
 constructor(args){Object.assign(this,args)}
 async start(){}
 submit(image,meta){this.onResult({meta,ms:7,p:[[.1,.2,.3,1]],world:[]})}
 close(){}
}
class Cam{constructor(args){Object.assign(this,args)} start(){return this} close(){}}
test('the tilt travels with the stream, follows a moved phone and is empty when unknown',async()=>{
 for(const [first,live,want] of [[.35,undefined,.35],[null,.36,.36],[.35,.5,.5],[null,null,null],[9,undefined,null],['x',NaN,null]]){
  const frames=[],waits=[]
  let t=300
  const up=new Uplink({now:()=>t,Peer:LinkPeer,send:m=>waits.push(down.signal(m)),onLocal(){},onPreview(){}})
  const down=new PixelReceiver({now:()=>t,Relay:LinkPeer,Engine:Worker,Source:Cam,video:()=>({play:async()=>{},pause(){}}),offset:()=>0,onFrame:m=>frames.push(m),send:()=>true})
  try{
   up.start({},{streamId:1,lens:'user',rate:60,tilt:first});up.invite('mac');await Promise.all(waits)
   await up.report({fps:30,...(live===undefined?{}:{tilt:live})});await Promise.all(waits)
   down.run.src.onFrame({close(){}},{w:720,h:1280,callbackMs:290,captureMs:270,mediaMs:10,rtpTimestamp:900})
   assert.strictEqual(frames[0].tilt,want)
   if(Number.isFinite(live))assert.equal(up.info.tilt,live)
  }finally{up.close();down.close()}
 }
})
