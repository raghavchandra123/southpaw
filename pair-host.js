// The Mac's half of finding the phone. The code on the screen is used up by the
// first phone that gets through with it. That phone is given a secret that is
// made for its own line, so neither a picture of the code nor an earlier visit
// tells anybody what a later phone was given. The Mac remembers one phone, and
// keeps it until another one has really taken its place.
import {openRoom,newSecret,cleanSecret} from './room.js?v=60'
import {openPost} from './post.js?v=60'
import {offerLink} from './pair-link.js?v=60'
import {openPulse} from './pair-pulse.js?v=60'

export const usual={tick:1000,fresh:60000,resend:500,healthy:3500,beat:1000,lost:5000,proof:1500,asleep:3000,offline:4000,farewell:300,blocked:15000,patience:4000,hold:4000,code:600000}
const KEEP=20
const base64=bytes=>btoa(String.fromCharCode(...bytes))
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const now=()=>performance.now()

export function hostPhone({memory,servers,Socket,times=usual,onState,onChannel}){
 let saved,rooms={},post=null,link=null,trial=null,ticket=newSecret(),closed=false,turn=0,swapping=false
 let upAt=now(),aloneAt=now(),ticked=now(),date=Date.now(),blockedAt=-Infinity,shown=''
 const spent=new Set(),told=new Map()

 const newCode=()=>({code:newSecret(),at:Date.now()})
 const young=v=>Math.abs(Date.now()-v?.at)<times.code
 function recall(){
  let v
  try{v=memory.load()}catch{}
  const gone=(Array.isArray(v?.gone)?v.gone:[]).filter(g=>[g?.listen,g?.speak,g?.note].every(s=>typeof s==='string')).slice(0,KEEP)
  const code=cleanSecret(v?.code)&&young(v)?{code:v.code,at:v.at}:newCode(),{secret,at}=v?.next||{}
  return {...(cleanSecret(v?.secret)&&{secret:v.secret}),...(cleanSecret(secret)&&young({at})&&{next:{secret,at}}),...code,gone}
 }
 function keep(value){
  saved=value
  try{memory.save(saved)}catch{} // A private window forgets. It still plays today.
 }
 // The note that tells a retired phone it is retired is sealed ahead of time,
 // so the Mac can forget that phone's secret and still turn it away.
 async function enter(key){
  const room=await openRoom(key,'mac')
  return {...room,key,farewell:{listen:room.listen,speak:room.speak,note:base64(await room.seal({type:'gone'}))}}
 }
 const retire=(...old)=>[...old.filter(Boolean).map(r=>r.farewell),...saved.gone].slice(0,KEEP)
 // Three doors: `own` for the phone it knows, `first` for whoever scans the
 // code, and `next` for the phone that did and whose player has not said yes.
 async function open(){
  const mine=++turn,{secret,code,next:half}=saved
  const [own,first,next]=await Promise.all([secret&&enter(secret),enter(code),half&&enter(half.secret)])
  if(closed||mine!==turn)return
  rooms={own,first,next}
  const topics=[own,first,next,...saved.gone].filter(Boolean).map(r=>r.listen)
  if(post)post.follow(topics)
  else post=openPost({servers,Socket,times:times.post,topics,onMessage:hear,onUp:up=>{if(up){upAt=now();greet()};show()}})
  show()
 }
 function show(){
  const t=now()
  const phase=link&&!swapping?'linked':!post?.up&&t-upAt>times.offline?'offline':t-blockedAt<times.blocked?'blocked':swapping||!saved.secret?'code':'waiting'
  // A phone that is on its way needs no code.
  const code=phase==='code'||phase==='waiting'&&t-aloneAt>times.patience?saved.code:null
  const back=swapping&&!!saved.secret
  if(shown===phase+code+back)return
  shown=phase+code+back
  onState({phase,code,back})
 }
 async function say(room,message){
  const note=await room.seal(message)
  if(!closed)post.publish(room.speak,note)
 }
 function greet(){
  if(!link)for(const room of Object.values(rooms))if(room)void say(room,{type:'here',at:Date.now(),host:ticket})
 }
 function refuse(g){
  if(now()-(told.get(g.listen)??-Infinity)<times.resend)return
  told.set(g.listen,now())
  post.publish(g.speak,bytes(g.note))
 }
 const door=listen=>Object.values(rooms).find(r=>r?.listen===listen)
 async function hear(topic,note){
  const gone=saved.gone.find(g=>g.listen===topic)
  if(gone)return refuse(gone)
  const m=await door(topic)?.open(note)
  const room=door(topic)
  if(!m||closed||!room)return
  if(m.type==='knock')void knocked(room,m)
  else if(m.type==='answer')void answered(room,m)
 }
 // The player has said yes on that phone. It is the known one now.
 function settle(mine){
  const {next,...rest}=saved,{own,first,next:room}=rooms
  if(!next)return
  mine.guest=false
  keep({...rest,secret:next.secret,gone:retire(own)})
  rooms={own:room,first}
  void open()
  show()
 }
 // Nobody is half in any more.
 function forget(gone=saved.gone){
  const {next,...rest}=saved
  keep({...rest,gone})
  rooms={...rooms,next:null}
  void open()
 }
 // A knock counts once, and only while it is fresh. A phone whose clock is
 // wrong proves that it is here now by quoting the latest ticket instead.
 async function knocked(room,m){
  const taken=link&&link.pulse.silence<times.healthy&&!(swapping&&!link.guest&&room===rooms.first)
  if(!cleanSecret(m.id)||!Number.isFinite(m.at)||taken)return
  if(trial?.knock===m.id){
   if(trial.link&&!trial.answered&&now()-trial.sent>times.resend)send(trial)
   return
  }
  // While the known phone is on its way in, others wait.
  if(room!==rooms.own&&trial&&!trial.guest&&now()-trial.from<times.hold)return
  if(spent.has(m.id)||trial&&m.at<trial.at)return
  if(Math.abs(Date.now()-m.at)>times.fresh&&m.re!==ticket){
   if(now()-(told.get('here')??-Infinity)<times.resend)return
   told.set('here',now())
   return say(room,{type:'here',re:m.id,host:ticket})
  }
  ticket=newSecret()
  spent.add(m.id)
  if(spent.size>200)spent.delete(spent.values().next().value)
  trial?.link?.close()
  const mine=trial={knock:m.id,at:m.at,from:now(),room,id:newSecret(),guest:room!==rooms.own,scanned:room===rooms.first}
  try{
   const own=await offerLink({onOpen:channel=>opened(mine,channel),onClose:()=>ended(mine)})
   if(trial!==mine)return own.close()
   mine.link=own
   send(mine)
  }catch{
   if(trial!==mine)return
   trial=null
   spent.delete(m.id)
   blockedAt=now()
   show()
  }
 }
 function send(t){
  t.sent=now()
  void say(t.room,{type:'offer',re:t.knock,id:t.id,link:t.link.fields})
 }
 async function answered(room,m){
  const mine=trial
  if(!mine?.link||mine.room.listen!==room.listen||m.re!==mine.id||mine.answered)return
  mine.answered=true
  try{await mine.link.answer(m.link)}catch{mine.answered=false}
 }
 function opened(mine,channel){
  if(trial!==mine||closed)return mine.link.close()
  trial=null
  if(link)drop(link)
  link=mine
  mine.channel=channel
  mine.pulse=openPulse(channel,times,()=>drop(mine))
  blockedAt=-Infinity
  if(mine.guest)hearGuest(mine)
  else if(saved.next)forget(retire(rooms.next))
  if(mine.scanned)void welcome(mine)
  onChannel(channel)
  show()
 }
 // The code is used up, and this phone gets what it needs for a secret of its
 // own. If it knows this Mac already, only the old secret can vouch for this
 // very line, and then both keep that one.
 async function welcome(mine){
  const {room}=mine,salt=newSecret()
  swapping=false
  const [secret,was]=await Promise.all([room.next(salt),rooms.own?.vouch(mine.link.fields[6],'mac')])
  if(closed||link!==mine)return
  keep({...saved,...newCode(),next:{secret,at:Date.now()},gone:retire(room,rooms.next)})
  rooms={own:rooms.own}
  void open()
  tell(mine,{type:'keep',salt,was})
 }
 function hearGuest(mine){
  mine.channel.addEventListener('message',({data})=>{
   if(link!==mine||!mine.guest||typeof data!=='string'||data.length>120)return
   let m
   try{m=JSON.parse(data)}catch{return}
   if(m?.type==='kept')settle(mine)
   if(m?.type==='same')void recognise(mine,m.was)
  })
 }
 async function recognise(mine,was){
  const word=await rooms.own?.vouch(mine.link.fields[6],'phone')
  if(!word||was!==word||link!==mine||!mine.guest)return
  mine.guest=false
  forget()
 }
 function tell(mine,message){
  try{mine.channel.send(JSON.stringify(message))}catch{drop(mine)}
 }
 function drop(mine){
  if(link!==mine)return
  link=null
  aloneAt=now()
  mine.pulse.stop()
  onChannel(null)
  mine.link.close()
  greet()
  show()
 }
 function ended(mine){
  if(link===mine)drop(mine)
  else if(trial===mine){
   trial=null
   if(mine.answered)blockedAt=now()
  }
  show()
 }
 function wake(away=true){
  if(closed)return
  upAt=now()
  post?.wake()
  link?.pulse.doubt(away)
  tidy()
 }
 // A code and a phone that is half in are good for a while only.
 function tidy(){
  const {next,...rest}=saved,old=!young(saved),late=next&&!young(next)
  if(link||trial||!old&&!late)return
  keep({...rest,...(!late&&next&&{next}),...(old&&newCode())})
  void open()
 }
 // Either clock may stand still or jump, so a sleep shows as a gap in one of
 // them. If it was only a correction, the phone answers and nothing happens.
 const clock=setInterval(()=>{
  const t=now(),d=Date.now(),slept=t-ticked>times.asleep||Math.abs(d-date)>times.asleep
  ticked=t;date=d
  if(slept)wake(false)
  if(post?.up)upAt=t
  if(saved.next)tidy()
  if(rooms.first||link)show()
 },times.tick)

 keep(recall())
 void open()
 return {
  wake,
  // Shows a new code. The phone it knows stays until another one is in.
  replace(){
   const guest=link?.guest?link:null
   if(guest){
    tell(guest,{type:'gone'})
    if(link===guest){link=null;guest.pulse.stop();onChannel(null);setTimeout(()=>guest.link.close(),times.farewell)}
   }
   const caller=trial?.guest?trial:null
   if(caller){trial=null;caller.link?.close()}
   swapping=!!saved.secret
   blockedAt=-Infinity
   keep({...saved,...newCode()})
   rooms={...rooms,first:null}
   forget(retire(rooms.next))
  },
  keep(){swapping=false;show()},
  close(){
   if(closed)return
   clearInterval(clock)
   const last=link,waiting=trial
   trial=null
   last?.pulse.stop()
   last?.link.close()
   waiting?.link?.close()
   closed=true
   post?.close()
  }
 }
}
