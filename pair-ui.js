// Pair in a modal so gameplay never receives the scanner's camera.
export function panel(title,hint){
 const d=document.createElement('dialog')
 d.className='pairUi'
 d.setAttribute('aria-label',title)
 function add(tag,text='',parent=d){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  parent.append(node)
  return node
 }
 add('strong',title)
 const note=add('p',hint)
 const code=add('canvas')
 code.hidden=true
 const status=add('p','Creating a private link…')
 status.setAttribute('role','status')
 const actions=add('div')
 const button=(text,fn,parent=actions)=>{
  const b=add('button',text,parent);b.type='button';b.onclick=fn;return b
 }
 const cancel=button('Cancel',()=>d.close())
 document.body.append(d)
 d.showModal()
 let clean
 d.onclose=()=>{clean?.();d.remove()}
 async function draw(value){
  const {QRCode}=await import('./qr-tools.js')
  const opts={errorCorrectionLevel:'L',margin:4}
  const width=(QRCode.create(value,opts).modules.size+8)*8
  await QRCode.toCanvas(code,value,{...opts,width})
  // The encoder sets inline dimensions in physical pixels. Keep the full
  // bitmap for resolution, but let the dialog size it in CSS pixels.
  code.style.removeProperty('width')
  code.style.removeProperty('height')
  code.hidden=false
 }
 function manual(text,value){
  const details=add('details')
  add('summary',text,details)
  const box=add('textarea','',details)
  box.readOnly=true;box.value=value;box.setAttribute('aria-label',text)
  button('Copy',async()=>{
   try{await navigator.clipboard.writeText(value);status.textContent='Copied. Keep this private until connected.'}
   catch{box.focus();box.select();status.textContent='Copy the selected code.'}
  },details)
  return details
 }
 return {d,button,cancel,add,actions,code,manual,draw,note,status,
  set onClose(f){clean=f},done(){clean=null;d.close()}}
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
    if(incoming.includes(m?.type))this.onmessage?.(e)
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
