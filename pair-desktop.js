import {offerLink} from './pair-link.js'
import {socket,panel} from './pair-ui.js'
export function desktopLink(){
 const ws=socket('desktop')
 let session=null
 queueMicrotask(()=>ws.open())
 ws.close=()=>session?.close()
 ws.pair=async()=>{
  session?.close()
  const ui=panel('1 / Scan with your Pixel','On the same Wi-Fi, open the Pixel camera and scan this code. Then scan the reply here.')
  let link,stream,timer,finished=false,accepting=false
  const stopCamera=()=>{
   clearTimeout(timer)
   stream?.getTracks().forEach(t=>t.stop())
   stream=null
  }
  const close=reason=>{
   if(finished)return
   finished=true
   stopCamera()
   if(session===own){session=null;ws.attach(null);ws.dispatch({type:'status',connected:false})}
   link?.close()
   if(ui.d.open){
    ui.note.textContent=reason||'Pairing closed.'
    ui.status.textContent='Keep both devices on the same Wi-Fi.'
    ui.code.hidden=true
    ui.d.querySelector('video')?.remove()
    ui.d.querySelector('details')?.remove()
    ui.actions.replaceChildren(ui.cancel)
    ui.cancel.textContent='Close'
    ui.button('New code',()=>{ui.done();void ws.pair()})
   }
  }
  const own=session={close}
  ui.onClose=()=>close()
  async function accept(raw){
   if(accepting||finished)return
   accepting=true
   try{
    await link.answer(raw.trim())
    stopCamera()
    ui.note.textContent='Connecting devices…'
    ui.code.hidden=true
    ui.status.textContent='Leave the phone open.'
    ui.d.querySelector('video')?.remove()
    ui.d.querySelector('details')?.remove()
    ui.actions.replaceChildren(ui.cancel)
   }catch(e){accepting=false;ui.status.textContent=e.message}
  }
  try{
   link=await offerLink({
    onOpen:channel=>{
     if(finished||session!==own||!ui.d.open){channel.close();return}
     stopCamera();ui.done();ws.attach(channel)
     ws.dispatch({type:'status',connected:true})
    },onClose:close
   })
   if(finished)return link.close()
   const url=new URL('phone.html',location.href)
   url.hash=link.code
   await ui.draw(url.href)
   ui.status.textContent='Codes expire in five minutes.'
   const scan=ui.button('2 / Scan reply with Mac camera',async()=>{
    scan.disabled=true
    let video
    try{
     const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:1280},height:{ideal:720}}})
     if(finished||accepting||!ui.d.open){media.getTracks().forEach(t=>t.stop());return}
     stream=media
     video=ui.add('video')
     ui.code.after(video);video.muted=video.playsInline=true
     video.srcObject=stream
     await video.play()
     const {jsQR}=await import('./qr-tools.js')
     const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
     if(finished||accepting||!ui.d.open)return
     ui.code.hidden=true
     ui.d.querySelector('strong').textContent='2 / Show the reply to the Mac'
     ui.note.textContent='Hold your phone screen facing the camera. Keep the entire QR code in view.'
     ui.status.textContent='Scanning locally…'
     scan.hidden=true
     const read=async()=>{
      if(!stream||finished||accepting)return
      if(video.readyState>=2&&video.videoWidth){
       c.width=video.videoWidth;c.height=video.videoHeight
       ctx.drawImage(video,0,0)
       const qr=jsQR(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height,{inversionAttempts:'dontInvert'})
       if(qr?.data)await accept(qr.data)
      }
      if(stream&&!accepting)timer=setTimeout(read,130)
     }
     await read()
    }catch{
     stopCamera();video?.remove()
     scan.disabled=false;scan.hidden=false;ui.code.hidden=false
     ui.status.textContent='Allow camera access to scan, or paste the reply below.'
    }
   })
   ui.actions.prepend(scan)
   const details=ui.manual('Pair without using the Mac camera',url.href)
   ui.add('p','Open the link on your phone, then paste its reply below.',details)
   const reply=ui.add('textarea','',details)
   reply.placeholder='Paste private reply';reply.spellcheck=false;reply.autocomplete='off'
   ui.button('Connect',()=>accept(reply.value),details)
  }catch(e){close(e.message)}
 }
 addEventListener('pagehide',()=>ws.close())
 return ws
}
