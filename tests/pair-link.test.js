import test from 'node:test'
import assert from 'node:assert/strict'
import {acceptLink,offerLink} from '../pair-link.js'

const decode=code=>JSON.parse(Buffer.from(code,'base64url').toString('ascii'))
const encode=fields=>Buffer.from(JSON.stringify(fields),'ascii').toString('base64url')
const candidate=(ip,port=45000,priority=2110000000)=>`candidate:42 1 udp ${priority} ${ip} ${port} typ host generation 0 network-id 7`
const mdns='00112233-0011-0011-0011-001122334455.local'
const sample='192.168.1.42'
class Channel extends EventTarget{
 constructor(label,state='connecting'){super();this.label=label;this.readyState=state}
 open(){this.readyState='open';this.dispatchEvent(new Event('open'))}
 close(){this.readyState='closed';this.dispatchEvent(new Event('close'))}
}
function install(t,inline=[candidate(sample)],extra=[]){
 const peers=[],previous=globalThis.RTCPeerConnection
 globalThis.RTCPeerConnection=class FakePeer{
  constructor(options){
   assert.deepEqual(options.iceServers,[])
   peers.push(this)
   this.remotes=[]
  }
  createDataChannel(label,opts){
   assert.equal(opts.ordered,true)
   return this.dc=new Channel(label)
  }
  createOffer(){return {type:'offer'}}
  createAnswer(){return {type:'answer'}}
  async setRemoteDescription(d){this.remotes.push(d)}
  async setLocalDescription({type}){
   const lines=['v=0','o=- 1027231143498378585 2 IN IP4 127.0.0.1','s=-','t=0 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    ...inline.map(x=>'a='+x),'a=ice-ufrag:T4++','a=ice-pwd:qWERtyuiOPLMNbvcFRT0+Q/0',
    'a=fingerprint:sha-256 '+'7A:'.repeat(31)+'42','a=setup:'+(type==='offer'?'actpass':'passive'),
    'a=mid:0','a=sctp-port:5000','a=max-message-size:262144','']
   this.localDescription={type,sdp:lines.join('\r\n')}
   this.iceGatheringState='gathering'
   queueMicrotask(()=>{
    for(const c of extra)this.onicecandidate?.({candidate:{candidate:c}})
    this.iceGatheringState='complete'
    this.onicegatheringstatechange?.()
    this.onicecandidate?.({candidate:null})
   })
  }
  close(){this.closed=true}
 }
 t.after(()=>{globalThis.RTCPeerConnection=previous})
 return peers
}
test('only local host UDP candidates survive, including event-only mDNS and private IPv6',async t=>{
 const peers=install(t,[
  candidate(sample),candidate('203.0.113.19'),candidate('127.0.0.1'),candidate('0.0.0.0'),candidate('8.8.8.8'),
  candidate('2001:db8::100'),candidate('test.example'),candidate('foo.bar.local'),candidate(sample,9),
  candidate('192.168.1.55').replace('udp','tcp'),candidate('10.1.2.3').replace('host','srflx'),
  candidate('10.1.2.4').replace('host','relay'),candidate('192.168.1.90').replace('1 udp','2 udp')
 ],[candidate(sample),candidate(mdns),candidate('fd12:34::1'),candidate('fe80::abcd')])
 const offer=await offerLink()
 t.after(offer.close)
 const reply=await acceptLink(offer.code)
 t.after(reply.close)
 assert.deepEqual(decode(offer.code).at(-1).map(r=>r[1]),[sample,mdns,'fd12:34::1','fe80::abcd'])
 assert.match(offer.code,/^[\w-]+$/)
 assert.match(reply.code,/^[\w-]+$/)
 await offer.answer(reply.code)
 for(const peer of peers){
  const sdp=peer.remotes[0].sdp
  assert.equal(sdp.match(/m=application/g).length,1)
  assert.equal(sdp.match(/a=candidate:/g).length,4)
  assert.ok(sdp.includes(mdns))
  assert.doesNotMatch(sdp,/network-id|network-cost|srflx|relay|example|m=audio|m=video/)
 }
})
test('camera duplicate reply, stale reply, cross-session reply and rejected input preserve unused offer',async t=>{
 const peers=install(t)
 const a=await offerLink(), other=await offerLink(), reply=await acceptLink(a.code)
 t.after(()=>{a.close();other.close();reply.close()})
 await assert.rejects(other.answer(reply.code),/another code/)
 await assert.rejects(a.answer('bad='),/Invalid/)
 await assert.rejects(a.answer(a.code),/Invalid/)
 const old=decode(reply.code)
 old[2]-=301
 await assert.rejects(a.answer(encode(old)),/expired/)
 assert.equal(peers[0].remotes.length,0)
 const results=await Promise.allSettled([a.answer(reply.code),a.answer(reply.code)])
 assert.deepEqual(results.map(x=>x.status),['fulfilled','rejected'])
 assert.equal(peers[0].remotes.length,1)
 a.close()
 await assert.rejects(a.answer(reply.code),/no longer active/)
})
test('malformed codes are rejected before creating another peer or processing arbitrary SDP',async t=>{
 const peers=install(t),a=await offerLink()
 t.after(a.close)
 const bad=[null,'',42,'text','%XX','!','-'.repeat(9000),a.code+'=',encode(['SO1']),encode({}),
  Buffer.from('["\\u2705"]').toString('base64url')]
 for(const [idx,value] of [[0,'SA1'],[1,null],[2,0],[2,Math.floor(Date.now()/1000)+200],[3,'oops'],
  [4,-1],[5,'0\r\nm=audio 9'],[6,'test\n'],[7,'A'.repeat(8)],[8,'a:b:c'],[9,'active'],[10,0],
  [11,'65536'],[12,[]],[12,[[2,'192.168.1.1\na=malicious',5428]]],[12,[[2,'10.0.0.256',5428]]],
  [12,[[2,'fd11::3::1',5244]]],[12,[[2,'example.com',1234]]],[12,[[2,'127.0.0.1',1234]]],
  [12,[[2,'0.0.0.0',3478]]],[12,[[2,'8.8.8.8',5244]]],[12,[[2,'192.168.1.1',53]]]]){
  const fields=decode(a.code);fields[idx]=value;bad.push(encode(fields))
 }
 for(const code of bad)await assert.rejects(acceptLink(code),/Invalid pairing code|Pairing expired/)
 assert.equal(peers.length,1)
})
test('unavailable local ICE candidates tear down both peer and channel',async t=>{
 const peers=install(t,[candidate('2001:db8::100'),candidate(sample,9).replace('udp','tcp')])
 await assert.rejects(offerLink(),/No local WebRTC route/)
 assert.ok(peers[0].closed)
 assert.equal(peers[0].dc.readyState,'closed')
})
test('mDNS-only, many interfaces, bounded code length and stable ordering',async t=>{
 const names=Array.from({length:32},(_,i)=>i+'-'+mdns)
 install(t,[],names.map((s,i)=>candidate(s,39000+i,2001000000+i)))
 const a=await offerLink(),b=await acceptLink(a.code)
 t.after(()=>{a.close();b.close()})
 assert.ok(a.code.length<=880&&b.code.length<=880)
 assert.equal(decode(a.code).at(-1)[0][1],names.at(-1))
 assert.ok(decode(a.code).at(-1).length>=4)
})
test('open and close callbacks exactly once, even when receiver opens first',async t=>{
 const peers=install(t),opened=[],closed=[]
 const opts={onOpen:dc=>opened.push(dc),onClose:reason=>closed.push(reason)}
 const a=await offerLink(opts),b=await acceptLink(a.code,opts)
 t.after(()=>{a.close();b.close()})
 await a.answer(b.code)
 const dc=new Channel('southpaw','open')
 peers[1].ondatachannel({channel:dc})
 dc.open();peers[0].dc.open();peers[0].dc.open()
 assert.deepEqual(opened,[dc,peers[0].dc])
 const duplicate=new Channel('southpaw','open')
 peers[1].ondatachannel({channel:duplicate})
 assert.equal(duplicate.readyState,'closed')
 peers[0].iceConnectionState='failed';peers[0].oniceconnectionstatechange()
 dc.close();dc.close();a.close();b.close()
 assert.equal(closed.length,2)
 assert.ok(closed.every(x=>x.includes('Link lost')))
})
test('close during asynchronous reply never announces a link',async t=>{
 const peers=install(t),opens=[]
 const a=await offerLink({onOpen:x=>opens.push(x)}),b=await acceptLink(a.code)
 t.after(b.close)
 let resume
 peers[0].setRemoteDescription=()=>new Promise(r=>{resume=r})
 const pending=a.answer(b.code)
 a.close()
 resume()
 peers[0].dc.open()
 await assert.rejects(pending,/Link lost/)
 assert.equal(opens.length,0)
})
test('pending expiry, reply timeout, reconnect grace and completed link lifetime',async t=>{
 const peers=install(t),closed=[],opts={onClose:msg=>closed.push(msg)}
 const timers=new Map()
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.set(fn,ms);return fn})
 t.mock.method(globalThis,'clearTimeout',fn=>timers.delete(fn))
 function run(ms){
  for(const [cb,delay] of [...timers])if(delay===ms){timers.delete(cb);cb()}
 }
 const waiting=await offerLink(opts)
 run(300000)
 assert.match(closed[0],/expired/)
 await assert.rejects(waiting.answer(''),/no longer active/)
 const a=await offerLink(opts),b=await acceptLink(a.code)
 await a.answer(b.code)
 run(20000)
 assert.match(closed[1],/Could not connect/)
 b.close()
 const c=await offerLink(opts),d=await acceptLink(c.code)
 await c.answer(d.code)
 const host=peers[3]
 host.dc.open()
 run(20000);run(300000)
 assert.equal(closed.length,2)
 host.connectionState='disconnected';host.onconnectionstatechange()
 host.connectionState='connected';host.onconnectionstatechange()
 run(8000)
 assert.equal(closed.length,2)
 host.connectionState='disconnected';host.onconnectionstatechange()
 run(8000)
 assert.match(closed[2],/Link lost/)
 d.close()
 assert.equal(timers.size,0)
})
