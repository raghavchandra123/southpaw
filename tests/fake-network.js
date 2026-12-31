// Two browsers on one Wi-Fi, as far as a data channel can tell. `reach` off is
// a network that keeps devices apart. `silent` is a Wi-Fi that dropped: nothing
// arrives any more and nobody is told. `edit` lets a test change what is said.
class Channel extends EventTarget{
 readyState='connecting'
 bufferedAmount=0
 constructor(net,label){super();this.net=net;this.label=label}
 open(){this.readyState='open';this.dispatchEvent(new Event('open'))}
 tell(event){this['on'+event.type]?.(event);this.dispatchEvent(event)}
 send(data){
  if(this.readyState!=='open')throw Error('Not open')
  this.net.sent.push(data)
  const {other}=this
  if(this.net.lose(data))return
  data=this.net.edit(data,this)
  setTimeout(()=>{if(!this.net.silent&&other.readyState==='open')other.tell(Object.assign(new Event('message'),{data}))})
 }
 close(){
  if(this.readyState==='closed')return
  const was=this.readyState,{other}=this
  this.readyState='closed'
  this.tell(new Event('close'))
  if(was==='open'&&!this.net.silent)setTimeout(()=>other.close())
 }
}
export function fakeNetwork(){
 const net={reach:true,silent:false,lose:()=>false,edit:data=>data,peers:[],sent:[]}
 let count=0
 net.Peer=class{
  constructor({iceServers}){
   if(iceServers.length)throw Error('No outside help is allowed')
   this.name='peer'+String(++count).padStart(4,'0')
   this.print=('7A:'.repeat(28)+String(count).padStart(8,'0').match(/../g).join(':'))
   net.peers.push(this)
  }
  createDataChannel(label){return this.channel=new Channel(net,label)}
  createOffer(){return {type:'offer'}}
  createAnswer(){return {type:'answer'}}
  async setLocalDescription({type}){
   this.localDescription={type,sdp:['v=0','o=- 1027231143498378585 2 IN IP4 127.0.0.1','m=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'a=candidate:42 1 udp 2110000000 192.168.1.42 45000 typ host','a=ice-ufrag:'+this.name,'a=ice-pwd:qWERtyuiOPLMNbvcFRT0+Q/0',
    'a=fingerprint:sha-256 '+this.print,'a=setup:'+(type==='offer'?'actpass':'active'),'a=mid:0','a=sctp-port:5000',''].join('\r\n')}
   this.iceGatheringState='complete'
  }
  async setRemoteDescription({type,sdp}){
   if(type==='offer')return
   const other=net.peers.find(p=>p.name===/ice-ufrag:(\w+)/.exec(sdp)[1])
   if(!net.reach||net.silent||other.closed)return
   const far=new Channel(net,this.channel.label)
   far.other=this.channel;this.channel.other=far;other.channel=far
   far.readyState='open'
   setTimeout(()=>{if(this.closed||other.closed)return;other.ondatachannel?.({channel:far});this.channel.open()})
  }
  close(){this.closed=true;this.channel?.close()}
 }
 return net
}
