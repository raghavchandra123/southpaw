import {scored} from './judging.js?v=60'

// Keep a round summary in the career. Per-shot paths and camera data
// belong exclusively to the local recordings library.
export const sourceNames={pixel:'Pixel link',mac:'Device camera',keys:'Keyboard'}
const hands=['left','right']
const causes={
 sequence:['Repeated combination','Change the order or delay the second punch.'],
 target:['Same target','Switch between head and body when the guard moves.'],
 rhythm:['Repeated rhythm','Pause for a beat before you go again.'],
 lowSupport:['Little shoulder movement tracked','Keep your shoulders and waist in view. Reset at your cheek between shots.'],
 sameHand:['Same hand repeatedly','Try leading with the other hand. Keep your waist in view.']
}
const add=(map,k,n=1)=>{map[k]=(map[k]||0)+n}
export function roundForm(s,input,log=[]){
 if(!Object.hasOwn(sourceNames,input))return
 const braces={}
 for(const p of s.clean)if(p.braced&&Object.hasOwn(causes,p.braceReason))add(braces,p.braceReason)
 const form={input,braces}
 if(!scored(s)||input==='keys')return form
 // Each frequency table is per hand. Group estimated extension in 10 ms
 // bins, and projected pace in tenths of a shoulder width per second.
 // Exclude partial paths, low-confidence classifications and stale results.
 const seen=new Set()
 for(const p of log){
  if(p.reason||p.motion!=='straight'||!hands.includes(p.hand)||
     !Number.isSafeInteger(p.number)||p.number<1||p.number>s.thrown||seen.has(p.number))continue
  const t=Math.round(p.estimatedOutMs/10)
  if(!Number.isFinite(p.estimatedOutMs)||t<1||t>100)continue
  seen.add(p.number)
  const h=form[p.hand]??={time:{},pace:{}}
  add(h.time,t)
  const v=Math.round(p.visibleSpeed*10)
  if(p.visibleMethod==='endpoints'&&Number.isFinite(p.visibleSpeed)&&v>=0&&v<=1000)add(h.pace,v)
 }
 return form
}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
function entries(map,accept){
 if(!object(map))return -1
 let sum=0
 for(const [key,count] of Object.entries(map)){
  if(!accept(key)||!Number.isSafeInteger(count)||count<=0)return -1
  sum+=count
 }
 return sum
}
const bin=k=>/^(0|[1-9]\d{0,3})$/.test(k)
export function validForm(r){
 if(!Object.hasOwn(r,'form'))return true
 const f=r.form
 if(!object(f)||!Object.hasOwn(sourceNames,f.input)||typeof f.input!=='string'||
    Object.keys(f).some(k=>!['input','braces',...hands].includes(k)))return false
 const b=entries(f.braces,k=>Object.hasOwn(causes,k))
 if(b<0||b>r.braced)return false
 let n=0
 for(const hand of hands)if(Object.hasOwn(f,hand)){
  const h=f[hand]
  if(!object(h)||!scored(r)||f.input==='keys'||Object.keys(h).length!==2)return false
  const time=entries(h.time,k=>bin(k)&&k>=1&&k<=100)
  const pace=entries(h.pace,k=>bin(k)&&k<=1000)
  if(time<=0||pace<0||pace>time)return false
  n+=time
 }
 return n<=r.timed&&n<=r.thrown
}

// Do not infer the cause of a historic hit from the next few punches.
// Only show a specific training cue when it has more than one example.
export function braceNote(list){
 const mix={}
 let total=0
 for(const r of list){
  total+=r.braced||0
  for(const [k,n] of Object.entries(r.form?.braces||{}))if(Object.hasOwn(causes,k))add(mix,k,n)
 }
 const [key,n]=Object.entries(mix).sort((a,b)=>b[1]-a[1])[0]||[]
 if(!key||n<2)return ''
 const [title,advice]=causes[key]
 return title+' on '+n+' of '+total+' braced hits. '+advice
}

// Pool counts before computing the median. No per-round weighting of
// a one-shot round as if it were a hundred-shot round.
function distribution(list,hand,key){
 const bins={}
 let count=0
 for(const r of list)for(const [x,n] of Object.entries(r.form[hand]?.[key]||{})){
  add(bins,x,n);count+=n
 }
 if(count<3)return {count,value:null}
 let i=0,x=null
 // Integer object keys are enumerated in numeric order.
 for(const [k,n] of Object.entries(bins)){
  i+=n
  if(i*2>=count&&x===null)x=Number(k)
  if(i*2>count)return {count,value:Math.round((x+Number(k))/2)}
 }
}
function stats(list){
 const s={rounds:list.length}
 for(const k of ['clean','thrown','guarded','attacks','braced','landed','head','chest','body','counters','ms','timed']){
  s[k]=list.reduce((n,r)=>n+r[k],0)
 }
 for(const hand of hands)s[hand]={time:distribution(list,hand,'time'),pace:distribution(list,hand,'pace')}
 s.tip=braceNote(list)
 return s
}
export function formGroups(reports){
 const sets=new Map()
 for(let i=reports.length-1;i>=0;i--){
  const r=reports[i]
  if(!r.form||!r.level||!scored(r))continue
  const key=r.level+'/'+r.form.input
  if(!sets.has(key))sets.set(key,{level:r.level,input:r.form.input,list:[]})
  const group=sets.get(key)
  if(group.list.length<10)group.list.push(r)
 }
 return Array.from(sets.values(),({input,level,list})=>({
  input,level,latest:stats(list.slice(0,5)),previous:list.length===10?stats(list.slice(5)):null,needed:10-list.length
 }))
}
