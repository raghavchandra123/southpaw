import test from 'node:test'
import assert from 'node:assert/strict'
import {Shots} from '../strikes.js'

// One right straight from the guard. The fist starts at 0 ms and the arm is straight at 130.
function body(t,start=0){
 const aspect=.5625,p=Array.from({length:33},()=>[.5,.3,0,.99]),put=(i,x,y,z)=>{p[i]=[x,y,z,.99]}
 const out=Math.max(0,Math.min(1,(t-start)/130,(start+360-t)/130))
 put(0,.5,.33,-.1);put(7,.535,.325,-.04);put(8,.465,.325,-.04)
 for(let i=0;i<2;i++){
  const k=i?-1:1,r=i?out:0
  put(11+i,.5+k*.075,.39,0);put(13+i,.5+k*.09,.47-.09*r,-.15-.12*r)
  put(15+i,.5+k*(.04-.03*r),.43-.13*r,-.17-.34*r)
  for(const n of [17,19,21])put(n+i,p[15+i][0]+k*.006,p[15+i][1]-.02,-.2-.34*r)
  put(23+i,.5+k*.05,.55,0)
 }
 return {t,aspect,p,world:p.map(([x,y,z])=>[(x-.5)*2,(y-.55)*2/aspect,z*2])}
}
const strike=hand=>({type:'strike',hand,style:'straight',confidence:.9})
// The first picture in which the fist is 40 ms on its way carries the signal, as the detector would.
function punch(rate,{wobble=0,phase=0,lose=false,without=null,skip=()=>false,stop=Infinity,again=null,first=40}={}){
 const shots=new Shots(),gap=1000/rate,out=[];let signal=null,since=0
 for(let j=-Math.ceil(700/gap);j*gap<500;j++){
  const t=j*gap+phase+wobble*(j&1?1:-1),f=body(t),events=[]
  if(signal===null&&t>=first){signal=t;events.push(strike('right'))}
  else if(again!==null&&signal!==null&&t-signal>=again){events.push(strike('right'));again=null}
  if(signal!==null&&t>signal)since++
  if(skip(since))continue
  if(lose&&signal!==null&&t>signal||since===without)f.p=null
  for(const e of shots.update(f,{events}).settled)out.push({...e,at:t,after:t-signal})
  if(since>=stop)return shots.flush('bell')
 }
 return out
}
test('at the rates used so far a punch is still judged on the very next picture',()=>{
 for(const rate of [20,24,30])for(const wobble of [0,2,4]){
  const [e]=punch(rate,{wobble});assert(e.after<1000/rate+2*wobble+1e-6,rate+' a second, '+e.after)
 }
})
test('at 60 pictures a second a punch is judged as late as at 24, not on the next picture',()=>{
 for(const wobble of [0,1,2])for(const phase of [0,5,11]){
  const [e]=punch(60,{wobble,phase});assert(e.after>=42&&e.after<=58,String(e.after))
 }
 const at=(rate,phase)=>punch(rate,{phase})[0].aim.y,mean=rate=>[0,.25,.5,.75].reduce((s,u)=>s+at(rate,u*1000/rate),0)/4
 assert(Math.abs(mean(60)-mean(24))<.1,mean(60)+' at 60, '+mean(24)+' at 24')
})
test('a new punch by the same hand, or a body out of the picture, is not waited for',()=>{
 const [first,second]=punch(60,{again:16})
 assert(first.after<17&&second.after>50)
 const [lost]=punch(60,{lose:true});assert(lost.after<17&&lost.measuredAt===lost.at-lost.after)
})
test('a punch whose last picture shows no body is scored on the best picture seen while it waited',()=>{
 const sure=punch(60)[0],first=punch(60,{lose:true})[0]
 for(const options of [{without:3},{skip:n=>n>2&&n<7}]){
  const [e]=punch(60,options),late=e.measuredAt-e.timing.triggerMs
  assert(late>30&&late<35,String(late));assert(e.sampleDelay>=late)
  assert(e.aim.y<first.aim.y-.1&&e.reach>first.reach,e.aim.y+' against '+first.aim.y)
  assert(Math.abs(e.aim.y-sure.aim.y)<Math.abs(first.aim.y-sure.aim.y)/2)
 }
})
test('a punch cut short by the bell counts as far as it was seen',()=>{
 const [e]=punch(60,{stop:2});assert.equal(e.earlyResolution,'bell');assert(e.sampleDelay>30&&e.measuredAt-e.timing.triggerMs>30)
})
test('an open punch can be read at every picture that shows it further out',()=>{
 const shots=new Shots(),read=[]
 let settled=null
 for(let j=-42;j<12;j++){
  const t=j*1000/60,events=j===3?[strike('right')]:[],[e]=shots.update(body(t),{events}).settled
  if(e)settled=e
  read.push(...shots.open(t))
  assert.deepEqual(shots.open(t-5),[])
 }
 assert.deepEqual(read.map(e=>Math.round(e.measuredAt)),[50,67,83])
 for(const [i,e] of read.entries()){
  assert.equal(e.hand,'right');assert.equal(e.type,'strike');assert.equal(e.timing.triggerMs,settled.timing.triggerMs)
  assert(!i||e.reach>read[i-1].reach)
  assert(Number.isFinite(e.drive.score))
 }
})
