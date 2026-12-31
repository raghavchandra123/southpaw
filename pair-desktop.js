import {hostPhone} from './pair-host.js?v=60'
import {takeTurns} from './pair-turn.js?v=60'
import {QuietSocket} from './quiet-socket.js?v=60'
import {servers} from './post-servers.js?v=60'
import {socket,card} from './pair-ui.js?v=60'

const memory={
 load:()=>JSON.parse(localStorage.getItem('southpaw.pair.screen')),
 save:value=>localStorage.setItem('southpaw.pair.screen',JSON.stringify(value))
}
// `corner` is the card in the lobby. `stopped` is the one that says why a round
// is standing still, where nobody should be asked about other phones.
export function desktopLink(corner,stopped){
 const ws=socket('desktop'),actions={replace:()=>host?.replace(),keep:()=>host?.keep()},cards=[card(corner,actions),card(stopped)]
 let host=null,state=null,live=false,box=null,need=null
 function show(){
  if(!state)return
  const phase=state.phase!=='linked'?state.phase:live?'live':need==='away'?'waiting':need||'linked'
  const url=state.code?new URL('phone.html#'+state.code,location.href).href:null
  for(const c of cards)void c.show({...state,phase,url})
 }
 function connected(on){ws.dispatch({type:'status',connected:on})}
 // The phone says whether its camera needs a hand.
 function listen(channel){
  need=null
  channel?.addEventListener('message',({data})=>{
   if(typeof data!=='string'||data.length>60||!data.startsWith('{"type":"need"'))return
   const said=JSON.parse(data).need
   need=['tap','denied','busy','away'].includes(said)?said:null
   show()
  })
 }
 queueMicrotask(()=>ws.open())
 takeTurns('southpaw.screen',{
  start(){
   host=hostPhone({memory,servers,Socket:QuietSocket,
    onState(next){state=next;show()},
    onChannel(channel){listen(channel);ws.attach(channel);connected(!!channel)}})
  },
  stop(){
   host.close()
   host=null
   ws.attach(null)
   connected(false)
   state={phase:'elsewhere'}
   show()
  }
 })
 addEventListener('online',()=>host?.wake())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)host?.wake()})
 // The same card, large enough to scan from across the room.
 ws.pair=()=>{
  if(box)return
  box=document.createElement('dialog')
  box.className='pairUi'
  const inside=document.createElement('div'),close=document.createElement('button'),big=card(inside,actions)
  close.type='button'
  close.textContent='Close'
  close.onclick=()=>box.close()
  box.append(inside,close)
  box.onclose=()=>{box.remove();box=null;cards.splice(cards.indexOf(big),1)}
  document.body.append(box)
  cards.push(big)
  show()
  box.showModal()
 }
 ws.show=on=>{
  live=on
  show()
  if(live)box?.close()
 }
 return ws
}
