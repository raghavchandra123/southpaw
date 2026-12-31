// A small public message server: MQTT 3.1.1 at QoS 0 over WebSocket, on this machine only.
// It keeps everything it was ever told, so a test can look for what should not be there.
import http from 'node:http'
import {createHash} from 'node:crypto'

const frame=(opcode,data)=>{
 const n=data.length
 const head=n<126?[128|opcode,n]:n<65536?[128|opcode,126,n>>8,n&255]:[128|opcode,127,0,0,0,0,n>>>24,n>>16&255,n>>8&255,n&255]
 return Buffer.concat([Buffer.from(head),data])
}
function frames(onData,onEnd){
 let held=Buffer.alloc(0)
 return chunk=>{
  held=Buffer.concat([held,chunk])
  for(;;){
   if(held.length<2)return
   let n=held[1]&127,at=2
   if(n===126){if(held.length<4)return;n=held.readUInt16BE(2);at=4}
   else if(n===127){if(held.length<10)return;n=Number(held.readBigUInt64BE(2));at=10}
   if(!(held[1]&128))throw Error('A browser always masks its frames')
   if(held.length<at+4+n)return
   const mask=held.subarray(at,at+4),data=Buffer.from(held.subarray(at+4,at+4+n))
   for(let i=0;i<n;i++)data[i]^=mask[i&3]
   const opcode=held[0]&15
   held=held.subarray(at+4+n)
   if(opcode===8)return onEnd()
   if(opcode<3)onData(data)
  }
 }
}
function packets(onPacket){
 let held=Buffer.alloc(0)
 return chunk=>{
  held=Buffer.concat([held,chunk])
  for(;;){
   let size=0,at=1,digit
   do{
    if(at>=held.length)return
    digit=held[at];size+=(digit&127)<<7*(at-1);at++
   }while(digit&128)
   if(held.length<at+size)return
   const head=held[0],body=held.subarray(at,at+size)
   held=held.subarray(at+size)
   onPacket(head,body)
  }
 }
}
const strings=(body,at,step=0)=>{
 const out=[]
 while(at<body.length){const n=body.readUInt16BE(at);out.push(body.toString('utf8',at+2,at+2+n));at+=2+n+step}
 return out
}
export const publication=(topic,bytes)=>{
 const name=Buffer.from(topic),body=Buffer.concat([Buffer.from([name.length>>8,name.length&255]),name,Buffer.from(bytes)]),size=[]
 let n=body.length
 do{size.push(n>127?n%128|128:n);n=Math.floor(n/128)}while(n)
 return Buffer.concat([Buffer.from([0x30,...size]),body])
}

export async function fakePost({delay=0}={}){
 const clients=new Set(),sockets=new Set(),joined=[],traffic=[],wire=[]
 let open=true,hold=delay
 const server=http.createServer((_,answer)=>answer.writeHead(404).end())
 server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>{})})
 server.on('upgrade',(request,s)=>{
  if(!open){s.destroy();return}
  const key=createHash('sha1').update(request.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+key+'\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n')
  const client={topics:new Set(),deaf:false,send(data){if(!s.destroyed)s.write(frame(2,data))},end(){s.destroy()}}
  const read=packets((head,body)=>{
   const kind=head>>4
   if(kind===1){
    if(body.toString('utf8',2,6)!=='MQTT'||body[6]!==4)throw Error('Not MQTT 3.1.1')
    client.id=strings(body,10)[0]
    if(!/^[0-9a-zA-Z]{1,23}$/.test(client.id))throw Error('Client id is not allowed: '+client.id)
    joined.push({id:client.id,headers:request.headers,at:Date.now()})
    clients.add(client)
    client.send(Buffer.from([0x20,2,0,0]))
   }else if(kind===8){
    const topics=strings(body,2,1)
    topics.forEach(t=>client.topics.add(t))
    client.send(Buffer.from([0x90,2+topics.length,body[0],body[1],...topics.map(()=>0)]))
   }else if(kind===12)client.send(Buffer.from([0xd0,0]))
   else if(kind===3){
    const n=body.readUInt16BE(0)
    pass(body.toString('utf8',2,2+n),Buffer.from(body.subarray(2+n)),client.id)
   }
  })
  const got=frames(data=>{wire.push(data);if(!client.deaf)read(data)},()=>s.destroy())
  s.on('data',chunk=>{try{got(chunk)}catch(e){client.problem=e;s.destroy()}})
  s.on('close',()=>clients.delete(client))
 })
 function pass(topic,bytes,from=null){
  traffic.push({topic,bytes,from,at:Date.now()})
  const deliver=()=>{for(const c of clients)if(c.topics.has(topic)&&!c.deaf)c.send(publication(topic,bytes))}
  if(hold)setTimeout(deliver,hold);else deliver()
 }
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 return {
  url:'ws://127.0.0.1:'+server.address().port+'/mqtt',clients,joined,traffic,wire,
  publish:(topic,bytes)=>pass(topic,Buffer.from(bytes)),
  down(){open=false;for(const s of sockets)s.destroy()},
  up(){open=true},
  freeze(on=true){for(const c of clients)c.deaf=on},
  slow(ms){hold=ms},
  async close(){this.down();await new Promise(done=>server.close(done))}
 }
}
