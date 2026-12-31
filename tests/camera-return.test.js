import test from 'node:test'
import assert from 'node:assert/strict'
import {CameraReturn} from '../camera-return.js'

const settle=()=>new Promise(setImmediate)
// `answer(at)` is what opening the camera does at that moment: 'pictures', an
// error name, or 'silence' for a camera that never answers.
function setup(answer){
 let t=0,id=0,wake=null,change=null,there=true
 const due=new Map(),tries=[],late=[]
 const back=new CameraReturn({now:()=>t,set:(f,ms)=>{due.set(++id,{f,at:t+ms});return id},clear:x=>due.delete(x),
  listen:(f,g)=>{wake=f;change=g;return ()=>{wake=change=null}},there:async()=>there,
  open:answered=>new Promise((yes,no)=>{
   const at=t,said=answer(at)
   tries.push(at)
   if(said==='pictures')yes()
   else if(said==='waits'){answered();late.push(yes)}
   else if(said!=='silence')no(Object.assign(Error(said),{name:said}))
   else late.push(yes)
  })})
 return {back,tries,late,wake:()=>wake?.(),async change(is){there=is;change?.();await settle()},
  get listening(){return !!wake},get card(){return back.card},
  async pass(ms){for(const end=t+ms;t<end;){t+=50;for(const [k,d] of [...due])if(d.at<=t){due.delete(k);d.f()}await settle()}}}
}
const words=c=>[c.name,c.message]

test('nothing is said while the camera works',()=>{
 assert.equal(setup(()=>'pictures').card,null)
})
test('a camera that stopped is opened again at once, and the card stays until a pose is out',async()=>{
 const h=setup(()=>'pictures')
 h.back.lost();await h.pass(100)
 assert.deepEqual(h.tries,[0])
 assert.deepEqual(words(h.card),['Camera stopped','Restarting it…'])
 h.back.works()
 assert.equal(h.card,null);assert.equal(h.listening,false)
})
test('reports of the same silence do not start a second search',async()=>{
 const h=setup(()=>'silence')
 h.back.lost();h.back.lost();await h.pass(200);h.back.lost()
 assert.equal(h.tries.length,1)
})
test('a camera that answers after ten seconds is found by itself',async()=>{
 const h=setup(at=>at<10000?'NotReadableError':'pictures')
 h.back.lost();await h.pass(16000)
 assert.ok(h.tries.at(-1)>=10000&&h.tries.length<=6,h.tries.join())
 const gaps=h.tries.slice(1).map((t,i)=>t-h.tries[i])
 assert.ok(gaps.every((g,i)=>!i||g>gaps[i-1]),gaps.join())
 h.back.works();assert.equal(h.card,null)
})
test('a try that is never answered makes room for the next one',async()=>{
 const h=setup(()=>'silence')
 h.back.lost();await h.pass(12000)
 assert.ok(h.tries.length>=2,h.tries.join())
 assert.deepEqual(words(h.card),['Camera stopped','Check the camera'])
})
test('an answer that comes late still counts, and ends the search',async()=>{
 const h=setup(at=>at<1000?'silence':'NotReadableError')
 h.back.lost();await h.pass(10500)
 h.late[0]();await settle();const n=h.tries.length
 await h.pass(60000)
 assert.equal(h.tries.length,n);assert.ok(h.card)
 h.back.works();assert.equal(h.card,null)
})
test('after the last try the card says what to do, and doing it starts over',async()=>{
 let fixed=false
 const h=setup(()=>fixed?'pictures':'silence')
 h.back.lost();await h.pass(120000)
 const n=h.tries.length
 assert.ok(n>=4&&n<=7);await h.pass(60000);assert.equal(h.tries.length,n)
 assert.deepEqual(words(h.card),['Camera stopped','Check it, then click'])
 fixed=true;h.wake();await h.pass(100)
 assert.equal(h.tries.length,n+1)
 h.back.works();assert.equal(h.card,null)
})
test('a click while a try is under way does not start another',async()=>{
 const h=setup(()=>'silence')
 h.back.lost();await h.pass(500);h.wake();await h.pass(500)
 assert.equal(h.tries.length,1)
})
test('plugging the camera back in is noticed at once, not at the next try',async()=>{
 let plugged=false
 const h=setup(()=>plugged?'pictures':'NotFoundError')
 h.back.lost();await h.pass(8000)
 assert.deepEqual(words(h.card),['No camera found','Connect it again'])
 const n=h.tries.length
 await h.change(false);assert.equal(h.tries.length,n,'another device came or went')
 plugged=true;await h.change(true)
 assert.equal(h.tries.length,n+1);h.back.works();assert.equal(h.card,null)
})
test('a camera that is plugged in long after the last try is noticed too',async()=>{
 let plugged=false
 const h=setup(()=>plugged?'pictures':'OverconstrainedError')
 h.back.lost();await h.pass(120000);const n=h.tries.length
 assert.deepEqual(words(h.card),['Camera disconnected','Connect it again'])
 await h.pass(60000);assert.equal(h.tries.length,n)
 plugged=true;await h.change(true);assert.equal(h.tries.length,n+1)
})
test('a silent camera that is pulled out and plugged in again is tried at once, also after the last try',async()=>{
 let fixed=false
 const h=setup(()=>fixed?'pictures':'silence')
 h.back.lost();await h.pass(120000);const n=h.tries.length
 await h.change(false);assert.equal(h.tries.length,n)
 fixed=true;await h.change(true);assert.equal(h.tries.length,n+1)
 h.back.works();assert.equal(h.card,null)
})
test('a camera that is plugged in during the last try gets its tries again',async()=>{
 const h=setup(()=>'silence')
 h.back.lost();while(h.tries.length<6)await h.pass(50)
 await h.change(false);await h.change(true);assert.equal(h.tries.length,6)
 await h.pass(12000);assert.equal(h.tries.length,7);assert.equal(h.card.message,'Check the camera')
})
test('a device list that changes does not start a camera that is there and busy over and over',async()=>{
 const h=setup(()=>'NotReadableError')
 h.back.lost()
 for(let i=0;i<120;i++){await h.pass(500);await h.change(true)}
 assert.ok(h.tries.length<=6,h.tries.length+' tries');assert.deepEqual(words(h.card),['Camera busy','Close other apps, click'])
})
test('a camera that answered is given its own time for the first picture',async()=>{
 const h=setup(()=>'waits')
 h.back.lost();await h.pass(18000)
 assert.equal(h.tries.length,1);assert.deepEqual(words(h.card),['Camera stopped','Check the camera'])
 h.late[0]();await settle();h.back.works();assert.equal(h.card,null)
})
test('a key held down does not make it spin',async()=>{
 const h=setup(()=>'NotReadableError')
 h.back.lost()
 for(let i=0;i<100;i++){await h.pass(50);h.wake()}
 assert.ok(h.tries.length<=11,h.tries.length)
})
test('a blocked camera is not asked for again and again',async()=>{
 const h=setup(()=>'NotAllowedError')
 h.back.lost();await h.pass(60000)
 assert.equal(h.tries.length,1)
 assert.deepEqual(words(h.card),['Camera blocked','Allow it, then click'])
})
test('a camera that keeps dying soon after it came back runs out of tries',async()=>{
 const h=setup(()=>'pictures')
 for(let i=0;i<9;i++){h.back.lost();await h.pass(16000);h.back.works();await h.pass(1000)}
 h.back.lost();await h.pass(60000)
 assert.ok(h.tries.length<9,h.tries.join())
 assert.equal(h.card.message,'Check it, then click')
})
test('a camera that opens each time and never leads to a pose runs out of tries too',async()=>{
 const h=setup(()=>'pictures')
 for(let i=0;i<9;i++){h.back.lost();await h.pass(16000)}
 assert.ok(h.tries.length<9,h.tries.join())
 assert.equal(h.card.message,'Check it, then click')
})
test('leaving the round ends the search',async()=>{
 const h=setup(()=>'NotReadableError')
 h.back.lost();await h.pass(500);h.back.stop()
 const n=h.tries.length;await h.pass(60000)
 assert.equal(h.tries.length,n);assert.equal(h.card,null);assert.equal(h.listening,false)
})
test('no card has more than six words',async()=>{
 for(const said of ['silence','NotReadableError','NotFoundError','OverconstrainedError','NotAllowedError','AbortError','Odd'])for(const ms of [100,7000,120000]){
  const h=setup(()=>said);h.back.lost();await h.pass(ms)
  assert.ok(words(h.card).join(' ').split(/\s+/).length<=6,words(h.card).join(' / '))
 }
})
