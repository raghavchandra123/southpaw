// The phone's half of finding the Mac. It knocks until the Mac offers a direct
// line, and once that line is open the message servers no longer matter. It
// remembers a few Macs, the last one used first. A code that was only scanned
// or followed is tried out, but the Mac behind it is trusted, and kept for more
// than a moment, once the player says so.
import {openRoom,newSecret,cleanSecret} from './room.js?v=60'
import {openPost} from './post.js?v=60'
import {acceptLink} from './pair-link.js?v=60'
import {openPulse} from './pair-pulse.js?v=60'

export const usual={tick:500,knock:1500,slow:4000,others:3000,fresh:60000,beat:1000,lost:5000,proof:1500,asleep:3000,offline:4000,blocked:15000}
const UNFINISHED=600000,KEEP=4,PROMPT=3
const now=()=>performance.now()
const trusted=pair=>!!pair?.ok

export function joinMac({memory,code=null,servers,Socket,times=usual,awake=()=>true,clock=Date.now,onState,onChannel}){
 let pairs,rooms=null,post=null,link=null,call=null,search=null,over=null,closed=false,turn=0
 let since=now(),upAt=now(),ticked=now(),date=Date.now(),blockedAt=-Infinity,shown=''

 function recall(){
  let v
  try{v=memory.load()}catch{}
  if(!Array.isArray(v))return []
  if(v[0]?.over==='replaced')over='replaced'
  return v.filter(p=>cleanSecret(p?.secret)&&(p.ok&&p.from||Date.now()-p.at<UNFINISHED)).slice(0,KEEP)
 }
 // An unconfirmed code is only written down when there is nothing to lose.
 function keep(list){
  pairs=list.slice(0,KEEP)
  const sure=pairs.filter(trusted),left=over==='replaced'?[{over}]:[]
  try{memory.save(sure.length?sure:pairs.length?pairs:left)}catch{} // A private window forgets. It still plays today.
 }
 async function open(){
  const mine=++turn
  if(code){
   const {listen}=await openRoom(code,'phone')
   if(closed||mine!==turn)return
   const known=pairs.find(p=>p.secret===code||p.from===listen)||{secret:code,at:Date.now()}
   over=null
   keep([known,...pairs.filter(p=>p!==known&&trusted(p))])
   code=null
  }
  const all=await Promise.all(pairs.map(async pair=>rooms?.find(r=>r.pair===pair)||{...await openRoom(pair.secret,'phone'),pair,knock:null,ticket:null,prompt:0}))
  if(closed||mine!==turn)return
  rooms=all
  const topics=rooms.map(r=>r.listen)
  if(!topics.length){post?.close();post=null}
  else if(post)post.follow(topics)
  else post=openPost({servers,Socket,times:times.post,topics,onUp,onMessage:(topic,note)=>{if(awake())void hear(topic,note)}})
  again()
  show()
 }
 function show(){
  const t=now(),pair=link?link.pair:pairs[0]
  const phase=link?'linked':over||(!rooms.length?'scan':!post.up&&t-upAt>times.offline?'offline':t-blockedAt<times.blocked?'blocked':'seeking')
  const state={phase,since,fresh:!trusted(pair),known:pairs.some(trusted)}
  if(shown===JSON.stringify(state))return
  shown=JSON.stringify(state)
  onState(state)
 }
 async function say(room,message){
  const note=await room.seal(message)
  if(!closed)post?.publish(room.speak,note)
 }
 function onUp(up){
  if(up){
   upAt=now()
   knockAll()
  }
  show()
 }
 const again=()=>{if(!closed&&!link&&!call&&!search&&rooms?.length)seek()}
 function seek(){
  search={from:null,sent:-Infinity}
  for(const room of rooms){room.knock=null;room.prompt=0}
  knockAll()
 }
 // The Mac used last, or the code just scanned, has a head start.
 function knockAll(){
  if(!search||!post?.up||!awake())return
  search.sent=now()
  search.from??=now()
  rooms.forEach((room,i)=>{
   room.prompt=0
   if(!i||now()-search.from>=times.others)knock(room)
  })
 }
 // The same knock is repeated until it is answered, so that a copy that comes
 // the long way round is still recognised. After a few tries it is renewed.
 function knock(room){
  if(!room.knock||room.knock.sends>=15)room.knock={id:newSecret(),sends:0}
  room.knock.sends++
  void say(room,{type:'knock',id:room.knock.id,at:clock(),...(room.ticket&&{re:room.ticket})})
 }
 async function hear(topic,note){
  const room=rooms.find(r=>r.listen===topic),m=await room?.open(note)
  if(!m||closed||!rooms.includes(room))return
  if(m.type==='gone')return dismissed(room.pair)
  if(!search)return
  const ours=room.knock&&m.re===room.knock.id
  if(m.type==='here'&&cleanSecret(m.host)&&m.host!==room.ticket&&(ours||!m.re&&Math.abs(clock()-m.at)<times.fresh)){
   room.ticket=m.host
   // Old greetings can be played back by anybody, so they buy few extra knocks.
   if(room.prompt++<PROMPT)knock(room)
  }
  if(m.type==='offer'&&ours&&cleanSecret(m.id))void dial(room,m)
 }
 async function dial(room,m){
  const mine=call={room,pair:room.pair,re:m.id,line:m.link?.[6],sends:0}
  search=null
  try{
   const own=await acceptLink(m.link,{onOpen:channel=>opened(mine,channel),onClose:()=>ended(mine)})
   if(call!==mine)return own.close()
   mine.link=own
   send(mine)
  }catch{
   if(call===mine){call=null;blockedAt=now();setTimeout(again,times.knock)}
  }
 }
 function send(c){
  c.sends++
  c.sent=now()
  void say(c.room,{type:'answer',re:c.re,link:c.link.fields})
 }
 function opened(mine,channel){
  if(call!==mine||closed)return mine.link.close()
  call=null
  link=mine
  over=null
  mine.channel=channel
  mine.pulse=openPulse(channel,times,()=>drop(mine))
  blockedAt=-Infinity
  if(trusted(mine.pair))first(mine.pair)
  channel.addEventListener('message',({data})=>{
   if(typeof data!=='string'||data.length>120||link!==mine)return
   let m
   try{m=JSON.parse(data)}catch{return}
   if(m?.type==='gone')dismissed(mine.pair)
   if(m?.type==='keep'&&cleanSecret(m.salt))void invited(mine,m)
  })
  agree(mine)
  onChannel(channel)
  show()
 }
 function first(pair){
  keep([pair,...pairs.filter(p=>p!==pair)])
  rooms=pairs.map(p=>rooms.find(r=>r.pair===p)).filter(Boolean)
 }
 function tell(mine,message){
  try{mine.channel.send(JSON.stringify(message))}catch{drop(mine)}
 }
 // Said on every new line, in case it was lost the first time.
 function agree(mine){
  if(mine.pair.ok&&mine.pair.from)tell(mine,{type:'kept'})
 }
 // The Mac offers a secret for this phone alone. If it can prove that it is one
 // this phone trusts already, the old pairing stays and nobody is asked.
 async function invited(mine,{salt,was}){
  if(mine.pair.from)return
  for(const room of was?rooms:[])if(trusted(room.pair)&&room.pair!==mine.pair&&await room.vouch(mine.line,'mac')===was)
   return same(mine,room.pair,await room.vouch(mine.line,'phone'))
  const {pair,room}=mine,secret=await room.next(salt)
  if(closed||link!==mine||mine.pair!==pair)return
  mine.pair={secret,from:room.listen,at:Date.now(),...(pair.ok&&{ok:true})}
  keep([mine.pair,...pairs.filter(p=>p!==pair)])
  agree(mine)
  void open()
 }
 function same(mine,pair,was){
  if(closed||link!==mine)return
  const scanned=mine.pair
  mine.pair=pair
  keep([pair,...pairs.filter(p=>p!==pair&&p!==scanned)])
  tell(mine,{type:'same',was})
  void open()
  show()
 }
 function drop(mine){
  if(link!==mine)return
  link=null
  since=now()
  mine.pulse.stop()
  onChannel(null)
  mine.link.close()
  again()
  show()
 }
 function ended(mine){
  if(link===mine)drop(mine)
  else if(call===mine){
   call=null
   if(mine.link){blockedAt=now();again()}
  }
  show()
 }
 // That Mac has a newer code or another phone now.
 function dismissed(pair){
  if(!pairs.includes(pair))return
  const last=link?.pair===pair?link:null,waiting=call?.pair===pair?call:null
  if(!link||last)if(pair===pairs[0])over=pair.ok&&pair.from?'replaced':'used'
  keep(pairs.filter(p=>p!==pair))
  rooms=rooms.filter(r=>r.pair!==pair)
  if(last){link=null;last.pulse.stop();onChannel(null);last.link.close()}
  if(waiting){call=null;waiting.link?.close()}
  void open()
 }
 function wake(away=true){
  if(closed)return
  upAt=now()
  if(!link)since=now()
  post?.wake()
  if(link)link.pulse.doubt(away)
  else if(search)knockAll()
 }
 const timer=setInterval(()=>{
  const t=now(),d=Date.now(),slept=t-ticked>times.asleep||Math.abs(d-date)>times.asleep
  ticked=t;date=d
  if(slept)wake(false)
  if(post?.up)upAt=t
  if(search&&t-search.sent>=(t-since<30000?times.knock:times.slow))knockAll()
  if(call?.link&&call.sends<4&&t-call.sent>times.knock/2)send(call)
  if(rooms)show()
 },times.tick)

 pairs=recall()
 void open()
 return {
  wake,
  confirm(){
   if(!link||trusted(link.pair))return
   link.pair.ok=true
   first(link.pair)
   agree(link)
   show()
  },
  close(){
   if(closed)return
   clearInterval(timer)
   const last=link,waiting=call
   call=null
   last?.pulse.stop()
   last?.link.close()
   waiting?.link?.close()
   closed=true
   post?.close()
  }
 }
}
