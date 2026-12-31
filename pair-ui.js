import {picture} from './pair-art.js?v=60'
import {keepNear} from './pair-link.js?v=60'
export const words={
 screen:{
  code:['scan','Scan with your phone','Same Wi-Fi.'],
  waiting:['openPhone','Open Southpaw on your phone','It connects by itself.'],
  late:['openPhone','Open Southpaw on your phone','Or scan this with it.'],
  offline:['wifi','Can’t connect yet','Check your Wi-Fi. Still trying.'],
  blocked:['same','Same Wi-Fi?','Put both on it. Turn off any VPN.'],
  linked:['connecting','Phone connected','Waiting for its camera…'],
  tap:['camera','Tap Start camera','On your phone.'],
  denied:['shut','Phone camera is blocked','Allow it on your phone.'],
  busy:['shut','Phone camera is busy','Close other camera apps on your phone.'],
  live:['stand','Pixel connected','Step back. Head to waist in view.'],
  elsewhere:['tabs','Open in another tab','Click here to use this one.']
 },
 phone:{
  scan:['scan','Scan the code on your Mac','Open Southpaw there first.'],
  used:['used','That code was used','Scan the new one on your Mac.'],
  replaced:['taken','Another phone took over','On your Mac, click “Pair a different phone”.'],
  offline:['wifi','Can’t connect yet','Check your Wi-Fi. Still trying.'],
  blocked:['same','Same Wi-Fi?','Put both on it. Turn off any VPN.'],
  seeking:['connecting','Connecting…',''],
  alone:['openMac','Open Southpaw on your Mac','Same Wi-Fi?'],
  again:['scan','Scan the code again','Keep Southpaw open on your Mac.'],
  other:['another','Use this new Mac?','Only if you just scanned its code.'],
  linked:['camera','Connected','Phone upright. Head to waist in view.'],
  starting:['camera','Starting camera…',''],
  elsewhere:['sheets','Open in another tab','Tap here to use this one.'],
  denied:['shut','Camera is blocked','Allow it in this site’s settings.'],
  retry:['shut','Camera is busy','Trying again…'],
  ask:['camera','Allow the camera','Tap Start camera, then Allow.'],
  busy:['shut','Camera is busy','Close other camera apps, then tap.']
 }
}
async function draw(canvas,value){
 const {QRCode}=await import('./qr-tools.js?v=60')
 const opts={errorCorrectionLevel:'M',margin:3}
 const width=(QRCode.create(value,opts).modules.size+6)*8
 await QRCode.toCanvas(canvas,value,{...opts,width})
 // The encoder sets inline dimensions in physical pixels. Keep the full
 // bitmap for resolution, but let the page size it in CSS pixels.
 canvas.style.removeProperty('width')
 canvas.style.removeProperty('height')
}
// One picture or code, a few words, and the quiet way to change phones. The
// address inside the code is private, so it is only ever drawn.
export function card(node,{replace,keep}={}){
 const add=(tag,name,parent=node)=>{
  const e=document.createElement(tag)
  e.className=name
  parent.append(e)
  return e
 }
 node.classList.add('pairCard')
 node.replaceChildren()
 const art=add('div','pairPicture'),code=add('canvas','pairCode'),side=add('div','pairWords')
 const title=add('strong','',side),hint=add('p','',side),other=add('button','pairOther',side)
 code.setAttribute('role','img')
 code.setAttribute('aria-label','Code for your phone')
 title.setAttribute('role','status')
 other.type='button'
 let drawn=null,shown=null
 // The browser wipes a canvas when it loses its graphics process.
 code.addEventListener('contextrestored',()=>{if(drawn)void draw(code,drawn)})
 return {
  code,
  async show({phase,url,back}){
   const step=phase==='waiting'&&url?'late':phase
   node.dataset.phase=phase
   if(shown!==step){
    shown=step
    const [name,say,more]=words.screen[step]
    art.innerHTML=picture(name)
    title.textContent=say
    hint.textContent=more
   }
   other.textContent=back?'Keep my phone':'Pair a different phone'
   other.onclick=back?keep:replace
   other.hidden=!replace||!back&&['code','offline','elsewhere'].includes(phase)
   code.hidden=!url
   art.hidden=phase==='code'
   if(url&&url!==drawn){drawn=url;await draw(code,url)}
  }
 }
}
export function socket(role){
 let dc
 const incoming=role==='desktop'?['frame','sync','info','off']:['ping']
 return {
  readyState:0,
  get bufferedAmount(){return dc?.bufferedAmount||0},
  dispatch(m){this.onmessage?.({data:JSON.stringify(m)})},
  attach(channel){
   if(dc)dc.onmessage=null
   dc=channel
   if(dc)dc.onmessage=e=>{
    if(typeof e.data!=='string'||e.data.length>120000)return
    let m
    try{m=JSON.parse(e.data)}catch{return}
    if(!incoming.includes(m?.type))return
    if(!m.rtc)return this.onmessage?.(e)
    const rtc=keepNear(m.rtc)
    if(rtc)this.dispatch({...m,rtc})
   }
  },
  send(raw){
   const msg=JSON.parse(raw)
   if(msg.type==='auth'){this.dispatch({type:'ready'});return}
   if(msg.type==='journal'||dc?.readyState!=='open'||this.bufferedAmount>65536)return
   try{dc.send(raw)}catch{dc.close()}
  },
  open(){this.readyState=1;this.onopen?.()}
 }
}
