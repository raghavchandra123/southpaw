// Build from the immutable events, not from a new detector run. The
// silhouettes are the actual contact map that was used for this strike.
import {restore} from './map-log.js?v=60'
import {toRing} from './strikes.js?v=60'
import {reasons} from './tutorial.js?v=60'

export function shotsIn(pages){
 const shots=new Map()
 for(const page of pages)for(const e of page.events||[]){
  const foot=e.limb==='foot',id=foot?'kick'+e.kick:e.number
  if(!Number.isSafeInteger(foot?e.kick:id)||(foot?e.kick:id)<1)continue
  const key={punch:'punch',hit:'hit',shotReceipt:'receipt',shotTiming:'timing',recovery:'recovery'}[e.type]
  if(!key||typeof key!=='string')continue
  let shot=shots.get(id)
  if(!shot)shots.set(id,shot={})
  shot[key]=e
 }
 return [...shots.values()].filter(s=>s.punch).sort((a,b)=>a.punch.limb||b.punch.limb?a.punch.at-b.punch.at:a.punch.number-b.punch.number)
}

export function clipPosition(punch,clips=[]){
 // Times here are host performance times, never raw Pixel clock values.
 for(const t of [punch.contact?.sampleCaptureMs,punch.receiptMs]){
  if(!Number.isFinite(t))continue
  for(let i=clips.length-1;i>=0;i--){
   const clip=clips[i]
   if(!clip.bytes||!Number.isFinite(clip.stoppedMs)||!Number.isFinite(clip.startedMs)||clip.startedMs>t+45||
    Number.isFinite(clip.stoppedMs)&&clip.stoppedMs+150<t)continue
   return {index:i,time:Math.max(0,(t-clip.startedMs)/1000)}
  }
 }
 return null
}

const ms=n=>Number.isFinite(n)&&n>0?'~'+Math.round(n/10)*10+' ms':'unclear'
const why={
 shortSeries:'A series of short strokes. Reset your hand and extend the next jab.',
 shortStroke:'The tracked stroke was short.',rushed:'Very little time since the previous shot.',
 lowVisibility:'Part of your arm left clear view.',lowCommitment:'The arm did not travel far enough.',
 tired:'Your stamina was low.',push:'Both arms came forward together.',
 reach:'A reach was detected.',slow:'Little motion was visible.'
}
const kickAdvice=e=>e.braced?'He was ready for that one. Punch first, then kick.':e.counter?'A kick straight back after your defence.':
 e.under?'His guard was high. The kick went under it.':e.decision?.prepared?'A fresh kick lands hardest.':'It counts. A punch in between makes the next one stronger.'
export function describeShot({punch:e,receipt:r,timing:t,recovery,hit}){
 const broke=e.guardBreak||hit?.guardBreak||/\bBreak\b/.test(r?.status)
 const status=e.missed?'Miss':e.blocked?'Blocked':e.braced?'Braced':e.weak?e.drill?'Hit':'Light':broke?'Guard break':e.counter?'Counter':'Clean'
 const zone=e.missed?r?.direction||e.contact?.missDirection:e.blocked?e.contact?.zone:e.zone
 const braces=Object.hasOwn(reasons,e.braceReason)?reasons[e.braceReason]:null
 const light=(e.decision?.weakReasons||r?.weakReasons||[]).map(k=>why[k]).filter(Boolean)
 const foot=e.limb==='foot'
 const advice=foot?kickAdvice(e):e.missed?'The ring shows the estimated aim, outside the scoring target.':
  e.blocked?'Your punch met the '+(zone||'guard')+' before it could land.':
  e.braced?braces?.join('. ')||'He was set for the shot. It did less damage. Change height or wait a beat.':
  e.weak&&!e.drill?light.join(' ')||'A short or unclear stroke did no damage.':e.contact?.assisted?'Close enough. It counts.':
  broke?'You broke through the guard and left an opening.':
  e.counter?'A clean reply in the opening after your defence.':
  r?.timing==='Early'?'Contact came before the counter window.':
  r?.timing==='Late'?'Contact came after the counter window.':e.drill?'It counts.':'You found an opening.'
 const marks=e.decision?.judged
 const hand=(e.hand==='left'?'Left':'Right')+(foot?' leg':'')
 const clock=(e.at/1000).toFixed(1)+'s'
 const speed=Number.isFinite(t?.visibleSpeed)?t.visibleSpeed.toFixed(1)+' shoulder widths/s on screen'+(t.visibleMethod==='partial'?' (partial)':''):''
 return {status,zone,advice,hand,clock,marks,extension:ms(t?.estimatedOutMs),
  recovery:ms(recovery?.returnMs),style:foot?'Kick':t?.motion||'Unclassified',speed,change:t?.change||'',
  label:[foot?'Kick '+e.kick:'#'+e.number,clock,hand,status,zone].filter(Boolean).join(' · ')}
}

export function drawContact(canvas,punch){
 try{
  const map=restore(punch.contact?.geometry)
  const placed=punch.limb==='foot'||punch.contact?.assisted?punch.contact:null,spot=placed??punch.aim
  if(!map||!Number.isFinite(spot?.x)||!Number.isFinite(spot?.y))return false
  const aim=placed??toRing(punch.aim,map.width)
  const c=canvas.getContext('2d')
  const w=canvas.width,h=canvas.height
  const scale=Math.min(w/Math.max(780,Math.abs(aim.x)*2+75),h/Math.max(790,Math.abs(aim.y-420)*2+75))
  c.setTransform(1,0,0,1,0,0)
  c.fillStyle='#08121f';c.fillRect(0,0,w,h)
  c.setTransform(scale,0,0,scale,w/2,h/2-420*scale)
  c.fillStyle='#223246'
  for(let j=-4;j<=4;j++){
   c.fillRect(-450,420+100*j,900,1.7)
   c.fillRect(100*j,0,1.7,852)
  }
  if(map.gloves){
   for(const g of map.gloves){
    c.fillStyle=g.id===0?'#167a78':'#995a20'
    c.beginPath()
    if(map.kind==='bag')c.roundRect(g.x-g.rx,g.y-g.ry,g.rx*2,g.ry*2,42*Math.min(1,map.width/735))
    else c.ellipse(g.x,g.y,g.rx,g.ry,0,0,2*Math.PI)
    c.fill()
   }
  }else for(const {m,points,zone} of map.layers){
   c.beginPath()
   for(const [x,y] of points)c.lineTo(m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f)
   c.closePath()
   c.fillStyle=({glove:'#b65a2e',arm:'#425476',forearm:'#526885',head:'#5dbbb4',body:'#368183'})[zone]||'#374b64'
   c.fill();c.lineWidth=3;c.strokeStyle='#0d1826';c.stroke()
  }
  c.beginPath();c.arc(aim.x,aim.y,26,0,2*Math.PI)
  c.lineWidth=13;c.strokeStyle='#000b';c.stroke()
  c.lineWidth=7;c.strokeStyle='#fff';c.stroke()
  c.beginPath();c.arc(aim.x,aim.y,8,0,2*Math.PI);c.fillStyle='#fff';c.fill()
  return true
 }catch{return false}
}

function el(tag,text,cls){
 const e=document.createElement(tag)
 if(text!=null)e.textContent=text
 if(cls)e.className=cls
 return e
}

export function mountReview(panel,shots,round,play,cancel=()=>{}){
 if(!shots.length){
  panel.replaceChildren(el('p','No individual punches recorded.'));return
 }
 const nav=el('div',null,'libraryActions')
 const back=el('button','Previous'),next=el('button','Next')
 const picker=el('select')
 picker.setAttribute('aria-label','Choose a punch')
 const list=shots.map(describeShot)
 picker.append(...list.map(x=>el('option',x.label)))
 nav.append(back,picker,next)
 const detail=el('div',null,'punchReview')
 const canvas=el('canvas')
 canvas.width=canvas.height=410
 const words=el('div'),title=el('strong'),times=el('p'),pace=el('p'),advice=el('p'),watch=el('button','Watch in slow motion')
 words.append(title,times,pace,advice,watch)
 detail.append(canvas,words)
 const player=el('div')
 const note=el('small','White ring = estimated aim at contact. Extension times and clip positions are approximate. Compare similar punches only.')
 panel.replaceChildren(nav,detail,player,note)
 let displayed=-1
 function show(n){
  if(n<0||n>=shots.length)return
  if(displayed!==-1&&displayed!==n)cancel(player)
  displayed=n
  picker.selectedIndex=n;back.disabled=!n;next.disabled=n===shots.length-1
  const {punch}=shots[n],d=list[n]
  const visible=drawContact(canvas,punch)
  canvas.hidden=!visible
  canvas.setAttribute('aria-label',d.label)
  note.textContent=(visible?'White ring = estimated aim at contact. ':'')+'Timings and clip positions are approximate. Compare similar punches only.'
  title.textContent=[d.style,d.status,d.zone,d.marks!=null?d.marks+' marks':''].filter(Boolean).join('  /  ')
  times.hidden=punch.limb==='foot'
  times.textContent='Extension '+d.extension+(d.change?' · '+d.change:'')+(d.recovery!=='unclear'?' · Return '+d.recovery:'')
  pace.textContent=d.speed;pace.hidden=!d.speed
  advice.textContent=d.advice
  const spot=clipPosition(punch,round.clips)
  watch.hidden=!spot
  watch.onclick=()=>{if(spot)play(spot.index,spot.time,player)}
  if(player.firstChild)player.firstChild.pause?.()
  player.replaceChildren()
 }
 back.onclick=()=>show(picker.selectedIndex-1)
 next.onclick=()=>show(picker.selectedIndex+1)
 picker.onchange=()=>show(picker.selectedIndex)
 show(0)
}
