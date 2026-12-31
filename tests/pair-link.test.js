import test from 'node:test'
import assert from 'node:assert/strict'
import {acceptLink,offerLink,keepNear} from '../pair-link.js'
import {socket} from '../pair-ui.js'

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
 const reply=await acceptLink(offer.fields)
 t.after(reply.close)
 assert.deepEqual(offer.fields.at(-1).map(r=>r[1]),[sample,mdns,'fd12:34::1','fe80::abcd'])
 await offer.answer(reply.fields)
 for(const peer of peers){
  const sdp=peer.remotes[0].sdp
  assert.equal(sdp.match(/m=application/g).length,1)
  assert.equal(sdp.match(/a=candidate:/g).length,4)
  assert.ok(sdp.includes(mdns))
  assert.doesNotMatch(sdp,/network-id|network-cost|srflx|relay|example|m=audio|m=video/)
 }
})
test('an offer takes one answer, and a refused answer leaves it unused',async t=>{
 const peers=install(t),a=await offerLink(),reply=await acceptLink(a.fields)
 t.after(()=>{a.close();reply.close()})
 await assert.rejects(a.answer('bad='))
 await assert.rejects(a.answer(a.fields))
 assert.equal(peers[0].remotes.length,0)
 const results=await Promise.allSettled([a.answer(reply.fields),a.answer(reply.fields)])
 assert.deepEqual(results.map(x=>x.status),['fulfilled','rejected'])
 assert.equal(peers[0].remotes.length,1)
 a.close()
 await assert.rejects(a.answer(reply.fields))
})
test('malformed details are rejected before creating another peer or processing arbitrary SDP',async t=>{
 const peers=install(t),a=await offerLink()
 t.after(a.close)
 const bad=[null,'',42,'text',{},[],['offer'],[...a.fields,1]]
 for(const [idx,value] of [[0,'answer'],[1,'oops'],[1,7],[2,-1],[3,'0\r\nm=audio 9'],[4,'test\n'],[5,'A'.repeat(8)],[6,'a:b:c'],
  [7,'active'],[8,0],[8,'65536'],[9,-1],[10,[]],[10,[[2,'192.168.1.1\na=malicious',5428]]],[10,[[2,'10.0.0.256',5428]]],
  [10,[[2,'fd11::3::1',5244]]],[10,[[2,'example.com',1234]]],[10,[[2,'127.0.0.1',1234]]],[10,Array(9).fill([2,sample,1234])],
  [10,[[2,'0.0.0.0',3478]]],[10,[[2,'8.8.8.8',5244]]],[10,[[2,'2001:db8::1',5244]]],[10,[[2,'192.168.1.1',53]]]]){
  const fields=structuredClone(a.fields);fields[idx]=value;bad.push(fields)
 }
 for(const fields of bad)await assert.rejects(acceptLink(fields))
 assert.equal(peers.length,1)
})
test('without a local route both the peer and its channel are torn down',async t=>{
 const peers=install(t,[candidate('2001:db8::100'),candidate(sample,9).replace('udp','tcp')])
 await assert.rejects(offerLink())
 assert.ok(peers[0].closed)
 assert.equal(peers[0].dc.readyState,'closed')
})
test('many interfaces are cut to the eight best',async t=>{
 const names=Array.from({length:32},(_,i)=>i+'-'+mdns)
 install(t,[],names.map((s,i)=>candidate(s,39000+i,2001000000+i)))
 const a=await offerLink(),b=await acceptLink(a.fields)
 t.after(()=>{a.close();b.close()})
 assert.deepEqual(a.fields.at(-1).map(r=>r[1]),names.slice(-8).reverse())
 assert.ok(JSON.stringify(a.fields).length<1500)
})
test('open and close callbacks exactly once, even when receiver opens first',async t=>{
 const peers=install(t),opened=[]
 let closed=0
 const opts={onOpen:dc=>opened.push(dc),onClose:()=>closed++}
 const a=await offerLink(opts),b=await acceptLink(a.fields,opts)
 t.after(()=>{a.close();b.close()})
 await a.answer(b.fields)
 const dc=new Channel('southpaw','open')
 peers[1].ondatachannel({channel:dc})
 dc.open();peers[0].dc.open();peers[0].dc.open()
 assert.deepEqual(opened,[dc,peers[0].dc])
 const duplicate=new Channel('southpaw','open')
 peers[1].ondatachannel({channel:duplicate})
 assert.equal(duplicate.readyState,'closed')
 peers[0].iceConnectionState='failed';peers[0].oniceconnectionstatechange()
 dc.close();dc.close();a.close();b.close()
 assert.equal(closed,2)
})
test('close during asynchronous reply never announces a link',async t=>{
 const peers=install(t),opens=[]
 const a=await offerLink({onOpen:x=>opens.push(x)}),b=await acceptLink(a.fields)
 t.after(b.close)
 let resume
 peers[0].setRemoteDescription=()=>new Promise(r=>{resume=r})
 const pending=a.answer(b.fields)
 a.close()
 resume()
 peers[0].dc.open()
 await assert.rejects(pending)
 assert.equal(opens.length,0)
})
test('unanswered and unreachable links end by themselves, open ones survive a short gap',async t=>{
 const peers=install(t)
 let closed=0
 const opts={onClose:()=>closed++},timers=new Map()
 t.mock.method(globalThis,'setTimeout',(fn,ms)=>{timers.set(fn,ms);return fn})
 t.mock.method(globalThis,'clearTimeout',fn=>timers.delete(fn))
 function run(ms){
  for(const [cb,delay] of [...timers])if(delay===ms){timers.delete(cb);cb()}
 }
 const waiting=await offerLink(opts)
 run(12000)
 assert.equal(closed,1)
 await assert.rejects(waiting.answer(''))
 const a=await offerLink(opts),b=await acceptLink(a.fields)
 await a.answer(b.fields)
 run(8000)
 assert.equal(closed,2)
 b.close()
 const c=await offerLink(opts),d=await acceptLink(c.fields)
 await c.answer(d.fields)
 const host=peers[3]
 host.dc.open()
 run(12000);run(8000)
 assert.equal(closed,2)
 host.connectionState='disconnected';host.onconnectionstatechange()
 host.connectionState='connected';host.onconnectionstatechange()
 run(6000)
 assert.equal(closed,2)
 host.connectionState='disconnected';host.onconnectionstatechange()
 run(6000)
 assert.equal(closed,3)
 d.close()
 assert.equal(timers.size,0)
})
test('the video line is offered local addresses only',()=>{
 const ice=c=>({type:'ice',id:'1',peer:'z',candidate:{candidate:c,sdpMid:'0',sdpMLineIndex:0}})
 for(const good of [candidate(sample),candidate(mdns),candidate('10.0.0.4'),candidate('fd12:34::1'),candidate('fe80::abcd')])
  assert.deepEqual(keepNear(ice(good)),ice(good))
 for(const bad of [candidate('8.8.8.8'),candidate('127.0.0.1'),candidate('2001:db8::100'),candidate('example.com'),
  candidate(sample).replace('typ host','typ srflx raddr 0.0.0.0 rport 0'),candidate(sample).replace('typ host','typ relay'),candidate(sample,9).replace('udp','tcp'),'',7,null,
  ...['\r\na=','\ra=','\n','\r'].map(gap=>candidate(sample)+' '+gap+candidate('203.0.113.8'))])
  assert.equal(keepNear(ice(bad)),null)
 assert.equal(keepNear({type:'ice'}),null)
 const sdp=['v=0','m=video 9 UDP/TLS/RTP/SAVPF 96','a='+candidate('203.0.113.7'),'a='+candidate(sample),' a='+candidate('203.0.113.8'),'a='+candidate(sample)+' \ra='+candidate('203.0.113.9'),'a=mid:0',''].join('\r\n')
 const kept=keepNear({type:'offer',id:'1',description:{type:'offer',sdp}})
 assert.deepEqual(kept.description.sdp.split('\r\n'),['v=0','m=video 9 UDP/TLS/RTP/SAVPF 96','a='+candidate(sample),'a=mid:0',''])
 assert.equal(kept.id,'1')
 const other={type:'tracked',id:'1',seq:4}
 assert.equal(keepNear(other),other)
})
test('no address from outside reaches the video line of either side',()=>{
 for(const [role,type] of [['desktop','info'],['phone','ping']]){
  const ws=socket(role),dc={readyState:'open',bufferedAmount:0},got=[]
  ws.onmessage=e=>got.push(JSON.parse(e.data))
  ws.attach(dc)
  const say=rtc=>dc.onmessage({data:JSON.stringify({type,id:'a',rtc})})
  say({type:'ice',id:'1',candidate:{candidate:candidate('203.0.113.9')}})
  assert.equal(got.some(m=>m.rtc?.type==='ice'),false)
  say({type:'ice',id:'1',candidate:{candidate:candidate(sample)}})
  assert.equal(got.at(-1).rtc.candidate.candidate,candidate(sample))
  say({type:'offer',id:'1',description:{type:'offer',sdp:'v=0\r\na='+candidate('8.8.8.8')+'\r\n'}})
  assert.equal(got.at(-1).rtc.description.sdp,'v=0\r\n')
 }
})
