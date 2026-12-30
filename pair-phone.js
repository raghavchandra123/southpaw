import {acceptLink} from './pair-link.js'
import {socket,panel} from './pair-ui.js'

export function phoneLink(){
 const ws=socket('phone')
 const code=location.hash.slice(1)
 if(code)history.replaceState(null,'',location.pathname+location.search)
 let link,closed=false
 const ui=panel('Pair with your Mac','Show this reply to the Mac camera. Once connected, tap Start camera.')
 function ended(reason){
  if(closed)return
  closed=true
  ws.attach(null);ws.readyState=3
  if(ui.d.open){
   ui.status.textContent=reason||'Link closed.'
   ui.note.textContent='Choose Use Pixel on your Mac and scan the new code.'
   ui.code.hidden=true
   ui.d.querySelector('details')?.remove()
   ui.cancel.textContent='Close'
  }
  ws.onclose?.({code:4001})
 }
 ws.close=()=>{link?.close();ended()}
 ui.onClose=ws.close
 async function connect(){
  try{
   link=await acceptLink(code,{
    onOpen:dc=>{
     if(closed){dc.close();return}
     ws.attach(dc);ui.done();ws.open()
    },onClose:ended
   })
   if(closed)return link.close()
   await ui.draw(link.code)
   ui.manual('Copy reply instead',link.code)
   ui.status.textContent='Waiting for the Mac to scan…'
  }catch(e){ended(e.message);link?.close()}
 }
 queueMicrotask(connect)
 return ws
}
