// Exchange only via a URL fragment and a reply QR. Never put these short-lived
// ICE credentials in a query string, telemetry, persistent storage or logs.
const LABEL='southpaw', LIFETIME=300, MAX_CODE=880
const invalid='Invalid pairing code. Scan the Southpaw code again.'
const expired='Pairing expired. Generate a fresh code on the Mac.'
const lost='Link lost. Reconnect on the same Wi-Fi.'
const noRoute='No local WebRTC route. Check Wi-Fi and local network permissions, then retry.'
const seconds=()=>Math.floor(Date.now()/1000)
const number=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const str=(s,pattern)=>typeof s==='string'&&pattern.test(s)
const base64=s=>btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const encode=fields=>base64(JSON.stringify(fields))
const randomId=()=>base64(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
function check(ok,message=invalid){if(!ok)throw Error(message)}

// Exclude public addresses, default routes, loopback, arbitrary DNS names,
// server-reflexive/relay addresses, and inactive TCP port 9 candidates.
function localHost(host){
 if(typeof host!=='string'||host.length>70)return false
 if(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local\.?$/i.test(host))return true
 if(/^(?:f[cd][a-f0-9]{2}|fe[89ab][a-f0-9]):[0-9a-f:]{1,34}$/i.test(host)){
  try{new URL('http://['+host+']/');return true}catch{return false}
 }
 const parts=host.split('.')
 if(parts.length!==4||!parts.every(p=>/^(?:0|[1-9]\d{0,2})$/.test(p)&&+p<=255))return false
 const [a,b]=parts.map(Number)
 return a===10||a===172&&b>=16&&b<=31||a===192&&b===168||a===169&&b===254
}
function validRoute(r){
 return Array.isArray(r)&&r.length===3&&number(r[0],1,2147483647)&&localHost(r[1])&&number(r[2],1024,65535)
}
function routes(candidates){
 const found=new Map()
 for(const line of candidates){
  const m=/^(?:a=)?candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ host(?: |$)/i.exec(line)
  if(!m)continue
  const route=[+m[1],m[2],+m[3]], key=m[2]+' '+m[3]
  if(validRoute(route)&&(!found.has(key)||found.get(key)[0]<route[0]))found.set(key,route)
 }
 return [...found.values()].sort((a,b)=>b[0]-a[0]).slice(0,8)
}

// A small fixed schema keeps the QR readable without a compression library.
// Rebuild only a single data section. No arbitrary remote SDP is accepted.
function description(fields,type){
 check(Array.isArray(fields)&&fields.length===13)
 const [kind,id,issued,sid,version,mid,ufrag,pwd,hash,role,port,size,paths]=fields
 check(kind===(type==='offer'?'SO1':'SA1')&&str(id,/^[\w-]{22}$/)&&number(issued,1,1e11))
 check(issued<=seconds()+90&&issued+LIFETIME>seconds(),expired)
 check(str(sid,/^\d{1,20}$/)&&str(version,/^\d{1,20}$/)&&str(mid,/^[\w-]{1,24}$/))
 check(str(ufrag,/^[a-zA-Z0-9+/]{4,128}$/)&&str(pwd,/^[a-zA-Z0-9+/]{22,128}$/))
 check(str(hash,/^[a-f0-9]{64}$/i)&&(type==='offer'?role==='actpass':role==='active'||role==='passive'))
 check(number(port,1,65535)&&number(size,0,4294967295))
 check(Array.isArray(paths)&&paths.length>=1&&paths.length<=8&&paths.every(validRoute))
 const sdp=[
  'v=0',`o=- ${sid} ${version} IN IP4 0.0.0.0`,'s=-','t=0 0','a=group:BUNDLE '+mid,
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',
  'a=ice-ufrag:'+ufrag,'a=ice-pwd:'+pwd,'a=ice-options:trickle',
  'a=fingerprint:sha-256 '+hash.match(/../g).join(':'),'a=setup:'+role,'a=mid:'+mid,
  'a=sctp-port:'+port,'a=max-message-size:'+size,
  ...paths.map(([priority,host,p],i)=>`a=candidate:${i+1} 1 udp ${priority} ${host} ${p} typ host`),''
 ].join('\r\n')
 return {type,sdp}
}
function read(code,type){
 check(typeof code==='string'&&code.length<=MAX_CODE&&/^[\w-]+$/.test(code))
 let fields
 try{fields=JSON.parse(atob(code.replaceAll('-','+').replaceAll('_','/')))}catch{throw Error(invalid)}
 const remote=description(fields,type)
 check(encode(fields)===code)
 return {remote,id:fields[1],issued:fields[2],mid:fields[5]}
}
function pack(sdp,extra,offer){
 const lines=sdp.split(/\r?\n/), origin=lines.find(x=>x.startsWith('o='))?.split(' ')
 const attr=key=>lines.find(x=>x.startsWith('a='+key+':'))?.slice(key.length+3)
 const paths=routes([...lines,...extra])
 check(paths.length,noRoute)
 const fields=[offer?'SA1':'SO1',offer?.id??randomId(),offer?.issued??seconds(),
  origin?.[1],origin?.[2],attr('mid'),attr('ice-ufrag'),attr('ice-pwd'),
  attr('fingerprint')?.replace(/^sha-256 /i,'').replaceAll(':',''),attr('setup'),
  Number(attr('sctp-port')),Number(attr('max-message-size')??65536),paths]
 while(paths.length>1&&encode(fields).length>MAX_CODE)paths.pop()
 const code=encode(fields)
 const own=read(code,offer?'answer':'offer')
 return {code,...own}
}

// No trickled follow-up messages are available until the channel opens.
// Some engines report host candidates only through the event callback.
async function gather(pc,offer){
 const extra=[]
 let finish,timer
 const complete=new Promise(resolve=>{finish=resolve})
 pc.onicecandidate=({candidate})=>{
  if(!candidate)finish()
  else if(candidate.candidate)extra.push(candidate.candidate)
 }
 pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')finish()}
 try{
  await pc.setLocalDescription(await (offer?pc.createAnswer():pc.createOffer()))
  if(pc.iceGatheringState!=='complete'){
   timer=setTimeout(finish,4500)
   await complete
  }
  return pack(pc.localDescription.sdp,extra,offer)
 }finally{
  clearTimeout(timer)
  pc.onicecandidate=pc.onicegatheringstatechange=null
 }
}

async function link(offer,{onOpen,onClose}={}){
 check(typeof globalThis.RTCPeerConnection==='function','This browser does not support WebRTC.')
 const pc=new RTCPeerConnection({iceServers:[],bundlePolicy:'max-bundle'})
 let channel,opened=false,closed=false,published=false,used=false,deadline,grace
 function close(reason=''){
  if(closed)return
  closed=true
  clearTimeout(deadline);clearTimeout(grace)
  pc.onconnectionstatechange=pc.oniceconnectionstatechange=pc.ondatachannel=null
  try{channel?.close()}catch{}
  try{pc.close()}catch{}
  if(published)onClose?.(reason)
 }
 function watch(dc){
  if(closed||channel||dc.label!==LABEL){dc.close();return}
  channel=dc
  dc.binaryType='arraybuffer'
  function open(){
   if(closed||opened||dc.readyState!=='open')return
   opened=true
   clearTimeout(deadline)
   onOpen?.(dc)
  }
  dc.addEventListener('open',open)
  dc.addEventListener('error',()=>close(lost))
  dc.addEventListener('close',()=>close(lost))
  open() // Receivers can see an already open channel in the datachannel event.
 }
 pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{
  const states=[pc.connectionState,pc.iceConnectionState]
  if(states.includes('closed')||states.includes('failed'))return close(lost)
  if(states.includes('disconnected'))grace??=setTimeout(()=>close(lost),8000)
  else{clearTimeout(grace);grace=null}
 }
 let own
 try{
  if(offer){
   pc.ondatachannel=e=>watch(e.channel)
   await pc.setRemoteDescription(offer.remote)
  }else watch(pc.createDataChannel(LABEL,{ordered:true}))
  own=await gather(pc,offer)
  check(!closed,lost)
 }catch(error){
  close()
  if(error?.constructor===Error&&[invalid,expired,lost,noRoute].includes(error.message))throw error
  throw Error('Unable to create a local link. Check Wi-Fi and browser permissions.')
 }
 published=true
 deadline=setTimeout(()=>close(expired),(own.issued+LIFETIME-seconds())*1000)
 async function answer(reply){
  check(!closed&&!used,'This pairing code is no longer active.')
  const other=read(reply,'answer')
  check(other.id===own.id&&other.issued===own.issued&&other.mid===own.mid,
   'That reply belongs to another code. Scan the latest one.')
  // Reserve before yielding, so duplicate camera frames cannot race.
  used=true
  clearTimeout(deadline)
  deadline=setTimeout(()=>close('Could not connect. Check that both devices are on the same Wi-Fi.'),20000)
  try{await pc.setRemoteDescription(other.remote)}
  catch{close(lost);throw Error(lost)}
  check(!closed,lost)
  return true
 }
 return offer?{code:own.code,close}:{code:own.code,answer,close}
}

export async function offerLink(options){return link(null,options)}
export async function acceptLink(code,options){return link(read(code,'offer'),options)}
