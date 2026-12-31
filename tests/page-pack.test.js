import test from 'node:test'
import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import {squeeze,openPage} from '../page-pack.js'
import {shareRemote,fullJournal} from '../remote-journal.js'
import {jsonWriter,eventPages} from '../tracking-pages.js'
import {TrackingRescue} from '../tracking-rescue.js'

const packPage=async({events,...rest})=>({events,packed:await squeeze(rest)})
let seed=7
const digits=n=>{seed=(seed*48271)%2147483647;return Math.round((seed/2147483647*2-1)*n*1e4)/1e4}
function makePage(k,count=48){
 const page={frames:[],events:[{type:'punch',number:k+1,contact:{geometry:[k,.25]}}],journal:[]}
 for(let i=k*count;i<(k+1)*count;i++){
  const packet={type:'frame',seq:i,streamId:88,pathId:'loop',pipeline:'webrtc-mac',t:i*16.7,mediaMs:i*16.6,light:null,
   p:Array.from({length:33},()=>[digits(1),digits(1),digits(1),.9998]),world:Array.from({length:33},()=>[digits(1),digits(1),digits(1)])}
  const at=i*16.7+31.200000000186265
  page.journal.push({kind:'remotePose',at,packet})
  page.frames.push({...structuredClone(packet),callbackMs:packet.t,at,detector:{ready:true,note:'Größe “ok” 🥊'},loggedAtMs:at/3})
  shareRemote(page)
  page.journal.push({kind:'frame',at,frameIndex:i,packetT:packet.t})
 }
 return page
}
const meta={id:'blue',startedAt:'before',finishedAt:'now',frameCount:240,summary:{score:120}}
async function exported(pages){
 const writer=jsonWriter(meta,[{bytes:5}],fullJournal)
 for(const page of pages)writer.add(await openPage(page))
 return writer.finish().text()
}

test('a saved page is far smaller and opens as exactly the page it was',async()=>{
 const page=makePage(0),before=JSON.stringify(page),stored=await packPage(page)
 assert.equal(JSON.stringify(page),before)
 assert.ok(stored.packed instanceof Uint8Array)
 assert.ok(stored.packed.length<before.length/3,stored.packed.length+' of '+before.length)
 assert.deepEqual(await openPage(structuredClone(stored)),JSON.parse(before))
})
test('poses that do not fit the short form are kept as they came',async()=>{
 const page=makePage(0,10),f=page.frames
 f[0].p=null
 f[1].world=f[1].world.slice(1)
 f[2].p[4][1]=.12345678901
 f[3].p[0][0]=3.2768;f[3].world[32][2]=-3.2767
 f[4].world[7]=[1,2]
 f[5].p[9][2]=-3.2766;f[5].p[9][3]=3.2766
 f[6].p[2][2]=null
 delete f[7].p
 f[8].world[1][1]=-0
 const before=JSON.stringify(page)
 assert.ok(isDeepStrictEqual(await openPage(await packPage(page)),JSON.parse(before)))
 assert.equal(JSON.stringify(page),before)
 const quiet={frames:[],events:[],journal:[{kind:'settings',settings:{seconds:120}}]}
 assert.deepEqual(await openPage(await packPage(quiet)),quiet)
})
test('a round with pages from older versions exports the same file',async()=>{
 const pages=Array.from({length:5},(_,k)=>makePage(k))
 pages.at(-1).landed=[{hand:'left'}]
 const mixed=[]
 for(const [k,page] of pages.entries())mixed.push(k%2?page:structuredClone(await packPage(page)))
 const text=await exported(mixed)
 assert.equal(text,await exported(pages))
 const round=JSON.parse(text)
 assert.equal(round.frames.length,240)
 assert.deepEqual(round.summary.clean,[{hand:'left'}])
 assert.deepEqual(round.journal.filter(e=>e.kind==='remotePose').map(e=>e.packet.p),round.frames.map(f=>f.p))
})
test('punch reviews read events without opening the poses',async()=>{
 const rows=[await packPage(makePage(0)),makePage(1)],request={}
 const read=eventPages({openCursor:()=>request,transaction:{abort(){throw Error('aborted')}}})
 const step=()=>{const value=rows.shift();request.result=value&&{value,continue:step};request.onsuccess()}
 step()
 assert.deepEqual(read().flatMap(p=>p.events).map(e=>e.number),[1,2])
})
test('a round that could not be stored is still handed back whole',async()=>{
 const shelf=new TrackingRescue(),pages=[makePage(0),makePage(1)],text=await exported(pages)
 shelf.keep(meta,[await packPage(pages[0]),pages[1]],[{bytes:5}])
 assert.equal(await (await shelf.blob('blue')).text(),text)
})
async function packer(name,Worker){
 const heard={},was={addEventListener:globalThis.addEventListener,Worker:globalThis.Worker}
 Object.assign(globalThis,{Worker,addEventListener:(type,f)=>{heard[type]=f}})
 const {packPage}=await import('../page-packer.js?'+name)
 return {packPage,heard,back(){Object.assign(globalThis,was)}}
}
class Near{
 postMessage({id,rest}){squeeze(structuredClone(rest)).then(packed=>this.onmessage({data:{id,packed}}))}
 terminate(){this.gone=true}
}
test('closing the tab hands the last poses over at once instead of packing them',async()=>{
 const {packPage,heard,back}=await packer('closing',Near)
 const page=makePage(0),waiting=packPage(page)
 heard.pagehide()
 assert.equal(await waiting,page)
 assert.equal(await packPage(page),page)
 heard.pageshow()
 const stored=await packPage(page);back()
 assert.equal(stored.events,page.events)
 assert.deepEqual(await openPage(stored),JSON.parse(JSON.stringify(page)))
})
test('a packing worker that fails costs space, never poses',async()=>{
 const warn=console.warn,said=[];console.warn=s=>said.push(s)
 for(const [name,post] of [['refuses',w=>w.onmessage({data:{id:1,problem:'no'}})],['missing',w=>w.onerror({message:'404'})]]){
  const {packPage,back}=await packer(name,class extends Near{postMessage(){queueMicrotask(()=>post(this))}})
  const page=makePage(0)
  assert.equal(await packPage(page),page);assert.equal(await packPage(page),page);back()
 }
 console.warn=warn
 assert.equal(said.length,2)
})
