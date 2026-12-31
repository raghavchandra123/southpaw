import {joinMac} from './pair-guest.js?v=60'
import {takeTurns} from './pair-turn.js?v=60'
import {QuietSocket} from './quiet-socket.js?v=60'
import {servers} from './post-servers.js?v=60'
import {cleanSecret} from './room.js?v=60'
import {socket} from './pair-ui.js?v=60'

const memory={
 load:()=>JSON.parse(localStorage.getItem('southpaw.pair.phone')),
 save:value=>localStorage.setItem('southpaw.pair.phone',JSON.stringify(value))
}
// The scanned secret leaves the address bar before anything else happens.
function scanned(){
 const code=cleanSecret(location.hash.slice(1))
 if(location.hash)history.replaceState(null,'',location.pathname+location.search)
 return code
}
export function phoneLink(){
 const ws=socket('phone')
 let code=scanned(),guest=null
 ws.pairing={phase:'seeking',since:performance.now(),fresh:true}
 ws.confirm=()=>guest?.confirm()
 function start(){
  guest=joinMac({memory,code,servers,Socket:QuietSocket,awake:()=>!document.hidden,
   onState(state){ws.pairing=state;ws.onpairing?.()},
   onChannel(channel){
    if(!channel)return lost()
    ws.attach(channel)
    ws.open()
   }})
  code=null
 }
 function lost(){
  ws.attach(null)
  if(ws.readyState!==1)return
  ws.readyState=3
  ws.onclose?.()
 }
 function stop(){
  guest.close()
  guest=null
  lost()
  ws.pairing={phase:'elsewhere',fresh:true}
  ws.onpairing?.()
 }
 queueMicrotask(()=>takeTurns('southpaw.phone',{start,stop}))
 addEventListener('online',()=>guest?.wake())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)guest?.wake()})
 addEventListener('hashchange',()=>{
  code=scanned()
  if(code&&guest){stop();start()}
 })
 return ws
}
