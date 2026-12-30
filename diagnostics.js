import {offerLink,acceptLink} from './pair-link.js'
import {socket,panel} from './pair-ui.js'
import {jsQR} from './qr-tools.js'
import {Uplink} from './uplink.js'
import {PixelReceiver} from './pixel-receiver.js'
import {FightLog,loadVideo,loadPages,deleteRound} from './browser-fights.js?v=50'
import {SessionRecorder} from './browser-record.js?v=50'

const el=id=>document.getElementById(id)
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(check,ms,reason){
 const end=performance.now()+ms
 while(!check()){
  if(performance.now()>end)throw Error(reason)
  await wait(60)
 }
}
function pass(text){
 const item=document.createElement('li')
 item.textContent=text
 el('steps').append(item)
}
function assert(ok,reason){if(!ok)throw Error(reason)}
async function qr(value){
 // Use the same layout and bitmap generator as both devices. Do not show
 // the temporary pairing details while checking layout.
 const ui=panel('Browser check','Checking the displayed QR size.')
 ui.d.style.visibility='hidden'
 const c=document.createElement('canvas')
 try{
  await ui.draw(value)
  const width=ui.code.clientWidth
  assert(ui.d.scrollWidth<=ui.d.clientWidth&&width>0&&width===ui.code.clientHeight,'Pairing code does not fit the dialog.')
  c.width=c.height=Math.round(width*devicePixelRatio)
  const ctx=c.getContext('2d')
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(ui.code,0,0,c.width,c.height)
 }finally{ui.done()}
 const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height)
 const result=jsQR(pixels.data,c.width,c.height)
 assert(result?.data===value,'Could not decode a pairing QR.')
 return result.data
}
async function run(){
 const id=crypto.randomUUID(),streamId=Date.now(),roundId=crypto.randomUUID()
 const host=socket('desktop'),phone=socket('phone'),log=new FightLog()
 const canvas=el('pattern'),ctx=canvas.getContext('2d')
 let offer,answer,up,down,record,stream,paint,feedback=0,frames=0,problem
 let video,url,created=false
 try{
  const a=new Promise(resolve=>host.onopen=resolve),b=new Promise(resolve=>phone.onopen=resolve)
  offer=await offerLink({onOpen:channel=>{host.attach(channel);host.open()}})
  const invite=new URL('./phone.html',location.href)
  invite.hash=offer.code
  answer=await acceptLink(new URL(await qr(invite.href)).hash.slice(1),{onOpen:channel=>{phone.attach(channel);phone.open()}})
  await offer.answer(await qr(answer.code))
  await Promise.race([Promise.all([a,b]),wait(12000)])
  assert(host.readyState===1&&phone.readyState===1,'WebRTC could not pair in this browser.')
  pass('Decoded both QR codes and paired two WebRTC peers.')
  const send=(channel,m)=>channel.send(JSON.stringify(m))
  down=new PixelReceiver({
   offset:()=>0,send:rtc=>send(host,{type:'ping',id,rtc}),
   onFrame:packet=>{
    if(!record){
     record=new SessionRecorder({source:'pixel',streamId,roundId})
     record.start(down.run.video.srcObject)
    }
    frames++
    log.frame(packet,{valid:false})
   }
  })
  up=new Uplink({
   send:(rtc,to)=>send(phone,{type:'info',to,rtc}),
   onLocal:reason=>{problem=reason||'Video fallback'},
   onPreview:()=>{feedback++}
  })
  host.onmessage=e=>{
   const m=JSON.parse(e.data)
   if(m.rtc.type==='hello')send(host,{type:'ping',id,acceptVideo:true})
   else void down.signal(m.rtc)
  }
  phone.onmessage=e=>{
   const m=JSON.parse(e.data)
   if(m.acceptVideo)up.invite(m.id)
   if(m.rtc)void up.signal(m.id,m.rtc)
  }
  canvas.hidden=false
  paint=setInterval(()=>{
   ctx.fillStyle='#162737';ctx.fillRect(0,0,640,360)
   ctx.fillStyle='#ff6739';ctx.fillRect(240+180*Math.sin(performance.now()/330),90,160,180)
  },33)
  stream=canvas.captureStream(30)
  created=true
  log.start({roundId,source:{input:'pixel'},test:true})
  up.start(stream,{streamId,lens:'synthetic',rate:30})
  await until(()=>problem||(frames>=10&&feedback>=2),18000,'No video reached the pose worker.')
  assert(!problem,problem)
  pass('Received video, processed frames in the pose worker and returned tracking feedback.')
  await wait(1250)
  const expected=frames
  log.finish({frames:expected})
  await record.stop()
  assert(record.status==='Saved',record.error||'Video save failed.')
  const clip=await loadVideo(record.meta)
  await until(()=>log.save.done||log.save.failed,5000,'Tracking save timed out.')
  const pages=await loadPages(roundId)
  assert(pages.reduce((sum,page)=>sum+page.frames.length,0)===expected,'Tracking frame count mismatch.')
  pass('Read back all '+expected+' logged frames and the silent clip from browser storage.')
  video=document.createElement('video')
  video.muted=true;video.playsInline=true
  video.src=url=URL.createObjectURL(clip)
  await video.play()
  await until(()=>video.currentTime>0&&video.videoWidth>0,4000,'No decoded video.')
  pass('Decoded and played the saved '+video.videoWidth+' × '+video.videoHeight+' video.')
 }finally{
  clearInterval(paint)
  log.finish({interrupted:true})
  await record?.stop()
  video?.pause()
  if(url)URL.revokeObjectURL(url)
  up?.close();down?.close()
  answer?.close();offer?.close()
  stream?.getTracks().forEach(t=>t.stop())
  canvas.hidden=true
  if(created){await deleteRound(roundId);pass('Removed the temporary test round.')}
 }
}
el('run').onclick=async()=>{
 el('run').disabled=true
 el('steps').replaceChildren()
 el('result').textContent='Checking…'
 try{await run();el('result').textContent='Passed. This checks one browser. Cross-device Wi-Fi and physical cameras still depend on your setup.'}
 catch(e){el('result').textContent='Check failed. '+e.message}
 finally{el('run').disabled=false}
}
