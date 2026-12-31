import test from 'node:test'
import assert from 'node:assert/strict'
import {packet,publishPacket,createReader,openPost,LARGEST} from '../post.js'
import {fakePost,publication} from './fake-post.js'

const join=(...parts)=>Uint8Array.from(parts.flatMap(p=>[...p]))
const until=async(check,ms=3000)=>{
 const end=Date.now()+ms
 while(!check()){if(Date.now()>end)throw Error('Timed out waiting for '+check);await new Promise(r=>setTimeout(r,5))}
}
const quick={ping:60,silent:200,connect:200,first:20,slowest:80,watch:20}
async function office(t,servers,options={}){
 const got=[],ups=[]
 const post=openPost({servers:servers.map(s=>s.url),topics:['one','two'],Socket:WebSocket,times:quick,
  onMessage:(topic,bytes)=>got.push([topic,Buffer.from(bytes).toString()]),onUp:()=>ups.push(post?.up),...options})
 t.after(()=>post.close())
 return {post,got,ups}
}
async function servers(t,n){
 const all=await Promise.all(Array.from({length:n},()=>fakePost()))
 t.after(()=>Promise.all(all.map(s=>s.close())))
 return all
}

test('packets survive being split and stuck together',()=>{
 const long=new Uint8Array(5000).map((_,i)=>i%251)
 const stream=join(publishPacket('a/b',Uint8Array.of(1,2,3)),publishPacket('a/c',long),packet(0xd0,[]))
 for(const size of [1,7,1000,stream.length]){
  const got=[],read=createReader((kind,body)=>got.push([kind,body]))
  for(let i=0;i<stream.length;i+=size)read(stream.slice(i,i+size))
  assert.deepEqual(got.map(g=>g[0]),[3,3,13])
  assert.deepEqual([...got[0][1].slice(5)],[1,2,3])
  assert.deepEqual([...got[1][1].slice(5)],[...long])
 }
 assert.deepEqual(Buffer.from(publishPacket('a/c',long)),publication('a/c',long))
})
test('a packet that is too large is thrown away without being kept, and the next one still arrives',()=>{
 const huge=publishPacket('x',new Uint8Array(LARGEST+1)),small=publishPacket('x',Uint8Array.of(7))
 for(const size of [1,900,huge.length+small.length]){
  const got=[],read=createReader((kind,body)=>got.push([...body.slice(3)])),stream=join(huge,small)
  for(let i=0;i<stream.length;i+=size)read(stream.slice(i,i+size))
  assert.deepEqual(got,[[7]])
 }
})
test('a length that never ends is refused',()=>{
 const read=createReader(()=>assert.fail('nothing was sent'))
 assert.throws(()=>read(Uint8Array.of(0x30,255,255,255,255,255,1)))
})
test('a message reaches the other side through every server, and one server is enough',async t=>{
 const three=await servers(t,3),a=await office(t,three),b=await office(t,three)
 await until(()=>a.post.up===3&&b.post.up===3)
 a.post.publish('one',Buffer.from('hello'))
 await until(()=>b.got.length===3)
 assert.deepEqual(b.got[0],['one','hello'])
 three[0].down();three[1].down()
 await until(()=>a.post.up===1&&b.post.up===1)
 b.got.length=0
 a.post.publish('two',Buffer.from('still here'))
 await until(()=>b.got.length)
 assert.deepEqual(b.got,[['two','still here']])
})
test('it comes back by itself after an outage, and after a server goes silent',async t=>{
 const [server]=await servers(t,1),a=await office(t,[server])
 await until(()=>a.post.up===1)
 server.down()
 await until(()=>a.post.up===0)
 await new Promise(r=>setTimeout(r,150))
 server.up()
 await until(()=>a.post.up===1)
 server.freeze()
 await until(()=>a.post.up===0)
 await until(()=>a.post.up===1)
})
test('after a sleep it asks for a new connection at once instead of waiting its turn',async t=>{
 const [server]=await servers(t,1),a=await office(t,[server],{times:{...quick,first:60000,slowest:60000}})
 await until(()=>a.post.up===1)
 server.down();await until(()=>a.post.up===0);server.up()
 a.post.wake()
 await until(()=>a.post.up===1)
})
test('closing it really closes it',async t=>{
 const [server]=await servers(t,1),a=await office(t,[server])
 await until(()=>server.clients.size===1)
 a.post.close()
 await until(()=>server.clients.size===0)
 await new Promise(r=>setTimeout(r,150))
 assert.equal(server.clients.size,0)
})
test('every connection introduces itself with a new random name',async t=>{
 const three=await servers(t,3)
 await office(t,three);await office(t,three)
 await until(()=>three.every(s=>s.clients.size===2))
 const names=three.flatMap(s=>s.joined.map(j=>j.id))
 assert.equal(new Set(names).size,6)
 for(const name of names)assert.match(name,/^[0-9a-f]{22}$/)
})
test('it can follow other addresses without signing in again, also after an outage',async t=>{
 const [server]=await servers(t,1),a=await office(t,[server])
 await until(()=>a.post.up===1)
 a.post.follow(['two','three'])
 await until(()=>[...server.clients][0].topics.has('three'))
 assert.equal(server.joined.length,1)
 server.publish('three',Buffer.from('new'))
 await until(()=>a.got.length===1)
 server.down();await until(()=>a.post.up===0);server.up();await until(()=>a.post.up===1)
 assert.deepEqual([...[...server.clients][0].topics],['two','three'])
})
test('a clock set back does not hide a server that went silent',async t=>{
 const [server]=await servers(t,1),a=await office(t,[server]),real=Date.now
 t.after(()=>{Date.now=real})
 await until(()=>a.post.up===1)
 Date.now=()=>real()-3600e3
 server.freeze()
 const end=performance.now()+2000
 while(a.post.up&&performance.now()<end)await new Promise(r=>setTimeout(r,5))
 assert.equal(a.post.up,0)
})
