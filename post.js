// Sealed notes between two devices that cannot find each other yet, carried by
// free public message servers (MQTT 3.1.1, nothing is ever stored on them).
export const LARGEST=8192
const usual={ping:10000,silent:16000,connect:8000,first:500,slowest:8000,watch:1000}
const text=new TextEncoder()
const field=value=>{const bytes=text.encode(value);return [bytes.length>>8,bytes.length&255,...bytes]}
const name=()=>[...crypto.getRandomValues(new Uint8Array(11))].map(b=>b.toString(16).padStart(2,'0')).join('')

export function packet(head,body){
 const size=[]
 let n=body.length
 do{
  const digit=n%128
  n=Math.floor(n/128)
  size.push(n?digit|128:digit)
 }while(n)
 const out=new Uint8Array(1+size.length+body.length)
 out[0]=head
 out.set(size,1)
 out.set(body,1+size.length)
 return out
}
export function publishPacket(topic,bytes){
 const head=field(topic),body=new Uint8Array(head.length+bytes.length)
 body.set(head)
 body.set(bytes,head.length)
 return packet(0x30,body)
}
// Anyone may write to a public server, so an oversized packet is dropped as it
// arrives and never collected.
export function createReader(onPacket){
 let held=new Uint8Array(0),skip=0
 return chunk=>{
  const dropped=Math.min(skip,chunk.length)
  skip-=dropped
  const joined=new Uint8Array(held.length+chunk.length-dropped)
  joined.set(held)
  joined.set(chunk.subarray(dropped),held.length)
  let at=0
  for(;;){
   let size=0,scale=1,i=at+1,whole=false
   while(i<joined.length){
    if(i>at+4)throw Error('Not a packet')
    const digit=joined[i++]
    size+=(digit&127)*scale
    scale*=128
    if(!(digit&128)){whole=true;break}
   }
   if(!whole)break
   if(size>LARGEST){
    const here=Math.min(size,joined.length-i)
    skip=size-here
    at=i+here
    continue
   }
   if(joined.length<i+size)break
   onPacket(joined[at]>>4,joined.slice(i,i+size))
   at=i+size
  }
  held=joined.slice(at)
 }
}

function openServer(url,{topics,onMessage,onUp,Socket,times}){
 let ws=null,up=false,heard=0,tries=0,retry,closed=false
 const quiet=()=>Math.abs(Date.now()-heard) // A clock can be set back.
 const listen=()=>ws.send(packet(0x82,[0,1,...topics.flatMap(topic=>[...field(topic),0])]))
 const setUp=value=>{if(up!==value){up=value;onUp(value)}}
 function drop(){
  if(ws){
   ws.onopen=ws.onmessage=ws.onclose=ws.onerror=null
   ws.close()
   ws=null
  }
  setUp(false)
  clearTimeout(retry)
  if(!closed)retry=setTimeout(open,Math.min(times.slowest,times.first*2**tries++)*(.7+Math.random()*.6))
 }
 function open(){
  clearTimeout(retry)
  heard=Date.now()
  ws=new Socket(url,'mqtt')
  ws.binaryType='arraybuffer'
  ws.onclose=ws.onerror=drop
  ws.onopen=()=>ws.send(packet(0x10,[...field('MQTT'),4,2,0,30,...field(name())]))
  const read=createReader((kind,body)=>{
   if(kind===2&&!body[1])listen()
   else if(kind===2)drop()
   else if(kind===9){tries=0;setUp(true)}
   else if(kind===3&&body.length>=2){
    const end=2+(body[0]<<8)+body[1]
    onMessage(new TextDecoder().decode(body.subarray(2,end)),body.slice(end))
   }
  })
  ws.onmessage=({data})=>{
   heard=Date.now()
   try{read(new Uint8Array(data))}catch{drop()}
  }
 }
 const write=bytes=>{if(up)ws.send(bytes)}
 const pinger=setInterval(()=>write(packet(0xc0,[])),times.ping)
 const watcher=setInterval(()=>{if(ws&&quiet()>(up?times.silent:times.connect))drop()},times.watch)
 open()
 return {
  get up(){return up},
  publish:(topic,bytes)=>write(publishPacket(topic,bytes)),
  follow(list){
   topics=list
   if(up)listen()
  },
  wake(){
   if(closed||ws&&quiet()<(up?times.ping/2:1500))return
   tries=0
   drop()
   open()
  },
  close(){
   closed=true
   clearInterval(pinger);clearInterval(watcher)
   drop()
  }
 }
}

export function openPost({servers,topics,onMessage,onUp=()=>{},Socket,times=usual}){
 const all=servers.map(url=>openServer(url,{topics,onMessage,onUp,Socket,times}))
 return {
  get up(){return all.filter(s=>s.up).length},
  publish(topic,bytes){for(const s of all)s.publish(topic,bytes)},
  follow(list){for(const s of all)s.follow(list)},
  wake(){for(const s of all)s.wake()},
  close(){for(const s of all)s.close()}
 }
}
