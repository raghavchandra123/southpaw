// The direct line between the phone and the Mac. Only the details checked here
// are ever passed on: one data section, and addresses on the local network.
const LABEL='southpaw', UNANSWERED=12000, UNREACHED=8000, GAP=6000
const number=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const str=(s,pattern)=>typeof s==='string'&&pattern.test(s)
function check(ok,message='Invalid link details'){if(!ok)throw Error(message)}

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
// The video line trades its own details over this one. Whatever is not on the
// local network is taken out before the browser sees it.
export function keepNear(rtc){
 const near=line=>!/[\r\n]/.test(line)&&routes([String(line)]).length>0
 if(rtc?.type==='ice')return near(rtc.candidate?.candidate)?rtc:null
 if(typeof rtc?.description?.sdp!=='string')return rtc
 const sdp=rtc.description.sdp.split(/(?<=\n)/).filter(line=>!/candidate:/i.test(line)||near(line.trim())).join('')
 return {...rtc,description:{...rtc.description,sdp}}
}

// Rebuild only a single data section. No arbitrary remote SDP is accepted.
function description(fields,type){
 check(Array.isArray(fields)&&fields.length===11&&fields[0]===type)
 const [,sid,version,mid,ufrag,pwd,hash,role,port,size,paths]=fields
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
function pack(sdp,extra,type){
 const lines=sdp.split(/\r?\n/), origin=lines.find(x=>x.startsWith('o='))?.split(' ')
 const attr=key=>lines.find(x=>x.startsWith('a='+key+':'))?.slice(key.length+3)
 const fields=[type,origin?.[1],origin?.[2],attr('mid'),attr('ice-ufrag'),attr('ice-pwd'),
  attr('fingerprint')?.replace(/^sha-256 /i,'').replaceAll(':',''),attr('setup'),
  Number(attr('sctp-port')),Number(attr('max-message-size')??65536),routes([...lines,...extra])]
 description(fields,type)
 return fields
}

// Everything goes out in one note, so wait for all local routes first.
// Some engines report host candidates only through the event callback.
async function gather(pc,type){
 const extra=[]
 let finish,timer
 const complete=new Promise(resolve=>{finish=resolve})
 pc.onicecandidate=({candidate})=>{
  if(!candidate)finish()
  else if(candidate.candidate)extra.push(candidate.candidate)
 }
 pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')finish()}
 try{
  await pc.setLocalDescription(await (type==='answer'?pc.createAnswer():pc.createOffer()))
  if(pc.iceGatheringState!=='complete'){
   timer=setTimeout(finish,2500)
   await complete
  }
  return pack(pc.localDescription.sdp,extra,type)
 }finally{
  clearTimeout(timer)
  pc.onicecandidate=pc.onicegatheringstatechange=null
 }
}

async function link(remote,{onOpen,onClose}={}){
 const pc=new RTCPeerConnection({iceServers:[],bundlePolicy:'max-bundle'})
 let channel,opened=false,closed=false,published=false,used=false,deadline,grace
 function close(){
  if(closed)return
  closed=true
  clearTimeout(deadline);clearTimeout(grace)
  pc.onconnectionstatechange=pc.oniceconnectionstatechange=pc.ondatachannel=null
  try{channel?.close()}catch{}
  try{pc.close()}catch{}
  if(published)onClose?.()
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
  dc.addEventListener('error',close)
  dc.addEventListener('close',close)
  open() // Receivers can see an already open channel in the datachannel event.
 }
 pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{
  const states=[pc.connectionState,pc.iceConnectionState]
  if(states.includes('closed')||states.includes('failed'))return close()
  if(states.includes('disconnected'))grace??=setTimeout(close,GAP)
  else{clearTimeout(grace);grace=null}
 }
 let fields
 try{
  if(remote){
   pc.ondatachannel=e=>watch(e.channel)
   await pc.setRemoteDescription(remote)
  }else watch(pc.createDataChannel(LABEL,{ordered:true}))
  fields=await gather(pc,remote?'answer':'offer')
  check(!closed,'Link closed')
 }catch(e){close();throw e}
 published=true
 deadline=setTimeout(close,remote?UNREACHED:UNANSWERED)
 async function answer(reply){
  check(!closed&&!used,'This offer is no longer open')
  const other=description(reply,'answer')
  check(reply[3]===fields[3])
  // Reserve before yielding, so copies of one answer cannot race.
  used=true
  clearTimeout(deadline)
  deadline=setTimeout(close,UNREACHED)
  try{await pc.setRemoteDescription(other)}catch(e){close();throw e}
  check(!closed,'Link closed')
 }
 return remote?{fields,close}:{fields,answer,close}
}

export async function offerLink(options){return link(null,options)}
export async function acceptLink(fields,options){return link(description(fields,'offer'),options)}
