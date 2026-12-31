import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync,statSync} from 'node:fs'
import {resolve,relative,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {cast,places} from '../career/script/page.js'
import {cutaway,setting} from '../career/cuts.js'
import {nights} from '../career/calendar.js'
import {selection} from '../career/sound.js'

const root=fileURLToPath(new URL('../',import.meta.url))
function linked(base,href){
 const name=relative(root,resolve(dirname(base),href.split(/[?#]/)[0]))
 assert(!name.startsWith('..'),name+' escapes the deployed site')
 assert(statSync(resolve(root,name)).size>0,name)
 return name
}

test('linked HTML, style sheets, worker and script modules stay under the project path',()=>{
 const versions=new Map()
 for(const dir of ['','career','career/script','timing']){
  for(const file of readdirSync(resolve(root,dir))){
   if(!/\.(html|js|css)$/.test(file)||file==='qr-tools.js')continue
   const base=resolve(root,dir,file)
   const text=readFileSync(base,'utf8')
   for(const [,href] of text.matchAll(/["'](\.{1,2}\/[^'"\s]{1,160}\.(?:js|css|html|task|wasm|svg|mp3|webp|webmanifest)(?:\?[\w=-]+)?)["']/g)){
    const name=linked(base,href)
    if(!name.endsWith('.js'))continue
    const version=href.split('?')[1]||''
    if(versions.has(name))assert.equal(versions.get(name),version,'Conflicting module identity for '+name)
    versions.set(name,version)
   }
  }
 }
 for(const name of ['arena.js','browser-fights.js','career/director.js','review-round.js','vendor/vision_bundle.js'])assert(versions.has(name))
 for(const v of ['','nosimd_'])for(const ext of ['wasm','js'])linked(resolve(root,'index.html'),'vendor/wasm/vision_wasm_'+v+'internal.'+ext)
})

test('the phone page can be kept as an icon that opens straight into the remembered pairing',()=>{
 const m=JSON.parse(readFileSync(resolve(root,'phone.webmanifest'),'utf8'))
 assert.equal(linked(resolve(root,'phone.webmanifest'),m.start_url),'phone.html')
 assert.equal(/[?#]/.test(m.start_url+m.scope+m.id),false)
 assert(['fullscreen','standalone'].includes(m.display))
 for(const icon of m.icons){
  const data=readFileSync(resolve(root,linked(resolve(root,'phone.webmanifest'),icon.src)))
  assert.equal(data.subarray(1,4).toString(),'PNG')
  assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),icon.sizes)
 }
 assert(m.icons.some(i=>i.purpose==='maskable'))
})

test('camera-free story art and music are local and every composition can be selected',()=>{
 const art=new Set(['cover'])
 const tracks=new Set(['stands'])
 const add=tuple=>{
  if(!tuple)return
  const [src,k]=tuple
  assert(Number.isInteger(k)&&k>=0&&k<4)
  art.add(src)
 }
 for(const [,k] of Object.values(cast)){
  if(k>=0)art.add('cast-'+['a','b','c'][Math.floor(k/4)])
  if(k>=0&&k<=7)art.add('cast-'+(k<4?'d':'e'))
 }
 for(const e of nights)for(let round=0;round<=e.total;round++){
  const s={episode:e.n-1,round,flags:{}}
  for(const key of Object.keys(places)){
   add(setting(s,key));add(cutaway(s,key))
  }
  for(const stage of ['scene','play','closing','epilogue'])tracks.add(selection(s,stage))
 }
 for(const [folder,files,ext] of [['art',art,'webp'],['score',tracks,'mp3']]){
  for(const name of files){
   const data=readFileSync(resolve(root,folder,name+'.'+ext))
   assert(data.length>10000)
   if(ext==='webp')assert.equal(data.subarray(8,12).toString(),'WEBP')
  }
  assert.deepEqual(readdirSync(resolve(root,folder)).filter(f=>f.endsWith('.'+ext)).sort(),[...files].map(f=>f+'.'+ext).sort())
 }
})
