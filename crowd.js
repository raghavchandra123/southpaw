// One original ringside recording. The first part is a quiet room,
// followed by separate surprise, applause and big finish takes.
const rooms={cellar:.51,hall:.65,show:.84,big:1}
export class Crowd{
 constructor(fx){
  this.fx=fx
  this.sound=null;this.decoding=null;this.live=new Set()
  this.size=0;this.last=-Infinity;this.epoch=0
 }
 async prepare(){
  const c=this.fx.ctx
  if(!c?.decodeAudioData||this.fx.mode==='mute')return
  if(!this.decoding){
   this.decoding=fetch(new URL('./score/stands.mp3',import.meta.url))
     .then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
     .then(b=>c.decodeAudioData(b))
     .then(data=>{this.sound=data})
     .catch(()=>{this.decoding=null})
  }
  await this.decoding
 }
 async start(place){
  this.stop()
  const stamp=this.epoch
  this.size=rooms[place]||0
  if(!this.size)return
  await this.prepare()
  if(stamp!==this.epoch||this.fx.mode==='mute'||!this.sound||globalThis.document?.hidden)return
  this.play(1.3+Math.random()*14,0,.94)
 }
 play(offset,duration,volume){
  const c=this.fx.ctx
  if(!this.size||!this.sound||!c||this.fx.mode==='mute'||globalThis.document?.hidden)return
  try{
   const source=c.createBufferSource(),level=c.createGain()
   const t=c.currentTime
   source.buffer=this.sound
   source.connect(level);level.connect(c.destination)
   const voice={source,level}
   this.live.add(voice)
   source.onended=()=>{source.disconnect();level.disconnect();this.live.delete(voice)}
   level.gain.setValueAtTime(0,t)
   level.gain.linearRampToValueAtTime(this.size*volume,t+(duration?.07:.75))
   if(duration){
    level.gain.setValueAtTime(this.size*volume,t+duration*.65)
    level.gain.linearRampToValueAtTime(0,t+duration)
    source.start(t,offset,duration)
   }else{
    source.loop=true;source.loopStart=1.32;source.loopEnd=18.25
    source.start(t,offset)
   }
  }catch{}
 }
 react(e,huge=false){
  if(!this.size||!this.sound)return
  const at=this.fx.ctx.currentTime
  if(e.type==='knockdown'){
   this.play(29.67,4.8,.50)
  }else if(at-this.last<7)return
  else if(e.type==='hit'&&!e.weak&&!e.braced&&(huge||e.guardBreak||e.counter&&e.damage>=1||e.combo>=4)){
   this.play(24.32,2.7,.48)
  }else if(e.type==='hurt'&&(e.kind==='hook'||e.kind==='uppercut'))this.play(19.19,2.25,.52)
  else return
  this.last=at
 }
 stop(finish=false){
  this.epoch++;this.last=-Infinity
  for(const {source,level} of this.live){
   try{
    const t=this.fx.ctx.currentTime
    level.gain.cancelScheduledValues(t)
    level.gain.setTargetAtTime(0,t,.04);source.stop(t+.26)
   }catch{}
  }
  this.live.clear()
  if(finish)this.play(29.67,4.64,.30)
  this.size=0
 }
}
