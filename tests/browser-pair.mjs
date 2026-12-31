// The whole pairing in two real browsers with separate profiles, one as the Mac
// and one as the phone, against the fake message servers in fake-post.js.
// node tests/browser-pair.mjs <folder with chrome.mjs> <camera.y4m> <folder for results> <scenario>
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import os from 'node:os'
import {fakePost} from './fake-post.js'

const [harness,camera,folder,scenario,...more]=process.argv.slice(2),out=path.join(folder,scenario+(more[1]||'')+'-'+new Date().toTimeString().slice(0,8).replaceAll(':',''))
const {launch,sleep}=await import(pathToFileURL(path.join(harness,'chrome.mjs')))
const root=fileURLToPath(new URL('../',import.meta.url))
fs.mkdirSync(out,{recursive:true})
const began=performance.now(),report={scenario,load:os.loadavg().map(x=>+x.toFixed(1)),steps:[]}
const say=(what,extra={})=>{report.steps.push({what,...extra});console.log(((performance.now()-began)/1000).toFixed(1).padStart(6),what,Object.keys(extra).length?JSON.stringify(extra):'')}
const must=(ok,what)=>{if(!ok)throw Error('Expected: '+what);say('ok '+what)}

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'}
let servers=[]
async function site(){
 const web=http.createServer((q,s)=>{
  const name=decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/\/$/,'/index.html'),file=path.join(root,path.normalize(name))
  asked.push(q.url+' '+(q.headers.referer||''))
  if(name==='/post-servers.js')return s.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'}).end('export const servers='+JSON.stringify(servers))
  if(!file.startsWith(root)||file.includes('/.git')||!fs.existsSync(file)||!fs.statSync(file).isFile())return s.writeHead(404).end()
  s.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'max-age=600'})
  fs.createReadStream(file).pipe(s)
 })
 await new Promise(done=>web.listen(0,'127.0.0.1',done))
 return {origin:'http://127.0.0.1:'+web.address().port,close(){web.closeAllConnections();web.close()}}
}
const asked=[]
// Instruments only. Headless Chrome's file camera has no front side and would
// crop a portrait clip, so the phone asks for the clip as it is.
const watch=(apart='')=>`(()=>{
 const T=globalThis.__t={pcs:[],phases:[],frames:0,held:0,taps:0,skew:0,wall:0,show(on){T.hidden=!on;document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))}}
 const inner=performance.now.bind(performance),now=()=>performance.timeOrigin+inner()
 performance.now=()=>inner()+T.skew
 const wall=Date.now.bind(Date)
 Date.now=()=>wall()+T.wall
 addEventListener('pointerdown',e=>{if(e.isTrusted)T.taps++},true)
 // A device on another network: everything it is told points somewhere else.
 if('${apart}'){
  const set=RTCPeerConnection.prototype.setRemoteDescription
  RTCPeerConnection.prototype.setRemoteDescription=function(d){return set.call(this,{type:d.type,sdp:d.sdp.replace(/(candidate:\\S+ 1 udp \\d+ )(\\S+)/g,'$1${apart}')})}
  const own=Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype,'localDescription').get
  Object.defineProperty(RTCPeerConnection.prototype,'localDescription',{get(){const d=own.call(this);return d&&{type:d.type,sdp:d.sdp.replace(/(candidate:\\S+ 1 udp \\d+ )(\\S+)/g,'$1${apart}')}}})
  const add=Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype,'onicecandidate')
  Object.defineProperty(RTCPeerConnection.prototype,'onicecandidate',{get(){return add.get.call(this)},set(f){add.set.call(this,f&&(e=>{if(!e.candidate)f({candidate:null})}))}})
 }
 const light=navigator.wakeLock?.request.bind(navigator.wakeLock)
 if(light)navigator.wakeLock.request=async kind=>{
  let l
  try{l=await light(kind)}catch{l=Object.assign(new EventTarget(),{release:async()=>{}})}
  const free=l.release.bind(l)
  T.held++
  l.release=async()=>{T.held--;return free()}
  return l
 }
 globalThis.RTCPeerConnection=new Proxy(RTCPeerConnection,{construct(C,a){const p=new C(...a);T.pcs.push(p);return p}})
 const post=Worker.prototype.postMessage
 Worker.prototype.postMessage=function(m,...r){if(m?.type==='frame'&&m.image){T.video??=now();T.frames++}return post.call(this,m,...r)}
 const seen=Object.getOwnPropertyDescriptor(Document.prototype,'hidden').get
 Object.defineProperty(document,'hidden',{get(){return !!T.hidden||seen.call(document)}})
 const md=navigator.mediaDevices,real=md?.getUserMedia.bind(md)
 if(md)md.getUserMedia=async()=>{T.asked=now();if(T.deny)throw new DOMException('Permission denied','NotAllowedError');const s=await real({audio:false,video:{width:{ideal:720},height:{ideal:1280},frameRate:{ideal:60},resizeMode:'none'}});T.camera=now();T.track=s.getVideoTracks()[0];return s}
 addEventListener('DOMContentLoaded',()=>{
  const e=document.querySelector('#setup')
  if(!e)return
  const note=()=>{const p=e.dataset.phase;if(p&&T.phases.at(-1)?.[0]!==p)T.phases.push([p,now()])}
  new MutationObserver(note).observe(e,{attributes:true,attributeFilter:['data-phase']});note()
 })
})()`
const posts=await Promise.all([0,0,0].map(()=>fakePost({delay:40})))
const real=scenario==='real'
if(!real)servers=posts.map(p=>p.url)
const web=await site()
const outside=['broker.emqx.io','broker.hivemq.com','iot.coreflux.cloud']
const extra=['--disable-accelerated-video-encode',...(real?['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'+outside.map(h=>' , EXCLUDE '+h).join('')]:[])]
// An ordinary Chrome hides its local address behind a random .local name.
if(more[2]==='names')extra.push('--disable-features=CalculateNativeWinOcclusion,MediaRouter,DialMediaRouteProvider,OptimizationHints')
const macBrowser=await launch({profile:path.join(out,'mac-profile'),extra})
const phoneBrowser=await launch({profile:path.join(out,'phone-profile'),camera,extra,size:[412,915]})
const tall=[412,915]
const pages=new Set(),guests=[]
const mac=async(script='',browser=macBrowser)=>{
 const m=await browser.page(web.origin+'/index.html',{name:browser===macBrowser?'mac':'stranger',size:[1440,900],script:script+';\n'+watch()})
 pages.add(m)
 return m
}
const phone=async(url='/phone.html',{script='',apart}={})=>{
 const p=await phoneBrowser.page(new URL(url,web.origin).href,{name:'phone',size:tall,script:watch(apart)+';\n'+script})
 await p.cmd('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true})
 pages.add(p)
 return p
}
const leave=(browser,p)=>{pages.delete(p);return browser.send('Target.closeTarget',{targetId:p.targetId})}
const permit=setting=>phoneBrowser.send('Browser.setPermission',{permission:{name:'camera'},setting,origin:web.origin})
const allow=()=>permit('granted')
const forget=async browser=>{
 const page=await browser.page(web.origin+'/icon.svg',{name:'blank'})
 await page.eval('localStorage.clear()')
 await browser.send('Target.closeTarget',{targetId:page.targetId})
}
const family=(browser,part)=>{
 const all=execFileSync('ps',['-axo','pid=,ppid=,command='],{encoding:'utf8',maxBuffer:1e8}).trim().split('\n').map(l=>/^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean),mine=[browser.pid],found=[]
 for(const id of mine)for(const [,pid,parent,command] of all)if(+parent===id){mine.push(+pid);if(command.includes(part))found.push(+pid)}
 return part?found:mine
}
const signal=name=>(browser,part)=>{
 const those=family(browser,part)
 if(!those.length)throw Error('No such process')
 for(const id of those)try{process.kill(id,name)}catch{}
}
// Everything a browser sends or receives passes through this process. While it
// stands still the pages go on, but no packet moves, as when Wi-Fi is gone.
const wifi='network.mojom.NetworkService'
const freeze=signal('SIGSTOP'),thaw=signal('SIGCONT')
const phase=(want,ms=20000)=>[`document.querySelector('#setup').dataset.phase===${JSON.stringify(want)}`,ms]
const words=p=>p.eval(`document.querySelector('#status').textContent`)
const shot=(p,name)=>p.shot(path.join(out,name+'.jpg'))
const seen=p=>p.eval(`document.querySelector('main').innerText.replace(/\\n+/g,' | ')`)
// Whatever card the Mac is showing right now.
const card=m=>m.eval(`(()=>{const c=[...document.querySelectorAll('.pairCard')].filter(c=>c.offsetParent).at(-1);return c&&{phase:c.dataset.phase,words:c.querySelector('.pairWords').innerText.replace(/\\n+/g,' | '),code:!c.querySelector('.pairCode').hidden}})()`)
const taps=async p=>p.eval('__t.taps')
const startShown=p=>p.eval(`!!document.querySelector('#start').offsetParent`)
const linked=p=>p.until(`__t.pcs.some(p=>p.connectionState==='connected')`,20000)
async function playing(){
 const {career}=await import(pathToFileURL(path.join(harness,'career.mjs'))),{save}=await career(root,{kind:'pads',seconds:120})
 const row=await visit('phone first',300,`localStorage.setItem('southpaw.career.1.0',${JSON.stringify(JSON.stringify(save))});localStorage.setItem('sp4slot','0')`)
 await row.m.click('#start')
 await row.m.until(`document.body.dataset.mode==='play'`,40000)
 say('a round is on')
 return row
}
async function read(p){
 await p.until(`[...document.querySelectorAll('.pairCode')].some(c=>c.offsetParent)`,12000)
 await sleep(400)
 const {data}=await p.cmd('Page.captureScreenshot',{format:'png'})
 const reader=await phoneBrowser.page(web.origin+'/icon.svg',{name:'reader'})
 const text=await reader.eval(`(async()=>{const i=await createImageBitmap(await (await fetch('data:image/png;base64,${data}')).blob());return (await new BarcodeDetector({formats:['qr_code']}).detect(i))[0]?.rawValue})()`)
 await phoneBrowser.send('Target.closeTarget',{targetId:reader.targetId})
 if(!text?.startsWith(web.origin+'/phone.html#'))throw Error('The code on the Mac could not be read')
 return text
}
const flowing=async(m,ms=20000)=>{
 const from=await m.eval('__t.frames')
 await m.until(`__t.frames>${from+5}`,ms)
}
async function pairOnce(script){
 await allow()
 const m=await mac(script)
 await m.until(...phase('code'))
 const p=await phone(await read(m))
 await linked(p)
 await p.click('#start')
 await m.until(...phase('live',30000))
 await sleep(600)
 await leave(phoneBrowser,p);await leave(macBrowser,m)
 say('paired once')
}
async function visit(order,gap,script){
 let m,p
 if(order==='mac first'){m=await mac(script);await sleep(gap);p=await phone()}
 else{p=await phone();await sleep(gap);m=await mac(script)}
 await m.until('__t.video',30000)
 await m.until(...phase('live',30000))
 const a=await m.eval(`({born:performance.timeOrigin,video:__t.video,phases:__t.phases})`),b=await p.eval(`({born:performance.timeOrigin,camera:__t.camera})`)
 const open=Math.max(a.born,b.born),at=x=>+((x-open)/1000).toFixed(2)
 const row={order,gap,linked:at(a.phases.find(x=>x[0]==='linked')[1]),camera:at(b.camera),video:at(a.video),tracked:at(a.phases.find(x=>x[0]==='live')[1]),neverAsked:!a.phases.some(x=>x[0]==='code'),addresses:await m.eval(`[...new Set(__t.pcs[0].localDescription?.sdp.match(/ \\S+(?= \\d+ typ host)/g)?.map(a=>/\\.local$/.test(a)?'hidden':'plain'))]`)}
 return {m,p,row}
}
const scenarios={
 async first(){
  await permit('prompt')
  const nothing=await phone()
  await nothing.until(`document.querySelector('#status').textContent==='Scan the code on your Mac'`)
  await sleep(400);await shot(nothing,'phone-knows-nothing')
  await leave(phoneBrowser,nothing)
  const m=await mac()
  await m.until(...phase('code'))
  await sleep(1500);await shot(m,'mac-code')
  const url=await read(m)
  must(url.split('#')[1].length===22,'a 22 character code, read off the screen by a barcode reader')
  const p=await phone(url)
  await linked(p)
  must(await p.eval('location.hash==="" && location.search===""'),'the code has left the address bar')
  await m.until(...phase('tap'))
  await p.until(`!document.querySelector('#start').hidden`)
  await sleep(600);await shot(m,'mac-linked');await shot(p,'phone-linked')
  must(await words(p)==='Connected','the phone says it is connected')
  const joined=await m.eval(`__t.phases.find(x=>x[0]==='linked')[1]`)-await p.eval('performance.timeOrigin')
  say('from opening the scanned link to connected',{seconds:+(joined/1000).toFixed(2)})
  const tap=Date.now()
  await p.click('#start')
  await m.until(...phase('live',30000))
  say('from tapping Start camera to tracked video on the Mac',{seconds:+((Date.now()-tap)/1000).toFixed(2)})
  await sleep(900);await shot(m,'mac-live');await shot(p,'phone-live')
  const stored=[await m.eval(`JSON.parse(localStorage.getItem('southpaw.pair.screen'))`),await p.eval(`JSON.parse(localStorage.getItem('southpaw.pair.phone'))`)]
  must(stored[0].secret===stored[1][0].secret&&!url.includes(stored[0].secret),'both keep the same new secret, and it is not the one in the code')
  must(!(await m.eval(`document.documentElement.outerHTML+document.title+location.href`)).includes(url.split('#')[1]),'the code is nowhere in the text of the Mac page')
  must(!asked.some(q=>q.includes(url.split('#')[1])),'the code never reached the web server')
 },
 async visits(){
  await pairOnce()
  const n=+(more[0]||6),rows=[]
  for(let i=0;i<n;i++){
   const {m,p,row}=await visit(i%2?'phone first':'mac first',[300,1500,4000][i%3])
   rows.push(row);say('visit '+(i+1),row)
   if(!row.neverAsked)throw Error('A code was shown on a second visit')
   await leave(phoneBrowser,p);await leave(macBrowser,m)
   await sleep(700)
  }
  report.visits=rows
 },
 async heal(){
  await pairOnce()
  let {m,p}=await visit('mac first',300)
  const timed=async(what,act,after=async()=>{})=>{
   const t=Date.now();await act();await after()
   say(what,{seconds:+((Date.now()-t)/1000).toFixed(2)})
  }
  const lost=()=>m.until(`document.querySelector('#setup').dataset.phase==='waiting'`,12000,10)
  const back=async()=>{await m.until(...phase('live',30000));await flowing(m)}
  await timed('phone page reloaded',()=>p.cmd('Page.reload'),async()=>{await lost();await back()})
  await timed('Mac page reloaded',()=>m.cmd('Page.reload'),async()=>{await sleep(300);await m.until('globalThis.__t&&document.querySelector("#setup")?.dataset.phase',10000);await back()})
  await timed('connection closed from the phone',()=>p.eval(`__t.pcs.find(p=>p.connectionState==='connected').close()`),async()=>{await back()})
  await timed('connection closed from the Mac',()=>m.eval(`__t.pcs.find(p=>p.connectionState==='connected').close()`),async()=>{await back()})
  // A locked phone hides the page, stops its camera, and soon stands still.
  for(const seconds of [2,20]){
   await p.eval('__t.show(false)')
   await p.until('__t.track.readyState==="ended"',3000)
   await sleep(500);freeze(phoneBrowser)
   try{if(seconds>9){await m.until(...phase('waiting',15000));await shot(m,'mac-phone-asleep')}await sleep(seconds*1000)}finally{thaw(phoneBrowser)}
   await timed('phone unlocked after '+seconds+' s',()=>p.eval('__t.show(true)'),back)
  }
  must(!(await m.eval('__t.phases')).some(x=>x[0]==='code'),'no new code was ever shown')
 },
 async outage(){
  await pairOnce()
  const {m,p}=await playing()
  const before=await m.eval('__t.phases.length'),frames=await m.eval('__t.frames'),t=Date.now(),seen=[]
  posts.forEach(s=>s.down())
  say('all message servers down')
  while(Date.now()-t<60000){
   await sleep(5000)
   seen.push(await m.eval(`[document.body.dataset.mode,__t.frames]`))
  }
  posts.forEach(s=>s.up())
  const steps=seen.map((x,i)=>x[1]-(i?seen[i-1][1]:frames))
  say('60 seconds without servers',{modes:[...new Set(seen.map(x=>x[0]))],framesEach5s:steps})
  must(steps.every(n=>n>20),'video never stopped')
  must(await m.eval('__t.phases.length')===before,'the link never changed')
  await shot(m,'mac');await shot(p,'phone')
  await sleep(9000)
  must(posts.every(s=>s.clients.size===2),'both sides are back on every server')
 },
 async router(){
  await pairOnce()
  const {m,p}=await playing()
  const cut=Date.now()
  freeze(phoneBrowser,wifi);posts.forEach(s=>s.down())
  try{
   await m.until(`document.body.dataset.mode==='lost'`,15000)
   say('the round stops itself after the Wi-Fi went away',{seconds:+((Date.now()-cut)/1000).toFixed(2)})
   await p.until(`document.querySelector('#picture').hidden===false`,15000)
   await sleep(7000);await shot(m,'mac-dropped');await shot(p,'phone-dropped')
   say('on screen',{phone:await words(p),mac:await card(m)})
  }finally{thaw(phoneBrowser,wifi);posts.forEach(s=>s.up())}
  const back=Date.now()
  await flowing(m,30000)
  say('from Wi-Fi back to video arriving',{seconds:+((Date.now()-back)/1000).toFixed(2)})
  await m.until(`['countdown','play'].includes(document.body.dataset.mode)`,20000)
  say('from Wi-Fi back to the round going on by itself',{seconds:+((Date.now()-back)/1000).toFixed(2)})
 },
 async sleep(){
  await pairOnce()
  const {m,p}=await visit('mac first',300)
  freeze(macBrowser)
  try{
   await p.until(`document.querySelector('#picture').hidden===false`,15000)
   await sleep(20000);await shot(p,'phone-mac-asleep')
   say('on the phone while the Mac sleeps',{words:await words(p)})
  }finally{thaw(macBrowser)}
  const woke=Date.now(),frames=await m.eval('__t.frames')
  await m.until(`__t.frames>${frames+5}&&document.querySelector('#setup').dataset.phase==='live'&&__t.phases.at(-1)[1]>${woke}`,30000)
  say('from the Mac waking to video',{seconds:+((Date.now()-woke)/1000).toFixed(2)})
 },
 async tabs(){
  await pairOnce()
  const {m,p}=await visit('mac first',300),now=x=>x.eval(`document.querySelector('#setup').dataset.phase`)
  const other=await mac()
  await other.until(...phase('live',30000))
  await sleep(6000)
  must(await now(m)==='elsewhere'&&await now(other)==='live','the newer tab has the phone and keeps it')
  must((await other.eval('__t.phases')).filter(x=>x[0]==='linked').length===1,'it was linked once, without fighting')
  await shot(m,'mac-older-tab')
  await m.click('#setup .pairWords')
  await m.until(...phase('live',30000));await sleep(4000)
  must(await now(m)==='live'&&await now(other)==='elsewhere','a click on the old tab brings the phone there')
  await leave(macBrowser,other)
  const second=await phone()
  await second.until(`document.querySelector('#picture').hidden&&!document.querySelector('#start').hidden`,30000)
  must(await words(p)==='Open in another tab','the older phone tab lets go')
  await shot(p,'phone-older-tab')
  await leave(phoneBrowser,p)
  await flowing(m)
  await m.click('#setup .pairOther')
  await m.until(...phase('code'));await sleep(1200)
  const flows=await m.eval('__t.frames');await sleep(1500)
  must(await m.eval('__t.frames')>flows,'the old phone goes on filming while the new code is shown')
  await shot(m,'mac-new-code')
  await m.click('#setup .pairOther')
  await m.until(...phase('live'))
  say('changing one\'s mind costs one click')
  await m.click('#setup .pairOther')
  await m.until(...phase('code'))
  const url=await read(m),used=url.split('#')[1],kept=await second.eval(`localStorage.getItem('southpaw.pair.phone')`)
  await leave(phoneBrowser,second)
  await forget(phoneBrowser)
  const fresh=await phone(url)
  await linked(fresh);await fresh.click('#start')
  await m.until(...phase('live',30000))
  say('a new code was scanned and works')
  await leave(phoneBrowser,fresh)
  const old=await phone('/phone.html',{script:`localStorage.setItem('southpaw.pair.phone',${JSON.stringify(kept)})`})
  await old.until(`document.querySelector('#status').textContent==='Another phone took over'`,15000)
  await shot(old,'phone-replaced')
  say('the replaced phone is told')
  await leave(phoneBrowser,old)
  await forget(phoneBrowser)
  const late=await phone('/phone.html#'+used)
  await late.until(`document.querySelector('#status')?.textContent==='That code was used'`,15000)
  await shot(late,'phone-used-code')
  say('a used code is refused')
 },
 // A link, a message or another web page may carry somebody else's code.
 async stranger(){
  await pairOnce()
  const {m,p}=await visit('mac first',300)
  const thiefBrowser=await launch({profile:path.join(out,'stranger-profile'),extra})
  guests.push(thiefBrowser)
  const thief=await mac('',thiefBrowser),nothing=async what=>must(await thief.eval('__t.frames')===0,what)
  await thief.until(...phase('code'))
  const newest=async()=>{await thief.until(...phase('code'));return (await read(thief)).split('#')[1]}
  let code=await newest()
  await p.eval(`location.hash='${code}'`)
  await thief.until(...phase('tap',20000)).catch(()=>{})
  await sleep(5000);await shot(p,'phone-other-mac');await shot(thief,'stranger')
  say('the phone, filming until now, was sent to a stranger\'s code',{phone:await words(p),stranger:(await card(thief)).phase})
  await nothing('no picture went to the stranger')
  must(await p.eval(`__t.track.readyState==='ended'`),'and the camera is off')
  await leave(phoneBrowser,p)
  const spent=code
  code=await newest()
  must(code!==spent,'that code is spent, and the stranger shows a new one')
  const lure=http.createServer((q,s)=>s.writeHead(200,{'Content-Type':'text/html'}).end(`<title>A page</title><script>setTimeout(()=>location.href='${web.origin}/phone.html#${code}',300)</script>`))
  await new Promise(done=>lure.listen(0,'127.0.0.1',done))
  const q=await phone('http://127.0.0.1:'+lure.address().port+'/')
  await linked(q);await sleep(6000)
  lure.closeAllConnections();lure.close()
  say('another web page led there',{phone:await words(q),taps:await taps(q)})
  must(await words(q)==='Use this new Mac?','and the phone asks again')
  await nothing('still no picture for the stranger')
  await leave(phoneBrowser,q);await sleep(1000)
  const own=await m.eval('__t.frames'),next=await phone()
  await m.until(`__t.frames>${own+20}`,20000)
  await nothing('the next ordinary visit goes to the player\'s own Mac')
  must(await taps(next)===0,'without a tap')
  await leave(phoneBrowser,next)
  code=await newest()
  const yes=await phone('/phone.html#'+code)
  await yes.until(`document.querySelector('#status').textContent==='Use this new Mac?'`,20000)
  await yes.click('#start')
  await thief.until(...phase('live',30000))
  say('a new Mac that the player does want takes one tap')
 },
 // The phone goes on its stand first, and the Mac is far away.
 async stand(){
  await pairOnce()
  const p=await phone()
  await p.until('__t.held===1',8000)
  await sleep(33000)
  must(await p.eval(`__t.held===1&&__t.track.readyState==='ended'`),'after 33 s alone the camera rests but the screen stays lit')
  must(!await startShown(p),'and there is no button that would not help')
  await shot(p,'phone-alone')
  await p.eval('__t.skew=9*60e3');await sleep(1500)
  must(await p.eval('__t.held===1'),'still lit after nine minutes')
  const t=Date.now(),m=await mac()
  await m.until(...phase('live',30000))
  say('Mac opened at last: seconds to video',{seconds:+((Date.now()-t)/1000).toFixed(2),taps:await taps(p)})
  await leave(macBrowser,m)
  await p.until(`!document.querySelector('#picture').hidden`,10000)
  await p.eval('__t.skew+=11*60e3');await sleep(1500)
  must(await p.eval('__t.held===0'),'after more than ten idle minutes it may go dark')
 },
 // A round stands still. The Mac has to say what is really the matter.
 async reasons(){
  await pairOnce()
  let {m,p}=await playing()
  const stops=async(want,name)=>{
   await m.until(`document.body.dataset.mode==='lost'`,15000)
   await m.until(`(()=>{const c=document.querySelector('#calPhone');return c.offsetParent&&c.dataset.phase==='${want}'})()`,25000)
   await sleep(700);await shot(m,'mac-'+name)
   say(name,{mac:await card(m),phone:p&&await seen(p)})
  }
  const goesOn=()=>m.until(`['countdown','play'].includes(document.body.dataset.mode)`,30000)
  await leave(phoneBrowser,p);await permit('prompt')
  p=await phone();await stops('tap','needs a tap');await shot(p,'phone-needs-tap')
  await p.click('#start');await goesOn();await m.until(`document.body.dataset.mode==='play'`,20000)
  await leave(phoneBrowser,p);await permit('denied')
  p=await phone('/phone.html',{script:'__t.deny=true'});await stops('denied','camera blocked');await shot(p,'phone-blocked')
  must(!await startShown(p),'no button on the phone that cannot help')
  await p.eval('__t.deny=false');await allow();await goesOn()
  must(await taps(p)===0,'allowing it is enough, no tap needed')
  await m.until(`document.body.dataset.mode==='play'`,20000)
  const other=await mac()
  await other.until(...phase('live',30000));await stops('elsewhere','another tab has it')
  await leave(macBrowser,other)
  await m.click('#calPhone');await goesOn()
  say('one click brings it back')
 },
 async reasons2(){
  await pairOnce()
  let {m,p}=await playing()
  const stops=async(want,name)=>{
   await m.until(`(()=>{const c=document.querySelector('#calPhone');return c.offsetParent&&c.dataset.phase==='${want}'})()`,30000)
   await sleep(700);await shot(m,'mac-'+name)
   say(name,{mac:await card(m),phone:p&&await seen(p)})
  }
  const goesOn=()=>m.until(`['countdown','play'].includes(document.body.dataset.mode)`,30000)
  posts.forEach(s=>s.down())
  await p.eval(`__t.pcs.forEach(x=>x.close())`)
  await stops('offline','servers and line both gone');await shot(p,'phone-offline')
  posts.forEach(s=>s.up());await goesOn()
  await m.until(`document.body.dataset.mode==='play'`,20000)
  await leave(phoneBrowser,p);p=null
  await stops('waiting','phone page closed')
  await m.until(`!document.querySelector('#calPhone .pairCode').hidden`,8000);await sleep(400);await shot(m,'mac-phone page closed later')
  p=await phone('/phone.html',{apart:'192.168.77.9'})
  await stops('blocked','another Wi-Fi');await shot(p,'phone-other-wifi')
 },
 // No tab, no icon, or a phone or Mac that forgot everything.
 async lost(){
  await pairOnce()
  const m=await mac()
  await m.until(...phase('waiting'))
  must(!(await card(m)).code,'a phone on its way sees no code')
  let p=await phone(await read(m))
  await shot(m,'mac-waiting')
  await m.until(...phase('live',30000))
  must(await taps(p)===0,'the known phone scans the small code and films without a tap')
  await leave(phoneBrowser,p);await forget(phoneBrowser)
  p=await phone();await m.until(...phase('waiting'));const url=await read(m)
  say('the phone forgot everything',{phone:await words(p),mac:await card(m)});await shot(m,'mac-phone-forgot');await shot(p,'phone-forgot')
  await leave(phoneBrowser,p)
  p=await phone(url);await linked(p);await p.click('#start');await m.until(...phase('live',30000))
  say('one scan and one tap',{macClicks:await taps(m),phoneTaps:await taps(p)})
  await m.click('#setup .pairOther');await m.until(...phase('code'));await m.click('#setup .pairOther');await m.until(...phase('live'))
  await leave(macBrowser,m);await forget(macBrowser)
  const n=await mac();await n.until(...phase('code'));await sleep(6500)
  say('the Mac forgot everything',{phone:await words(p),mac:await card(n)})
  await shot(p,'phone-mac-forgot')
  await leave(phoneBrowser,p)
  p=await phone(await read(n));await p.until(`document.querySelector('#status').textContent==='Use this new Mac?'`,20000)
  await sleep(500);await shot(p,'phone-new-mac');await p.click('#start');await n.until(...phase('live',30000))
  say('one scan and one tap again')
 },
 // Locked, but the page goes on running: nothing on the phone needs a tap.
 async away(){
  await pairOnce()
  const {m,p}=await playing()
  await p.eval('__t.show(false)')
  await m.until(`document.body.dataset.mode==='lost'`,15000)
  await sleep(1000);await shot(m,'mac-phone-locked')
  const seen=[]
  for(let i=0;i<4;i++){seen.push(await card(m));await sleep(2000)}
  say('on the Mac while the phone is locked',{cards:[...new Set(seen.map(c=>c.phase+': '+c.words))]})
  must(seen.every(c=>c.phase==='waiting'),'the Mac asks for the phone, not for a button that is not there')
  await p.eval('__t.show(true)')
  await m.until(`['countdown','play'].includes(document.body.dataset.mode)`,30000)
  must(await taps(p)===0,'and the round goes on without a tap')
 },
 // Stop camera is meant, but not for ever.
 async stopped(){
  await pairOnce()
  const {m,p}=await visit('mac first',300)
  await p.click('#start')
  await m.until(...phase('tap'))
  await p.eval('__t.show(false)');await sleep(2500);await p.eval('__t.show(true)');await sleep(2500)
  must(await p.eval(`__t.track.readyState==='ended'`),'a short look at something else leaves the camera off')
  await leave(macBrowser,m)
  await p.eval('__t.show(false)');await sleep(800);await p.eval('__t.wall=20*3600e3;__t.show(true)')
  const n=await mac(),t=Date.now()
  await n.until(...phase('live',30000))
  say('the next evening, in the same tab',{seconds:+((Date.now()-t)/1000).toFixed(2),taps:await taps(p)-1,lit:await p.eval('__t.held')})
 },
 // The offer to keep the icon is there when all is well, and never in the way.
 async offer(){
  await pairOnce()
  const offer=`dispatchEvent(Object.assign(new Event('beforeinstallprompt'),{prompt(){__t.prompted=true}}))`,shown=x=>x.eval(`!!document.querySelector('#install').offsetParent`)
  let {m,p}=await visit('mac first',300)
  await p.eval(offer);await sleep(300)
  must(await shown(p),'offered while the phone films')
  await shot(p,'phone-offer')
  const second=await phone();await second.until(`document.querySelector('#picture').hidden`,30000)
  must(!await shown(p),'not on a tab that another one has replaced')
  await leave(phoneBrowser,p);p=second
  await p.eval(offer);await sleep(300)
  await permit('denied');await p.eval(`__t.deny=true;__t.show(false)`);await sleep(500);await p.eval('__t.show(true)')
  await p.until(`document.querySelector('#status').textContent==='Camera is blocked'`,15000)
  await shot(p,'phone-blocked')
  must(!await shown(p),'not while the camera is blocked')
  await p.eval('__t.deny=false');await allow()
  await m.until(...phase('live',30000));await sleep(300)
  must(await shown(p),'back when it films again')
  await m.click('#setup .pairOther');await m.until(...phase('code'))
  const url=await read(m),guest=await launch({profile:path.join(out,'other-phone-profile'),camera,extra,size:tall})
  guests.push(guest)
  await guest.send('Browser.setPermission',{permission:{name:'camera'},setting:'granted',origin:web.origin})
  const q=await guest.page(url,{name:'other phone',size:tall,script:watch()})
  await linked(q);await q.until(`!document.querySelector('#start').hidden`,20000);await q.click('#start')
  await p.until(`document.querySelector('#status').textContent==='Another phone took over'`,15000)
  await m.until(...phase('live',30000));await sleep(400)
  must(!await shown(p),'not on a phone that was replaced')
  const asks=async()=>{const said=await p.eval(`document.querySelector('#rates').textContent`),label=/“(.+)”/.exec(said)?.[1];return !!label&&(await card(m)).words.includes(label)}
  await shot(p,'phone-replaced');await shot(m,'mac-other-phone')
  must(await asks(),'it names the button that the Mac is really showing')
  await p.cmd('Page.reload');await p.until(`globalThis.__t&&document.querySelector('#status')?.textContent==='Another phone took over'`,15000)
  must(await asks(),'and still does after a reload')
 },
 // Somebody tries the code first and says nothing. Then the player comes.
 async visitor(){
  await allow()
  const m=await mac()
  await m.until(...phase('code'))
  const url=await read(m),guest=await launch({profile:path.join(out,'visitor-profile'),camera,extra,size:tall})
  guests.push(guest)
  const open=(at='/phone.html')=>guest.page(new URL(at,web.origin).href,{name:'visitor',size:tall,script:watch()}),stored=x=>x.eval(`JSON.parse(localStorage.getItem('southpaw.pair.phone'))`)
  let v=await open(url)
  await m.until(...phase('tap'));await sleep(800)
  const [his]=await stored(v)
  must(his.secret&&!his.ok&&his.secret!==url.split('#')[1],'the visitor holds a secret of his own, not trusted')
  await leave(guest,v)
  await m.until(...phase('code'))
  const next=await read(m)
  must(next!==url,'the Mac shows a new code')
  const p=await phone(next);await linked(p);await p.click('#start');await m.until(...phase('live',30000));await sleep(500)
  const [mine]=await stored(p),host=await m.eval(`JSON.parse(localStorage.getItem('southpaw.pair.screen'))`)
  must(mine.ok&&mine.secret===host.secret&&mine.secret!==his.secret&&!host.next,'the player\'s phone and the Mac share another one')
  v=await open()
  await v.until(`document.querySelector('#status').textContent==='That code was used'`,15000)
  await flowing(m)
  must((await m.eval('__t.phases')).filter(x=>x[0]==='live').length===1,'the visitor is turned away and the picture never stopped')
 },
 // The graphics process is lost now and then, for one after a sleep.
 async graphics(){
  const m=await mac()
  await m.until(...phase('code'))
  const before=await read(m)
  await macBrowser.send('Browser.crashGpuProcess').catch(()=>{})
  await sleep(2500)
  must(await read(m).catch(()=>null)===before,'the code can still be read after the graphics process was lost')
 },
 // The size of every screen, for looking at.
 async looks(){
  await allow()
  const sizes=[[1440,900,''],[1280,720,'-small'],[1920,1080,'-large'],[412,915,'-tall']]
  const every=async(m,name)=>{for(const [width,height,tag] of sizes){await m.cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(300);await shot(m,name+tag)}await m.cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})}
  await pairOnce()
  const m=await mac();await m.until(`!document.querySelector('#setup .pairCode').hidden`,15000);await sleep(400);await every(m,'mac-waiting')
  await m.click('#start');await sleep(500);await every(m,'mac-dialog');await m.click('dialog.pairUi>button')
  await m.click('#setup .pairOther');await m.until(...phase('code'));await sleep(400);await every(m,'mac-swap')
  await m.click('#setup .pairOther')
  const p=await phone();await m.until(...phase('live',30000));await sleep(400);await every(m,'mac-live')
  await permit('prompt');await p.cmd('Page.reload');await m.until(...phase('tap',20000));await sleep(400);await every(m,'mac-tap')
  for(const [width,height,tag] of [[412,915,''],[360,640,'-small'],[915,412,'-wide']]){await p.cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});await sleep(300);await shot(p,'phone-tap'+tag)}
 },
 async real(){
  const all=JSON.parse(more[0])
  servers=all
  // As many retired phones as the Mac ever remembers, so the longest sign-in is what gets tried.
  const word=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('')
  const gone=Array.from({length:20},()=>({listen:word(),speak:word(),note:'AAAA'}))
  await allow()
  const m=await mac(`if(!localStorage.getItem('southpaw.pair.screen'))localStorage.setItem('southpaw.pair.screen',${JSON.stringify(JSON.stringify({gone}))})`)
  await m.until(...phase('code'))
  const url=await read(m),p=await phone(url)
  await linked(p)
  await p.click('#start');await m.until(...phase('live',30000))
  say('first pairing over the real servers',{seconds:+((await m.eval(`__t.phases.find(x=>x[0]==='linked')[1]`)-await p.eval('performance.timeOrigin'))/1000).toFixed(2)})
  await sleep(1000);await leave(phoneBrowser,p);await leave(macBrowser,m);await allow()
  for(const only of [all,...all.map(s=>[s])]){
   servers=only
   const name=only.length>1?'all three':new URL(only[0]).hostname
   try{
    const {m,p,row}=await visit('mac first',500)
    say(name,row)
    await leave(phoneBrowser,p);await leave(macBrowser,m)
   }catch(e){say(name,{failed:e.message.slice(0,120)})}
   await sleep(500)
  }
 }
}
let failed
try{await scenarios[scenario]()}catch(e){failed=e;report.error=String(e.stack||e);say('FAILED '+e.message)
 for(const p of pages)try{await shot(p,'failed-'+p.name);say(p.name,{log:p.log.slice(-8),phases:await p.eval('__t.phases'),status:await p.eval(`document.querySelector('#status')?.textContent`)})}catch{}}
finally{
 for(const b of [macBrowser,phoneBrowser,...guests])await b.close()
 web.close()
 if(real)posts.forEach(p=>p.joined.length=0)
 const wire=posts.map(p=>Buffer.concat(p.wire).toString('latin1')).join('\n'),joined=posts.flatMap(p=>p.joined)
 report.servers={connections:joined.length,notes:posts.map(p=>p.traffic.length),largest:Math.max(0,...posts.flatMap(p=>p.traffic.map(t=>t.bytes.length))),
  origins:[...new Set(joined.map(j=>j.headers.origin))],headers:[...new Set(joined.flatMap(j=>Object.keys(j.headers)))],
  readable:['southpaw','phone','127.0.0.1','pixel','http:','candidate','192.168','"type"'].filter(w=>wire.toLowerCase().includes(w))}
 say('servers saw',report.servers)
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,1))
 await Promise.all(posts.map(p=>p.close()))
}
process.exit(failed?1:0)
