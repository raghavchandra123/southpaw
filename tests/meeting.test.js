import test from 'node:test'
import assert from 'node:assert/strict'
import {hostPhone} from '../pair-host.js'
import {joinMac} from '../pair-guest.js'
import {cleanSecret,newSecret,openRoom} from '../room.js'
import {openPost} from '../post.js'
import {fakePost} from './fake-post.js'
import {fakeNetwork} from './fake-network.js'

const pause=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(check,what='',ms=4000)=>{
 const end=Date.now()+ms
 while(!check()){if(Date.now()>end)throw Error('Timed out: '+(what||check));await pause(4)}
}
const post={ping:100,silent:300,connect:300,first:20,slowest:80,watch:20}
const quick={tick:20,knock:60,slow:60,others:150,fresh:60000,resend:30,healthy:120,beat:30,lost:160,proof:60,asleep:5000,offline:120,farewell:20,blocked:400,patience:80,hold:300,code:600000,post}
const store=value=>({value,load(){return structuredClone(this.value??null)},save(v){this.value=structuredClone(v)}})
async function world(t,{count=3}={}){
 const servers=await Promise.all(Array.from({length:count},()=>fakePost())),net=fakeNetwork(),live=new Set()
 const before=globalThis.RTCPeerConnection
 globalThis.RTCPeerConnection=net.Peer
 t.after(async()=>{for(const x of live)x.close();globalThis.RTCPeerConnection=before;await Promise.all(servers.map(s=>s.close()))})
 const base={servers:servers.map(s=>s.url),Socket:WebSocket,times:quick}
 function track(side,make){
  const me={side,states:[],heard:[],channel:null,opened:0,lost:0}
  me.it=make({...base,
   onState:s=>{me.state=s;me.states.push(s.phase);if(me.agree&&s.phase==='linked'&&s.fresh)me.it.confirm()},
   onChannel:c=>{
    me.channel=c
    if(!c){me.lost++;return}
    me.opened++
    c.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.type==='game')me.heard.push(m.n)})
   }})
  me.say=n=>me.channel.send(JSON.stringify({type:'game',n}))
  me.close=()=>{me.it.close();live.delete(me)}
  live.add(me)
  return me
 }
 return {servers,net,base,
  mac:(memory=store(),options={})=>Object.assign(track('mac',o=>hostPhone({...o,memory,...options})),{memory}),
  // Most tests are about a player who says yes to a new code straight away.
  phone:(memory=store(),{agree=true,...options}={})=>Object.assign(track('phone',o=>joinMac({...o,memory,...options})),{memory,agree})}
}
async function paired(t,options){
 const w=await world(t,options),mac=w.mac()
 await until(()=>mac.state?.phase==='code')
 const {code}=mac.state,phone=w.phone(store(),{code})
 await together(mac,phone)
 await until(()=>mac.memory.value.secret&&phone.memory.value[0].ok)
 return {...w,m:mac,p:phone,code}
}
async function together(mac,phone){
 await until(()=>mac.channel&&phone.channel,'both sides linked')
 const n=Math.random(),say=()=>{if(mac.channel&&phone.channel){mac.say(n);phone.say(-n)}}
 say()
 const again=setInterval(say,100)
 try{await until(()=>phone.heard.includes(n)&&mac.heard.includes(-n),'messages go both ways')}finally{clearInterval(again)}
}

test('one scan pairs them, and from then on they share a secret the code never showed',async t=>{
 const {m,p,net,code}=await paired(t)
 assert.equal(m.state.phase,'linked')
 assert.equal(p.state.phase,'linked')
 assert.equal(m.memory.value.secret,p.memory.value[0].secret)
 assert.equal(JSON.stringify([m.memory.value,p.memory.value]).includes(code),false,'the used code is forgotten')
 assert.ok(cleanSecret(m.memory.value.secret))
 for(const s of net.sent)assert.equal(s.includes(m.memory.value.secret),false)
})
test('the next visit needs no code, whichever page opens first',async t=>{
 const {mac,phone,m,p}=await paired(t)
 for(const order of ['mac','phone','mac','phone']){
  m.close();p.close()
  let a,b
  if(order==='mac'){a=mac(m.memory);await until(()=>a.state?.phase==='waiting');await pause(80);b=phone(p.memory)}
  else{b=phone(p.memory);await until(()=>b.state?.phase==='seeking');await pause(150);a=mac(m.memory)}
  await together(a,b)
  assert.equal(a.states.includes('code'),false)
  assert.equal(b.states.includes('scan'),false)
  a.close();b.close()
 }
})
test('a phone that knows nothing asks for a scan and never calls anybody',async t=>{
 const w=await world(t),phone=w.phone()
 await until(()=>phone.state?.phase==='scan')
 await pause(100)
 assert.equal(w.servers.reduce((n,s)=>n+s.joined.length,0),0)
})
test('a new code is only tried until the player says yes, and until then the same phone can come back',async t=>{
 const w=await world(t),m=w.mac()
 await until(()=>m.state?.phase==='code')
 const {code}=m.state,first=w.phone(store(),{code,agree:false})
 await together(m,first)
 await pause(150)
 assert.equal(first.state.fresh,true)
 assert.equal(first.state.known,false)
 assert.equal(m.memory.value.secret,undefined)
 first.close()
 await until(()=>m.state.phase==='code')
 assert.notEqual(m.state.code,code,'a code works for one phone, whether it stays or not')
 const again=w.phone(first.memory,{agree:false})
 await together(m,again)
 await pause(100)
 assert.equal(again.state.fresh,true)
 assert.equal(m.memory.value.secret,undefined)
 again.it.confirm()
 assert.equal(again.state.fresh,false,'at once, so that the tap can start the camera')
 await until(()=>m.memory.value.secret)
 assert.equal(m.memory.value.secret,again.memory.value[0].secret)
})
test('a link with a stranger\'s code never replaces the pairing, and says that it is another Mac',async t=>{
 const {m,p,mac,phone}=await paired(t),stranger=mac(),before=structuredClone(p.memory.value)
 await until(()=>stranger.state?.phase==='code')
 p.close()
 const lured=phone(p.memory,{code:stranger.state.code,agree:false})
 await until(()=>lured.channel)
 await pause(200)
 assert.equal(stranger.opened,1)
 assert.deepEqual([lured.state.fresh,lured.state.known],[true,true])
 assert.deepEqual(p.memory.value,before)
 lured.close()
 const next=phone(p.memory,{agree:false})
 await together(m,next)
 assert.equal(next.state.fresh,false)
 await pause(200)
 assert.equal(stranger.opened,1)
})
test('scanning the code of the same Mac again asks for nothing and changes nothing',async t=>{
 const {m,p,phone}=await paired(t),{secret}=m.memory.value,before=structuredClone(p.memory.value)
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 const again=phone(p.memory,{code:m.state.code,agree:false})
 await together(m,again)
 await until(()=>!again.state.fresh)
 await until(()=>!m.memory.value.next)
 assert.equal(m.memory.value.secret,secret)
 assert.deepEqual(again.memory.value,before)
 again.close()
 await together(m,phone(p.memory,{agree:false}))
})
test('somebody who tried the code first learns nothing about the pairing that follows',async t=>{
 const w=await world(t),m=w.mac(),said=[]
 await until(()=>m.state?.phase==='code')
 w.net.edit=data=>{if(data.includes('"keep"'))said.push(JSON.parse(data));return data}
 const {code}=m.state,visitor=w.phone(store(),{code,agree:false})
 await together(m,visitor)
 await until(()=>said.length)
 visitor.close()
 await until(()=>m.state.phase==='code')
 assert.notEqual(m.state.code,code,'the code he knows is spent')
 const second=m.state.code,p=w.phone(store(),{code:second})
 await together(m,p)
 await until(()=>m.memory.value.secret&&p.memory.value[0].ok)
 assert.equal(said.length,2)
 assert.notEqual(said[0].salt,said[1].salt,'every line gets its own')
 for(const seen of [code,second])
  assert.notEqual(await (await openRoom(seen,'phone')).next(said[0].salt),m.memory.value.secret)
 const back=w.phone(visitor.memory,{agree:false})
 await until(()=>back.state?.phase==='used')
 assert.equal(p.lost,0)
})
test('somebody who once tried the code cannot throw the phone out from afar',async t=>{
 const {m,p,phone,servers,net}=await paired(t),said=[]
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 net.edit=data=>{if(data.includes('"keep"'))said.push(JSON.parse(data));return data}
 const {code}=m.state,visitor=phone(store(),{code,agree:false})
 await together(m,visitor)
 await until(()=>said.length)
 const his=await openRoom(await (await openRoom(code,'phone')).next(said[0].salt),'phone')
 const shout=async()=>{for(const note of [{type:'x'},{type:'knock',id:newSecret(),at:Date.now()}])servers[0].publish(his.speak,await his.seal(note));await pause(150)}
 const {secret}=m.memory.value
 visitor.close()
 await until(()=>!m.channel)
 await shout()
 assert.equal(m.memory.value.secret,secret,'a note alone changes nothing')
 const back=phone(p.memory,{agree:false})
 await together(m,back)
 await shout()
 assert.equal(back.lost,0)
 back.close()
 await until(()=>!m.channel)
 const peers=net.peers.length
 await shout()
 assert.equal(net.peers.length,peers,'once the known phone has been back, that door is shut')
 assert.equal(m.memory.value.secret,secret)
})
test('a stranger who passes the notes on between his own code and the real Mac gets nothing out of it',async t=>{
 const {m,p,phone,mac,servers,base}=await paired(t),before=structuredClone(p.memory.value)
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 const trap=newSecret(),toPhone=await openRoom(trap,'mac'),toMac=await openRoom(m.state.code,'phone'),ids={}
 const between=openPost({servers:base.servers,Socket:WebSocket,times:quick.post,topics:[toPhone.listen,toMac.listen],onMessage:async(topic,bytes)=>{
  const note=await (topic===toPhone.listen?toPhone:toMac).open(bytes)
  if(note?.type==='knock'&&ids.knock!==note.id){ids.knock=note.id;between.publish(toMac.speak,await toMac.seal({type:'knock',id:newSecret(),at:Date.now()}))}
  if(note?.type==='answer')between.publish(toMac.speak,await toMac.seal(note))
  if(note?.type==='offer')between.publish(toPhone.speak,await toPhone.seal({...note,re:ids.knock}))
 }})
 t.after(()=>between.close())
 await until(()=>between.up===servers.length)
 const lured=phone(p.memory,{code:trap,agree:false})
 await together(m,lured)
 await until(()=>!lured.state.fresh)
 assert.deepEqual(p.memory.value,before,'the phone keeps the pairing it had')
 assert.equal(m.memory.value.secret,before[0].secret)
 lured.close();between.close()
 await together(m,phone(p.memory,{agree:false}))
})
test('somebody else who keeps knocking with the code cannot keep the known phone out',async t=>{
 const {m,p,phone,servers}=await paired(t)
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 for(const s of servers)s.slow(40)
 const room=await openRoom(m.state.code,'phone')
 let on=true
 const storm=(async()=>{while(on){servers[0].publish(room.speak,await room.seal({type:'knock',id:newSecret(),at:Date.now()}));await pause(8)}})()
 await pause(100)
 const back=phone(p.memory,{agree:false})
 try{await together(m,back)}finally{on=false;await storm}
 assert.equal(back.state.fresh,false)
})
test('only the known phone can say that it is the known one',async t=>{
 const {m,p,phone,net}=await paired(t),{secret}=m.memory.value
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 let was
 net.edit=data=>{if(data.includes('"keep"'))({was}=JSON.parse(data));return data}
 const visitor=phone(store(),{code:m.state.code,agree:false})
 await together(m,visitor)
 await until(()=>was)
 for(const word of [was,undefined,7,''])visitor.channel.send(JSON.stringify({type:'same',was:word}))
 await pause(100)
 assert.ok(m.memory.value.next,'he is still only half in')
 m.it.replace()
 await until(()=>visitor.state.phase==='used')
 assert.equal(m.memory.value.secret,secret)
})
test('a phone that is half in gives up its place when the known one is back',async t=>{
 const {m,p,phone}=await paired(t)
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 const shy=phone(store(),{code:m.state.code,agree:false})
 await together(m,shy)
 shy.close()
 const back=phone(p.memory,{agree:false})
 await together(m,back)
 await until(()=>!m.memory.value.next)
 const late=phone(shy.memory,{agree:false})
 await until(()=>late.state?.phase==='used')
 assert.equal(back.lost,0)
})
test('a Mac cannot pass for the paired one, not even with everything it once told somebody',async t=>{
 const {m,p,net,mac,phone}=await paired(t)
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 const {code}=m.state,said=[]
 net.edit=data=>{if(data.includes('"keep"'))said.push(data);return data}
 const thief=phone(store(),{code,agree:false})
 await together(m,thief)
 await until(()=>said.length)
 assert.ok(JSON.parse(said[0]).was)
 const {salt}=JSON.parse(said[0])
 thief.close();m.close()
 for(const word of [JSON.parse(said[0]).was,undefined,7,'']){
  net.edit=data=>data.includes('"keep"')?JSON.stringify({type:'keep',salt,was:word}):data
  const fake=mac(store({code,at:Date.now(),gone:[]}))
  await until(()=>fake.state?.phase==='code')
  const lured=phone(p.memory,{code,agree:false})
  await together(fake,lured)
  await pause(120)
  assert.equal(lured.state.fresh,true)
  const line=net.peers.find(p=>p.channel===fake.channel).print.replaceAll(':','')
  net.edit=data=>data
  fake.channel.send(JSON.stringify({type:'keep',salt,was:await (await openRoom(code,'mac')).vouch(line,'mac')}))
  await pause(120)
  assert.equal(lured.state.fresh,true,'its own code vouches for nothing')
  lured.close();fake.close()
 }
})
test('a code that nobody shows gives way to the good pairing',async t=>{
 const {m,p,phone}=await paired(t)
 p.close()
 const q=phone(p.memory,{code:newSecret(),agree:false})
 await together(m,q)
 assert.equal(q.state.fresh,false)
 assert.equal(q.memory.value.length,1)
})
test('a phone that knows two Macs finds whichever is open, and prefers the last one used',async t=>{
 const {m:home,p,mac,phone}=await paired(t),away=mac()
 await until(()=>away.state?.phase==='code')
 p.close()
 const both=phone(p.memory,{code:away.state.code})
 await together(away,both)
 await until(()=>both.memory.value.length===2&&both.memory.value[0].from)
 both.close()
 await until(()=>away.state.phase==='waiting')
 const again=phone(p.memory,{times:{...quick,others:800}})
 await together(away,again)
 assert.equal(home.channel,null)
 away.close()
 await together(home,again)
 again.close()
 const back=mac(away.memory)
 await until(()=>back.state?.phase==='waiting')
 const last=phone(p.memory,{times:{...quick,others:800}})
 await together(home,last)
 await pause(250)
 assert.equal(back.opened,0)
})
test('a Mac that turns the phone away does not cost it the other pairing',async t=>{
 const {m:home,p,mac,phone}=await paired(t),away=mac()
 await until(()=>away.state?.phase==='code')
 p.close()
 const both=phone(p.memory,{code:away.state.code})
 await together(away,both)
 await until(()=>both.memory.value.length===2&&both.memory.value[0].from)
 both.close()
 await until(()=>away.state.phase==='waiting')
 away.it.replace()
 await until(()=>away.state.phase==='code')
 const other=phone(store(),{code:away.state.code})
 await together(away,other)
 await until(()=>away.memory.value.secret)
 home.close()
 const late=phone(p.memory)
 await until(()=>late.state?.phase==='replaced')
 assert.equal(late.memory.value.length,1)
 await together(mac(home.memory),late)
})
test('while the Mac waits it offers a code after a moment, and any phone can use it',async t=>{
 const {m,p,phone}=await paired(t),old=structuredClone(p.memory.value)
 p.close()
 await until(()=>m.state.phase==='waiting')
 assert.equal(m.state.code,null,'a phone that is on its way needs no code')
 await until(()=>m.state.code)
 const other=phone(store(),{code:m.state.code})
 await together(m,other)
 const late=phone(store(old))
 await until(()=>late.state?.phase==='replaced')
 await together(m,other)
})
test('asking for a different phone keeps the old one until the new one is in',async t=>{
 const {m,p,phone}=await paired(t)
 m.it.replace()
 await until(()=>m.state.phase==='code'&&m.state.back)
 const {code}=m.state
 await together(m,p)
 assert.equal(p.lost,0)
 m.it.keep()
 await until(()=>m.state.phase==='linked')
 m.it.replace()
 await until(()=>m.state.phase==='code'&&m.state.code!==code)
 p.agree=false
 const shy=phone(store(),{code:m.state.code,agree:false})
 await together(m,shy)
 shy.close()
 await together(m,p)
 assert.equal(p.state.phase,'linked')
 m.it.replace()
 await until(()=>m.state.phase==='code')
 const next=phone(store(),{code:m.state.code})
 await together(m,next)
 await until(()=>p.state.phase==='replaced')
 assert.equal(next.lost,0)
})
test('turning away a phone that was only half in does not cost the known one its place',async t=>{
 const {m,p,phone}=await paired(t)
 p.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 const {code}=m.state,shy=phone(store(),{code,agree:false})
 await together(m,shy)
 m.it.replace()
 await until(()=>shy.state.phase==='used'&&m.state.phase==='code'&&m.state.code&&m.state.code!==code)
 const back=phone(p.memory,{agree:false})
 await together(m,back)
 m.it.keep()
 await until(()=>m.state.phase==='linked')
 assert.equal(back.state.phase,'linked')
})
test('every visit shows a new code, except right after a reload, and a phone that is half in has ten minutes',async t=>{
 const w=await world(t),real=Date.now,later=minutes=>{Date.now=()=>real()+minutes*60e3}
 t.after(()=>{Date.now=real})
 const shows=async memory=>{
  const m=w.mac(memory)
  await until(()=>m.state?.phase==='code')
  return m
 }
 const a=await shows(),{code}=a.state
 a.close()
 const b=await shows(a.memory)
 assert.equal(b.state.code,code)
 b.close()
 later(15)
 const c=await shows(a.memory),half=w.phone(store(),{code:c.state.code,agree:false})
 assert.notEqual(c.state.code,code)
 await together(c,half)
 await until(()=>half.memory.value[0].from)
 half.close();c.close()
 later(24)
 const soon=await shows(a.memory),again=w.phone(half.memory,{agree:false})
 await together(soon,again)
 again.close();soon.close()
 later(40)
 const d=await shows(a.memory),fresh=d.state.code
 assert.equal(d.memory.value.next,undefined)
 for(const old of [code,again.memory.value[0].secret]){
  const late=w.phone(store(),{code:old})
  await pause(150)
  assert.equal(late.opened,0,'an old photograph is worth nothing')
  late.close()
 }
 later(55)
 d.it.wake()
 await until(()=>d.state.code!==fresh,'a page left open shows a new one when somebody comes back to it')
})
test('a phone that is half in does not stay so, neither on a page left open nor after a new code',async t=>{
 const w=await world(t),brief=w.mac(store(),{times:{...quick,code:250}})
 await until(()=>brief.state?.phase==='code')
 const shy=w.phone(store(),{code:brief.state.code,agree:false})
 await until(()=>brief.memory.value.next)
 shy.close()
 await until(()=>!brief.memory.value.next)
 brief.close()
 const m=w.mac()
 await until(()=>m.state?.phase==='code')
 const other=w.phone(store(),{code:m.state.code,agree:false})
 await until(()=>m.memory.value.next)
 other.close()
 await until(()=>!m.channel)
 m.it.replace()
 assert.equal(m.memory.value.next,undefined)
 const late=w.phone(other.memory,{agree:false})
 await until(()=>late.state?.phase==='used')
})
test('a phone forgets a pairing that nobody said yes to',async t=>{
 const w=await world(t),pair={secret:newSecret(),from:'0'.repeat(32),at:Date.now()-11*60e3}
 const old=w.phone(store([pair]))
 await until(()=>old.state?.phase==='scan')
 const kept=w.phone(store([{...pair,ok:true}]))
 await until(()=>kept.state?.phase==='seeking')
})
test('a phone that is gone before it was given anything has not used up the code',async t=>{
 const w=await world(t),m=w.mac(),{subtle}=crypto,real=subtle.deriveBits
 t.after(()=>{delete subtle.deriveBits})
 subtle.deriveBits=async(...a)=>{
  if(String.fromCharCode(...a[0].info)==='next')await pause(80)
  return real.apply(subtle,a)
 }
 await until(()=>m.state?.phase==='code')
 const {code}=m.state,first=w.phone(store(),{code,agree:false})
 await until(()=>m.channel&&first.channel)
 first.close()
 await until(()=>!m.channel)
 await pause(200)
 delete subtle.deriveBits
 assert.equal(m.state.code,code)
 await together(m,w.phone(first.memory))
})
test('a used code lets nobody else in, and says so',async t=>{
 const w=await world(t),mac=w.mac()
 await until(()=>mac.state?.phase==='code')
 const {code}=mac.state,first=w.phone(store(),{code})
 await together(mac,first)
 await until(()=>mac.memory.value.secret)
 const late=w.phone(store(),{code})
 await until(()=>late.state?.phase==='used')
 assert.deepEqual(late.memory.value,[])
 assert.equal(late.opened,0)
 assert.equal(first.lost,0)
 await together(mac,first)
})
test('opening the same scanned link again keeps the pairing',async t=>{
 const w=await world(t),mac=w.mac()
 await until(()=>mac.state?.phase==='code')
 const {code}=mac.state,first=w.phone(store(),{code})
 await together(mac,first)
 await until(()=>first.memory.value[0].from)
 first.close()
 const again=w.phone(first.memory,{code})
 await together(mac,again)
 assert.equal(again.states.includes('used'),false)
})
test('a phone holding a good pairing survives scanning a code that was used by another phone',async t=>{
 const {m,p,phone,mac}=await paired(t),old=mac(store({code:'AAAAAAAAAAAAAAAAAAAAAA',at:Date.now(),gone:[]}))
 await until(()=>old.state?.phase==='code')
 const {code}=old.state
 await together(old,phone(store(),{code}))
 await until(()=>old.memory.value.secret)
 p.close()
 const again=phone(p.memory,{code})
 await together(m,again)
 assert.equal(again.memory.value.length,1)
})
test('a replaced phone is told as soon as the new one is in, and on its next visit',async t=>{
 const {m,p,phone}=await paired(t),remembered=structuredClone(p.memory.value)
 m.it.replace()
 await until(()=>m.state.phase==='code')
 const next=phone(store(),{code:m.state.code})
 await together(m,next)
 await until(()=>p.state.phase==='replaced')
 assert.equal(JSON.stringify(p.memory.value).includes(remembered[0].secret),false)
 const reloaded=phone(p.memory)
 await until(()=>reloaded.state?.phase==='replaced','it is still told after a reload')
 reloaded.close()
 const late=phone(store(remembered))
 await until(()=>late.state?.phase==='replaced')
 assert.equal(late.opened,0)
 assert.equal(next.lost,0)
 await pause(200)
 assert.equal(late.state.phase,'replaced')
})
test('a replaced phone is still told after many others have come and gone',async t=>{
 const {m,p,phone}=await paired(t),old=structuredClone(p.memory.value)
 p.close()
 for(let i=0;i<8;i++){
  await until(()=>!m.channel)
  m.it.replace()
  await until(()=>m.state.phase==='code'&&m.state.code)
  const next=phone(store(),{code:m.state.code}),{secret}=m.memory.value
  await together(m,next)
  await until(()=>m.memory.value.secret!==secret)
  next.close()
 }
 const late=phone(store(old))
 await until(()=>late.state?.phase==='replaced')
})
test('the secret of a replaced phone is really forgotten',async t=>{
 const {m,phone}=await paired(t),{secret}=m.memory.value
 m.it.replace()
 await until(()=>m.state.phase==='code')
 await together(m,phone(store(),{code:m.state.code}))
 await until(()=>m.memory.value.secret!==secret)
 assert.equal(JSON.stringify(m.memory.value).includes(secret),false)
})
test('it heals when either page is reloaded, with or without a goodbye',async t=>{
 const {m,p,mac,phone,net}=await paired(t)
 p.close()
 const second=phone(p.memory)
 await together(m,second)
 m.close()
 const other=mac(m.memory)
 await together(other,second)
 net.silent=true;second.close();net.silent=false
 const third=phone(p.memory)
 await together(other,third)
 net.silent=true;other.close();net.silent=false
 await together(mac(m.memory),third)
})
test('once connected the message servers do not matter',async t=>{
 const {m,p,servers}=await paired(t)
 for(const s of servers)s.down()
 await pause(500)
 await together(m,p)
 assert.deepEqual([m.lost,p.lost],[0,0])
 assert.deepEqual([m.state.phase,p.state.phase],['linked','linked'])
 for(const s of servers)s.up()
 await pause(200)
 assert.deepEqual([m.lost,p.lost],[0,0])
})
test('with the servers down it says so, and connects when one of them returns',async t=>{
 const {m,p,servers,mac,phone}=await paired(t)
 m.close();p.close()
 for(const s of servers)s.down()
 const a=mac(m.memory),b=phone(p.memory)
 await until(()=>a.state?.phase==='offline'&&b.state?.phase==='offline')
 servers[1].up()
 await together(a,b)
})
test('a dropped Wi-Fi is noticed by silence and mended when it is back',async t=>{
 const {m,p,net,servers}=await paired(t)
 net.silent=true
 for(const s of servers)s.down()
 await until(()=>m.lost===1&&p.lost===1)
 net.silent=false
 for(const s of servers)s.up()
 await together(m,p)
})
test('devices that cannot reach each other are asked about their Wi-Fi, and connect once they can',async t=>{
 const {m,p,net,mac,phone}=await paired(t)
 m.close();p.close()
 net.reach=false
 const slow=globalThis.setTimeout
 t.mock.method(globalThis,'setTimeout',(f,ms,...a)=>slow(f,ms>=8000?ms/100:ms,...a))
 const a=mac(m.memory),b=phone(p.memory)
 await until(()=>a.states.includes('blocked')&&b.states.includes('blocked'))
 net.reach=true
 await together(a,b)
})
test('a phone with a wrong clock still gets in',async t=>{
 const {m,p,phone}=await paired(t)
 p.close()
 await together(m,phone(p.memory,{clock:()=>Date.now()-7*3600e3}))
})
test('every note ever sent can be played back without any effect',async t=>{
 const {m,p,servers,mac,phone,net}=await paired(t)
 m.close();p.close()
 const a=mac(m.memory),b=phone(p.memory)
 await together(a,b)
 const recorded=servers.flatMap(s=>s.traffic.splice(0))
 assert.ok(recorded.length>5)
 b.close()
 await until(()=>a.state.phase==='waiting')
 const peers=net.peers.length
 for(let i=0;i<3;i++){for(const {topic,bytes} of recorded)servers[i].publish(topic,bytes);await pause(80)}
 assert.equal(net.peers.length,peers,'an old knock never opens a new line')
 assert.equal(a.opened,1)
 const c=phone(p.memory)
 await together(a,c)
 const count=net.peers.length
 for(const {topic,bytes} of recorded)servers[0].publish(topic,bytes)
 await pause(200)
 assert.equal(net.peers.length,count)
 assert.deepEqual([a.lost,c.lost],[1,0])
 a.close()
 const alone=net.peers.length
 for(const {topic,bytes} of recorded)servers[0].publish(topic,bytes)
 await pause(100)
 assert.equal(net.peers.length,alone,'an old offer is never answered')
})
test('old notes, reflected notes, noise and floods do not stop a real pairing',async t=>{
 const {m,p,servers,mac,phone}=await paired(t),topics=[...new Set(servers.flatMap(s=>s.traffic.map(x=>x.topic)))]
 m.close();p.close()
 const recorded=servers.flatMap(s=>s.traffic.slice())
 let on=true
 const storm=(async()=>{while(on){
  for(const topic of topics){
   servers[0].publish(topic,Buffer.from('garbage'))
   servers[1].publish(topic,Buffer.alloc(20000,7))
   for(const {bytes} of recorded.slice(-6))servers[2].publish(topic,bytes)
  }
  await pause(10)
 }})()
 const a=mac(m.memory),b=phone(p.memory)
 await together(a,b)
 await pause(300)
 assert.deepEqual([a.lost,b.lost],[0,0])
 on=false;await storm
})
test('the servers see nothing but random addresses and sealed bytes',async t=>{
 const {m,p,servers,mac,phone}=await paired(t),{secret}=m.memory.value
 m.close();p.close()
 const a=mac(m.memory),b=phone(p.memory)
 await together(a,b)
 a.it.replace()
 await until(()=>a.state.phase==='code')
 await together(a,phone(store(),{code:a.state.code}))
 await until(()=>b.state.phase==='replaced')
 for(const s of servers){
  const all=Buffer.concat(s.wire).toString('latin1')
  for(const word of ['outhpaw','plush','knock','offer','answer','here','gone','type','192.168','candidate','{"type"',secret,Buffer.from(secret,'base64url').toString('latin1')])
   assert.equal(all.includes(word),false,word)
  for(const {topic,bytes} of s.traffic){assert.match(topic,/^[0-9a-f]{32}$/);assert.equal(bytes.length,1024,'every note looks the same')}
 }
})
test('a browser that will not remember still plays today',async t=>{
 const w=await world(t),forgetful={load(){throw Error('blocked')},save(){throw Error('blocked')}},mac=w.mac(forgetful)
 await until(()=>mac.state?.phase==='code')
 const phone=w.phone(forgetful,{code:mac.state.code})
 await together(mac,phone)
})
test('damaged memory starts afresh instead of failing',async t=>{
 const w=await world(t)
 for(const junk of [7,'x',[],{secret:'short'},{code:'x',at:'y'},{secret:null,gone:'no'},{gone:[{listen:1}]},{next:7},{next:{secret:'x',at:1}}]){
  const mac=w.mac(store(junk)),phone=w.phone(store(junk))
  await until(()=>mac.state?.phase==='code'&&phone.state?.phase==='scan')
  mac.close();phone.close()
 }
})
test('a Mac page that was closed does nothing more',async t=>{
 const {m,p,servers}=await paired(t)
 m.close()
 await until(()=>p.state.phase==='seeking')
 await pause(200)
 assert.equal(m.opened,1)
 assert.equal(servers[0].clients.size,1)
})
test('a knock from an earlier visit is too old for a Mac page that has just been opened',async t=>{
 const {m,p,servers,mac,net}=await paired(t)
 m.close();p.close()
 for(const s of servers)s.traffic.length=0
 const slow={...quick,fresh:150},a=mac(m.memory,{times:slow}),room=await openRoom(m.memory.value.secret,'phone')
 await until(()=>a.state?.phase==='waiting')
 const old=await room.seal({type:'knock',id:newSecret(),at:Date.now()})
 a.close()
 await pause(250)
 const b=mac(m.memory,{times:slow})
 await until(()=>b.state?.phase==='waiting')
 const peers=net.peers.length
 servers[0].publish(room.speak,old)
 await pause(150)
 assert.equal(net.peers.length,peers)
 servers[0].publish(room.speak,await room.seal({type:'knock',id:newSecret(),at:Date.now()}))
 await until(()=>net.peers.length===peers+1,'a fresh one is answered')
})
test('an answer counts only for the offer it belongs to',async t=>{
 const {m,p,servers,mac,net}=await paired(t)
 m.close();p.close()
 const a=mac(m.memory),room=await openRoom(m.memory.value.secret,'phone')
 await until(()=>a.state?.phase==='waiting')
 const offers=[]
 const read=async()=>{
  for(const {topic,bytes} of servers[0].traffic.splice(0))if(topic===room.listen){
   const note=await room.open(bytes)
   if(note?.type==='offer')offers.push(note)
  }
 }
 const at=Date.now(),knock=newSecret()
 const end=Date.now()+4000
 while(!offers.length&&Date.now()<end){
  servers[0].publish(room.speak,await room.seal({type:'knock',id:knock,at}))
  await pause(20)
  await read()
 }
 assert.equal(offers[0].re,knock)
 const {acceptLink}=await import('../pair-link.js')
 const mine=await acceptLink(offers[0].link,{onOpen(){},onClose(){}})
 servers[0].publish(room.speak,await room.seal({type:'answer',re:newSecret(),link:mine.fields}))
 await pause(120)
 assert.equal(a.opened,0,'an answer to some other offer is ignored')
 servers[0].publish(room.speak,await room.seal({type:'answer',re:offers[0].id,link:mine.fields}))
 await until(()=>a.opened===1)
 mine.close()
})
test('a phone that was replaced can be used again after a scan',async t=>{
 const {m,p,phone}=await paired(t)
 m.it.replace()
 await until(()=>m.state.phase==='code')
 const next=phone(store(),{code:m.state.code})
 await together(m,next)
 await until(()=>p.state.phase==='replaced')
 p.close();next.close()
 await until(()=>m.state.phase==='waiting'&&m.state.code)
 const back=phone(p.memory,{code:m.state.code})
 await together(m,back)
 assert.equal(back.states.includes('replaced'),false)
 await until(()=>next.memory.value&&m.memory.value.secret===back.memory.value[0].secret)
})
test('if the last word of the first pairing is lost, the next visit still settles it',async t=>{
 const w=await world(t),m=w.mac()
 await until(()=>m.state?.phase==='code')
 w.net.lose=data=>data.includes('kept')
 const p=w.phone(store(),{code:m.state.code})
 await until(()=>p.memory.value?.[0]?.from)
 await pause(60)
 assert.equal(m.memory.value.secret,undefined,'the Mac cannot know yet')
 p.close()
 w.net.lose=()=>false
 await together(m,w.phone(p.memory,{agree:false}))
 await until(()=>m.memory.value.secret)
 assert.equal(m.memory.value.secret,p.memory.value[0].secret)
})
test('old greetings played over and over make the phone say no more than usual',async t=>{
 const {m,p,servers,mac,phone}=await paired(t)
 m.close();p.close()
 for(const s of servers)s.traffic.length=0
 const secret=m.memory.value.secret,[macRoom,phoneRoom]=[await openRoom(secret,'mac'),await openRoom(secret,'phone')]
 for(let i=0;i<2;i++){const a=mac(m.memory);await until(()=>a.state?.phase==='waiting');await pause(80);a.close()}
 const by=new Map()
 for(const {topic,bytes} of servers[0].traffic)if(topic===macRoom.speak){
  const note=await phoneRoom.open(bytes)
  if(note?.type==='here')by.set(note.host,bytes)
 }
 assert.equal(by.size,2)
 const old=[...by.values()],slow={...quick,knock:1500,slow:4000},c=phone(p.memory,{times:slow})
 await until(()=>c.state?.phase==='seeking')
 await pause(100)
 for(const s of servers)s.traffic.length=0
 for(let i=0;i<400;i++){servers[0].publish(macRoom.speak,old[i%2]);await pause(1)}
 await pause(50)
 for(const s of servers)assert.ok(s.traffic.filter(x=>x.topic===macRoom.listen).length<=8)
})
test('a clock that is corrected during play is not noticed by either side',async t=>{
 const {m,p}=await paired(t),real=Date.now
 t.after(()=>{Date.now=real})
 for(const jump of [180e3,-180e3,0]){
  Date.now=()=>real()+jump
  await pause(250)
  assert.deepEqual([m.lost,p.lost],[0,0],String(jump))
 }
 await together(m,p)
})
test('after a sleep in which the inner clock stood still a dead line is dropped quickly',async t=>{
 const {m,p,net,mac,phone}=await paired(t),wall=Date.now
 t.after(()=>{Date.now=wall})
 m.close();p.close()
 const slow={...quick,lost:60000,healthy:50000,proof:80,asleep:1000},a=mac(m.memory,{times:slow}),b=phone(p.memory)
 await together(a,b)
 net.silent=true;b.close();net.silent=false
 Date.now=()=>wall()+3600e3
 const c=phone(p.memory)
 await together(a,c)
 assert.equal(a.lost,1)
})
test('a phone woken from yesterday starts counting its search afresh',async t=>{
 const {m,p,phone}=await paired(t)
 m.close();p.close()
 const c=phone(p.memory)
 await until(()=>c.state?.phase==='seeking')
 await pause(200)
 const {since}=c.state
 c.it.wake()
 await until(()=>c.state.since>since+150)
 assert.ok(performance.now()-c.state.since<100)
})
