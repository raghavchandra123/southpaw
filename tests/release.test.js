import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateRawSync} from 'node:zlib'
import {Book} from '../career/book.js'
import {Director} from '../career/director.js'
import {fresh,purchase} from '../career/career.js'
import {progress} from '../career/honours.js'
import {levelOf,nights} from '../career/calendar.js'
import {drawOpponents,fighters} from '../fighters.js'
import {ruling,roundPoints,scored,showCard} from '../career/judging.js'
import {WorkoutRound,resultFor} from '../career/round.js'
import {HandChoice,cornerAdvice} from '../career/interval.js'
import {RoundTape,Replay,caption} from '../career/tape.js'
import {Score} from '../career/sound.js'
import {Crowd} from '../crowd.js'
import {clipPosition,describeShot} from '../review-round.js'
import {makeZip} from '../browser-archive.js'

test('story can load without microphone, permission or local network access',()=>{
 assert.equal(typeof Book,'function')
 assert.equal(typeof Director,'function')
})
test('adaptive level only moves between sessions after multiple contests, with fixed alternatives',()=>{
 const s=fresh(44)
 const result=(result,lane='pro')=>{
  s.history.push({result,level:levelOf(s),lane})
  s.episode++
 }
 assert.equal(levelOf(s),'amateur')
 result('win');result('win');result('win','camp')
 assert.equal(levelOf(s),'amateur')
 result('win')
 assert.equal(levelOf(s),'club')
 while(s.episode<18)result('win')
 assert.equal(levelOf(s),'club')
 result('win')
 assert.equal(levelOf(s),'pro')
 result('loss');result('loss')
 assert.equal(levelOf(s),'pro')
 result('loss')
 assert.equal(levelOf(s),'club')
 for(const level of ['amateur','club','pro']){
  s.difficulty=level
  assert.equal(levelOf(s),level)
 }
})
test('surprise me uses the entire roster and avoids boundary repeats',()=>{
 const all=Object.keys(fighters)
 for(const factor of [0,.5,.999999]){
  const draw=drawOpponents(()=>factor)
  let last
  for(let k=0;k<5;k++){
   const seen=new Set()
   for(let j=0;j<all.length;j++){
    const id=draw()
    assert.notEqual(id,last)
    assert(!seen.has(id)&&all.includes(id))
    seen.add(id);last=id
   }
  }
 }
})
test('skills earn one stamp per completed session and earned gloves are free to equip',()=>{
 const s=fresh(12)
 const good={thrown:14,clean:12,left:6,right:6,attacks:14,guarded:13,evades:4,counters:3,head:4,chest:4,body:4,combo:5}
 assert(!purchase(s,'switch'))
 for(let i=0;i<nights.length;i++){
  for(let r=0;r<nights[i].total;r++)s.reports.push({...good})
  assert.equal(progress(s).count.Accuracy,i)
  s.episode++
  const {count,gear,earned}=progress(s)
  assert(Object.values(count).every(v=>v===s.episode))
  assert(gear.every(g=>g.ready===(s.episode>=g.goal)))
  assert.deepEqual(earned.map(x=>x.id),gear.filter(g=>g.goal===s.episode).map(g=>g.id))
  for(const {id} of earned){
   s.locker.push(id)
   const before=s.cash
   assert(purchase(s,id))
   assert.equal(s.cash,before)
   assert.equal(s.kit,id)
  }
 }
})
test('round reports explain clean-shot minimum, knockdowns, tiebreak and hidden cards',()=>{
 const r={kind:'spar',focus:'open',minimum:4,won:false,clean:3,judgeYou:5,judgeThem:4,dropsFor:0,dropsAgainst:0}
 assert(scored(r)&&scored({kind:'fight'}))
 assert(!scored({...r,focus:'draw'}))
 assert.match(ruling(r),/3 of 4/)
 assert.deepEqual(roundPoints(r),[9,10])
 r.dropsAgainst=1
 assert.match(ruling(r),/Knockdowns/)
 assert.deepEqual(roundPoints(r),[8,10])
 r.dropsFor=1;r.judgeThem=5;r.clean=4
 assert.match(ruling(r),/tiebreak/)
 for(const count of ['show','hide']){
  const s={episode:39,round:7,flags:{count}}
  assert.equal(showCard(s),count==='show')
  s.round=12;assert(showCard(s))
 }
})
const high={guard:[true,true],lean:0,duck:false}
const make=(kind,focus,seed=86)=>new WorkoutRound({kind,focus,seconds:60,level:'amateur',rival:'rook',seed})
test('standing in guard never completes a defence drill, timed evasions do',()=>{
 for(const moving of [false,true]){
  const g=make('guard')
  let end
  while(!g.done){
   g.step(50,{...high,duck:moving&&g.phase==='windup'&&g.progress>.725},[])
   for(const e of g.drain())if(e.type==='end')end=e
  }
  const result=resultFor(g.summary(),g.time)
  assert.equal(result.won,moving)
  assert.equal(g.won,moving)
  assert.equal(end.won,moving)
  assert.equal(result.evades>=result.needMoves,moving)
 }
})
test('no judge marks leak into a drill, successful no-punch training gets relevant advice',()=>{
 const s=make('spar','draw')
 s.step(100,high,[{type:'strike',hand:'right',contact:{zone:'head'}}])
 assert.equal(s.drain().find(e=>e.type==='punch').decision.judged,undefined)
 assert.match(cornerAdvice({kind:'spar',focus:'draw',won:true,thrown:0}),/movement/)
})
test('repeated compact low-support strokes stop scoring, one isolated jab still counts',()=>{
 const s=make('fight')
 const strike=(i,opt={})=>{
  const e={type:'strike',hand:i%2?'left':'right',aim:{x:0,y:.1},contact:{zone:'head'},observations:2,visibility:.9,
   commitment:.48,excursion:.55,elbowTravel:.18,reach:.7,drive:{score:.2},...opt}
  s.step(430,high,[e])
  return s.drain().find(e=>e.type==='punch')
 }
 assert.equal(strike(0).weak,false)
 strike(1)
 const short=strike(2)
 assert(short.decision.weakReasons.includes('shortSeries'))
 assert.equal(short.decision.judged,0)
 assert.equal(short.damage,0)
 assert(!strike(3,{elbowTravel:.58,excursion:.87,commitment:.76}).decision.compact)
 assert(!strike(4,{observations:1}).decision.compact)
})
test('forehead wiping does not answer a question, a deliberate raised hand does',()=>{
 for(const x of [.5,.3]){
  const input=new HandChoice()
  const p=Array.from({length:17},()=>[.5,.25,0,1])
  p[11]=[.35,.4,0,1];p[12]=[.65,.4,0,1];p[16]=[.66,.6,0,1]
  const events=[]
  for(let t=0;t<1700;t+=35){
   p[15]=[x,t<320?.6:.12,0,1]
   const answer=input.update({p,aspect:1},t)
   if(answer!=null)events.push(answer)
  }
  assert.deepEqual(events,x===.5?[]:[0])
 }
})
test('shot review prefers capture time and skips unfinished parts of a recording',()=>{
 const p={number:1,hand:'left',zone:'head',at:2500,receiptMs:5900,contact:{sampleCaptureMs:2300}}
 const clips=[{bytes:8,startedMs:1000,stoppedMs:3000},{bytes:2,startedMs:2200},{bytes:11,startedMs:5000,stoppedMs:6000}]
 assert.deepEqual(clipPosition(p,clips),{index:0,time:1.3})
 assert.equal(clipPosition(p,[clips[1]]),null)
 assert.equal(describeShot({punch:p,hit:{guardBreak:true}}).status,'Guard break')
 const text=caption({...p,type:'punch',guardBreak:true,decision:{judged:1}},{estimatedOutMs:148})
 assert.match(text.headline,/Guard break/)
 assert.match(text.label,/150 ms/)
})
test('short highlights cannot overrun the break, duplicate a clip or cross a gap',()=>{
 const tape=new RoundTape()
 const sample=(at,type,kind)=>{
  tape.recents=Array.from({length:15},(_,i)=>({t:at-700+i*50}))
  tape.last=at;tape.record({type,kind,at},at)
  for(const c of tape.picks.values())if(c.at===at)c.frames.push({t:at+500})
 }
 sample(1000,'dodge','straight')
 sample(1230,'hurt','uppercut')
 tape.gap()
 sample(3700,'block','straight')
 const items=tape.finish([],'fight')
 assert.equal(items.length,2)
 assert.equal(tape.recents.length,0)
 assert.equal(tape.picks.size,0)
 const replay=new Replay({},()=>{})
 assert.equal(replay.start(items,800),false)
})
test('session archive contains original bytes, valid directory offsets, CRC and safe names',async()=>{
 const entry={blob:new Blob(['123456789']),name:'01-tracking.json',date:'2020-02-05',compress:true}
 const video={...entry,name:'01-clip.webm',compress:false}
 const zip=await makeZip([entry,video])
 const b=Buffer.from(await zip.arrayBuffer())
 assert.equal(zip.type,'application/zip')
 assert.equal(b.readUInt32LE(b.length-22),0x06054b50)
 assert.equal(b.readUInt16LE(b.length-12),2)
 let p=b.readUInt32LE(b.length-6)
 for(const file of [entry,video]){
  assert.equal(b.readUInt32LE(p),0x02014b50)
  const t=b.readUInt32LE(p+42)
  assert.equal(b.readUInt32LE(t),0x04034b50)
  assert.equal(b.readUInt32LE(t+14),0xcbf43926)
  const len=b.readUInt16LE(t+26)
  assert.equal(b.subarray(t+30,t+30+len).toString(),file.name)
  const data=b.subarray(t+30+len,t+30+len+b.readUInt32LE(t+18))
  assert.equal((b.readUInt16LE(t+8)===8?inflateRawSync(data):data).toString(),'123456789')
  p+=46+len
 }
 assert.equal(p,b.length-22)
 await assert.rejects(makeZip([{...entry,name:'../outside.json'}]),/Invalid entry/)
 await assert.rejects(makeZip([entry,entry]),/Invalid entry/)
 await assert.rejects(makeZip([entry],()=>{throw Error('Cancelled')}),/Cancelled/)
})
test('muted or stopped audio cannot start after a delayed decode',async t=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'document')
 const starts=[]
 const pending=[]
 const gain={cancelScheduledValues(){},setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}}
 const fx={mode:'fx',ctx:{currentTime:42,decodeAudioData:()=>({duration:60}),
  createBufferSource:()=>({connect(){},start(){starts.push(1)},stop(){}}),createGain:()=>({gain,connect(){}})}}
 t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>pending.push(()=>resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}))))
 Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false}})
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'document',saved);else delete globalThis.document})
 const music=new Score(fx,{get:(_,d)=>d,set(){}})
 const audience=new Crowd(fx)
 const a=music.set('lights'),b=audience.start('show')
 music.setMusic(0);audience.stop()
 for(const ready of pending)ready()
 await Promise.all([a,b])
 assert.equal(starts.length,0)
 music.setMusic(1)
 await audience.start('hall')
 assert.equal(starts.length,2)
 music.stop();audience.stop()
 fx.mode='mute'
 await music.set('lights');await audience.start('show')
 assert.equal(starts.length,2)
})
