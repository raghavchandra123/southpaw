// Rounds start on camera time, independently of decoding. Only the current
// track and one transition partner stay decoded. Keep each cue's playhead
// so a return to the corner doesn't restart the same piece every minute.
const voices=()=>{
 try{
  if(!globalThis.SpeechSynthesisUtterance)return []
  const all=globalThis.speechSynthesis.getVoices().filter(v=>v.localService===true&&/^en(?:[-_]|$)/i.test(v.lang))
  return [...all.filter(v=>/^en[-_]GB/i.test(v.lang)),...all.filter(v=>!/^en[-_]GB/i.test(v.lang))]
 }catch{return []}
}
export const voiceAvailable=()=>!!voices().length
export function selection(s,stage){
 const n=s.episode+1
 if(stage==='closing'||stage==='epilogue')return 'stairs'
 if(stage==='play'){
  if(n>=37||n===22||n===27||n===36)return 'lights'
  if(n<=4)return 'gym'
  return ['redline','gym','lights','redline','gym'][(s.episode*2+Math.floor(s.round/2))%5]
 }
 if(n===1&&s.round===0)return 'wraps'
 if(n>=23&&n<=27)return s.round%3?'docks':'stairs'
 if(n>=37||n===15||n===28||n===31)return s.round%3?'stairs':'wraps'
 if(n>=9&&n<=12||n>=18&&n<23)return s.round%3?'docks':'wraps'
 return ['wraps','stairs','wraps','gym'][(Math.floor(s.round/2)+s.episode)%4]
}

export class Score{
 constructor(fx,storage){
  this.fx=fx;this.storage=storage
  this.volume=Number(storage.get('score','1'))
  this.read=storage.get('read','no')==='yes'
  this.pending=null;this.epoch=0
  this.cue='';this.buffers=new Map();this.position=new Map()
 }
 async set(cue=''){
  if(this.cue===cue&&this.playing&&this.fx.mode!=='mute'){this.level();return}
  this.cue=cue
  const stamp=++this.epoch,c=this.fx.ctx
  this.fade()
  if(!c||this.fx.mode==='mute'||!this.volume||!cue||!c.decodeAudioData)return
  try{
   if(!this.buffers.has(cue)){
    const p=fetch(new URL('../score/'+cue+'.mp3',import.meta.url))
     .then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()})
     .then(bytes=>c.decodeAudioData(bytes))
    this.buffers.set(cue,p)
    while(this.buffers.size>2)this.buffers.delete(this.buffers.keys().next().value)
   }
   const data=await this.buffers.get(cue)
   if(stamp!==this.epoch||!this.volume||document.hidden||this.fx.mode==='mute')return
   const node=c.createBufferSource(),gain=c.createGain()
   node.buffer=data;node.loop=true
   node.connect(gain);gain.connect(c.destination)
   const offset=(this.position.get(cue)||0)%data.duration
   gain.gain.value=0
   node.start(0,offset)
   this.playing={node,gain,cue,start:c.currentTime-offset}
   this.level(.24)
  }catch{this.buffers.delete(cue)}
 }
 fade(){
  if(!this.playing)return
  const {gain,node,cue,start}=this.playing
  this.playing=null
  try{
   const t=this.fx.ctx.currentTime
   this.position.set(cue,t-start)
   gain.gain.cancelScheduledValues(t);gain.gain.setTargetAtTime(0,t,.095)
   node.onended=()=>{node.disconnect();gain.disconnect()}
   node.stop(t+.54)
  }catch{try{node.stop()}catch{}}
 }
 duck(on){
  if(!!this.ducked===on)return
  this.ducked=on
  this.level(on?.07:.55)
 }
 level(seconds=.045){
  const p=this.playing
  if(!p)return
  const g=this.volume===2?.61:this.volume===1?.29:0
  p.gain.gain.setTargetAtTime(this.fx.mode==='mute'?0:this.speaking?g*.32:this.ducked?g*.2:g,this.fx.ctx.currentTime,seconds)
 }
 say(line){
  this.silence()
  if(!this.read||this.fx.mode==='mute'||!line?.text)return
  const voice=voices()[0]
  if(!voice)return
  try{
   // Optional local screen reading of captions. Explicitly require an
   // on-device voice. Don't send dialogue or player data to a service.
   const u=new SpeechSynthesisUtterance(line.text)
   u.lang=voice.lang;u.voice=voice;u.rate=1.025;u.volume=.92
   u.onend=u.onerror=()=>{if(this.speaking===u){this.speaking=null;this.level()}}
   this.speaking=u;this.level()
   speechSynthesis.speak(u)
  }catch{this.speaking=null;this.level()}
 }
 silence(){
  if(!this.speaking)return
  this.speaking=null
  try{speechSynthesis.cancel()}catch{}
  this.level()
 }
 stop(){this.silence();this.set('')}
 setRead(value){
  this.read=value;this.storage.set('read',value?'yes':'no')
  if(!value)this.silence()
 }
 setMusic(v){
  this.volume=Number(v)
  this.storage.set('score',String(this.volume))
  if(!this.volume){this.epoch++;this.fade()}
  else if(this.cue)this.set(this.cue)
 }
}
