import test from 'node:test'
import assert from 'node:assert/strict'
import {CornerAudio} from '../corner-audio.js'

function studio(t){
 const real=Math.random
 Math.random=()=>.5
 t.after(()=>{Math.random=real})
 const made=[]
 const param=()=>({value:0,seen:[],setValueAtTime(v){this.seen.push(v)},linearRampToValueAtTime(v,at){this.seen.push(v);this.up=at},exponentialRampToValueAtTime(v){this.seen.push(v)}})
 const node=kind=>{
  const n={kind,frequency:param(),gain:param(),Q:param(),pan:param(),next:[],connect(x){this.next.push(x);return x},start(at){this.at=at},stop(at){this.until=at}}
  made.push(n);return n
 }
 const audio=new CornerAudio()
 audio.mode='fx';audio.output=node('output')
 audio.ctx={state:'running',currentTime:0,createOscillator:()=>node('tone'),createBufferSource:()=>node('noise'),createGain:()=>node('gain'),createBiquadFilter:()=>node('filter'),createStereoPanner:()=>node('pan')}
 const hear=(...args)=>{
  made.length=0;audio.ctx.currentTime+=1
  audio.play(...args)
  const tones=made.filter(n=>n.kind==='tone'),gains=made.filter(n=>n.kind==='gain')
  return {n:made.length,tones,noises:made.filter(n=>n.kind==='noise'),low:Math.min(...tones.flatMap(o=>o.frequency.seen)),
   loud:gains.reduce((sum,g)=>sum+Math.max(0,...g.gain.seen),0),
   until:Math.max(...made.filter(n=>n.until).map(n=>n.until))-audio.ctx.currentTime}
 }
 return Object.assign(hear,{audio,made})
}
test('a touch, a solid hit and a huge one get louder and deeper',t=>{
 const hear=studio(t)
 const tap=hear('tap'),light=hear('hit',.4),solid=hear('hit',.7),huge=hear('huge')
 assert(tap.loud<.5*light.loud)
 assert(light.loud<solid.loud&&solid.loud<.8*huge.loud)
 assert(light.low>solid.low)
 assert(huge.low<=.65*solid.low,'huge bottoms out at '+huge.low+' Hz, solid at '+solid.low)
 assert(huge.until>solid.until*1.5)
})
test('a huge hit answers with a grunt from a person and a rattle from the bag',t=>{
 const hear=studio(t)
 const grunt=hear('grunt'),rattle=hear('rattle')
 assert(grunt.tones.some(o=>o.type==='sawtooth'))
 assert(grunt.low>60&&grunt.low<130)
 assert(rattle.tones.length>=4&&rattle.low>900)
})
test('a hit without a strength sounds as it always has',t=>{
 const hear=studio(t)
 assert.deepEqual(hear('hit').loud,hear('hit',1).loud)
})
test('a body lands on the canvas after it falls, the count is a soft low knock, and the gym answers',t=>{
 const hear=studio(t)
 const fall=hear('fall'),beat=hear('beat'),cheer=hear('cheer')
 assert(fall.low<50&&Math.min(...fall.tones.map(o=>o.at))>=1.25)
 assert(beat.loud<fall.loud&&beat.low<200)
 assert(cheer.until>1.2&&cheer.n>40)
 assert(cheer.loud<8)
})
test('a kick is deeper, longer and later than a fist, at each of the three levels',t=>{
 const hear=studio(t)
 for(const power of [.2,.5,.9]){
  const fist=hear('hit',power),foot=hear('kick',power)
  assert(foot.low<=.75*fist.low,'foot '+foot.low+' Hz, fist '+fist.low);assert(foot.until>=1.4*fist.until)
  assert(Math.min(...foot.tones.map(o=>o.at))-Math.min(...fist.tones.map(o=>o.at))>1.03,'the boot has to get there first')
  assert(Math.min(...foot.noises.map(o=>o.at))<Math.min(...foot.tones.map(o=>o.at))-.015,'slap, then thump: nothing else in the game sounds like that')
 }
 const light=hear('kick',.2),solid=hear('kick',.7),huge=hear('kickHuge')
 assert(light.loud<.8*solid.loud&&solid.loud<.8*huge.loud);assert(huge.low<solid.low&&huge.until>1.3*solid.until)
})
test('a kick that counters is told apart, a leg swings lower than an arm, and a call is two stamps',t=>{
 const hear=studio(t)
 assert(hear('kickCounter',.6).n>hear('kick',.6).n)
 assert(hear('kickSwing').until>hear('swing').until)
 const call=hear('kickCall'),starts=[...new Set(call.tones.map(o=>o.at))]
 assert.equal(starts.length,2);assert(starts[1]-starts[0]>.12&&starts[1]-starts[0]<.25);assert(call.low<90&&call.until<.5)
 assert(call.loud<hear('hit',.7).loud*1.5)
})
test('a thud can be booked ahead, is not repeated, and can be taken back',t=>{
 const {audio,made}=studio(t),starts=()=>made.filter(n=>n.at!==undefined).map(n=>n.at)
 audio.ctx.currentTime=5
 const booked=audio.play('hit',.7,.04)
 assert(Math.min(...starts())>=5.04&&Math.min(...starts())<5.05)
 made.length=0;audio.play('hit',.7,.05);assert.equal(made.length,0)
 const sources=audio.active.size;assert(sources>0)
 booked.stop();assert.equal(audio.active.size,0)
 audio.play('hit',.7);assert(Math.min(...starts())<5.01)
 audio.ctx.currentTime=5.02;made.length=0
 audio.play('hit',.7);assert.equal(made.length,0,'a repeat within 45 ms stays silent')
})
test('what a huge hit adds to a thud already heard has the depth but no second strike',t=>{
 const hear=studio(t),huge=hear('huge'),deep=hear('deep')
 assert(deep.low<=huge.low)
 assert(deep.until>.4)
 for(const g of hear.made.filter(n=>n.kind==='gain'))assert(g.gain.up-hear.audio.ctx.currentTime>=.03)
 assert(deep.tones.every(o=>Math.max(...o.frequency.seen)<160))
 assert(!hear.made.some(n=>n.kind==='noise'),'a breath of noise after the thud is heard as a second one')
})
test('the speaker delay is what the browser reports',()=>{
 const audio=new CornerAudio()
 assert.deepEqual(audio.latency,{baseLatency:null,outputLatency:null});assert.equal(audio.delay,0)
 audio.ctx={baseLatency:.005,outputLatency:.0312}
 assert.deepEqual(audio.latency,{baseLatency:.005,outputLatency:.0312})
 assert(Math.abs(audio.delay-36.2)<1e-9)
})
