import {nights,card,category,opponentId,roundSpec,finalCard} from './calendar.js?v=60'
import {fighters} from '../fighters.js?v=60'
import {stations} from './round.js?v=60'
import {validForm} from './form.js?v=60'
import {roundPoints} from './judging.js?v=60'
import {work} from './camp.js?v=60'
import {skillMarks,awards,progress} from './honours.js?v=60'
export {skillMarks} from './honours.js?v=60'

export const gloves=[
 ['rust','Oxide',0],['blue','Royal',180],['ink','Midnight',390],['jade','South Bank',680],
 ['white','Chalk',840],['rose','Raspberry',1200],['violet','Smoke',1700],['gold','Gilt',2600]
]
export const timers=[60,90,120,150,180],breaks=[30,45,60,90,120]
export const levels=['story','amateur','club','pro']
export const divisionNames={amateur:'Amateur',underground:'Underground',pro:'Professional',exhibition:'Exhibition',camp:'Camp'}
const lanes=['amateur','underground','pro','exhibition']
const own=(o,k)=>Object.hasOwn(o,k)
export function fresh(seed=Date.now(),id=crypto.randomUUID()){
 return {version:1,seed:seed>>>0,id,revision:0,episode:0,round:0,phase:'scene',
  seconds:120,rest:60,difficulty:'story',automatic:true,slotName:'',cash:220,kit:'rust',locker:['rust'],
  history:[],reports:[],journal:[],choices:[],flags:{},trust:{r:0,j:0,f:0,l:0,v:0,a:0,m:0},
  record:Object.fromEntries(lanes.map(k=>[k,{w:0,l:0,d:0}])),rank:100,champion:false,
  reputation:0,milestones:[],stamp:null}
}
export const playTime=s=>s.reports.reduce((n,r)=>n+r.ms,0)
export const currentRounds=s=>s.round?s.reports.slice(-s.round):[]
export const ending=s=>!card(s)||s.round===card(s).total
export const belt=s=>s.episode===39&&finalCard(s).title
export function scorecard(s){
 let us=0,them=0,success=0,played=0,rounds=0
 for(const r of currentRounds(s)){
  if(r.kind!=='fight'){played++;success+=+r.won;continue}
  rounds++
  const [a,b]=roundPoints(r)
  us+=a;them+=b
 }
 const e=card(s)
 const stopped=ending(s)&&currentRounds(s).at(-1)?.reason==='knockout'
 const result=e?.fights?(stopped||us>them?'win':us<them?'loss':'draw'):success>=Math.ceil(played*.5)?'win':'loss'
 return {us,them,rounds,success,played,result}
}
// The closing scene can be resumed after changing the setting. Grade only
// the rounds actually boxed. Warm-ups never affect a contest. A mixed
// or partially unrecorded card still counts on the record but has no
// single level, so Adaptive does not use it for a move.
function recordedLevel(reports,contest){
 const rows=contest?reports.filter(r=>r.kind==='fight'):reports
 const known=new Set(rows.map(r=>r.level).filter(Boolean))
 if(known.size>1)return {mixed:true}
 if(known.size===1&&rows.every(r=>r.level))return {level:rows[0].level}
 return {}
}
export function preview(s){
 const e=card(s)
 if(!e)return null
 const {result,us,them,success,played}=scorecard(s)
 const lane=category(s)
 const vs=e.fights?opponentId(s):null
 const night=e.n
 let purse=lane==='exhibition'?0:e.purse
 if(lane==='pro'&&s.flags.deal==='solo'&&s.history.filter(h=>h.lane==='pro').length<6)purse=Math.round(purse*.88)
 purse=Math.round(purse*(result==='win'?1:result==='draw'?.85:.7))
 if(night===18)purse=Math.max(0,purse-400)
 return {night,vs,lane,result,us,them,success,played,purse,...recordedLevel(currentRounds(s),e.fights)}
}
export function outcome(s){
 if(!card(s))return s.history.at(-1)
 return preview(s)
}
// Only archive the rendered route. Re-running a script after the purse,
// relationships or match record change could tell a different story.
export function rememberPage(s,where,lines,answerAt=null){
 if(s.phase!=='scene'||!card(s)||!lines?.length)return
 const pages=s.journal??=[]
 const {episode,round}=s
 const past=pages.at(-1)
 if(past&&past.episode===episode&&past.round===round)return
 pages.push({episode,round,where,answerAt,lines:lines.map(({who,text})=>[who,text])})
}
export function resolveChoice(s,question,side){
 if(s.phase!=='scene'||!question||own(s.flags,question.id)||![0,1].includes(side))throw Error('Decision unavailable')
 const pick=question.options[side]
 if(!pick||pick.cost>s.cash)throw Error('Decision unavailable')
 s.flags[question.id]=pick.value
 const change=pick.effects||{}
 for(const k in s.trust)if(own(change,k))s.trust[k]+=change[k]
 s.reputation+=change.rep||0
 s.cash+=(change.cash||0)-(pick.cost||0)
 s.choices.push({episode:s.episode,round:s.round,id:question.id,side,label:pick.label,value:pick.value})
 return pick
}
export function purchase(s,id){
 const item=gloves.find(g=>g[0]===id)
 if(!item){
  if(!awards.some(a=>a[0]===id)||!s.locker.includes(id))return false
  s.kit=id;return true
 }
 if(!s.locker.includes(id)){
  if(s.cash<item[2])return false
  s.cash-=item[2];s.locker.push(id)
 }
 s.kit=id
 return true
}
export function begin(s){
 if(!roundSpec(s)||s.phase!=='scene')throw Error('No round scheduled here')
 s.phase='round'
}
export function settle(s,r){
 const next=roundSpec(s)
 if(s.phase!=='round'||!next||r.kind!==next.kind||next.rival!==r.vs||!['bell','stopped','knockout'].includes(r.reason))throw Error('Unexpected round')
 s.reports.push(r)
 s.round++
 s.phase='scene'
 for(const mark of skillMarks(r))if(!s.milestones.includes(mark))s.milestones.push(mark)
}
export function closeNight(s){
 const e=card(s)
 if(!e||!ending(s)||s.phase!=='scene'||s.history.length!==s.episode)throw Error('Session incomplete')
 const record=preview(s)
 const {lane,result,purse}=record
 if(lane!=='camp'){
  const rank=s.rank
  const win=result==='win',draw=result==='draw'
  s.record[lane][win?'w':draw?'d':'l']++
  if(lane==='pro'){
   s.rank=win?Math.max(2,Math.round(rank*.73)):Math.min(100,rank+(draw?0:4))
   if(belt(s)&&win){s.champion=true;s.rank=1}
  }
  s.reputation+=win?2:draw?1:0
 }
 s.cash+=purse
 s.history.push({...record,rank:s.rank})
 s.episode++
 for(const a of progress(s).gear)if(a.ready&&!s.locker.includes(a.id))s.locker.push(a.id)
 s.round=0
 s.phase=card(s)?'scene':'complete'
 return s.history.at(-1)
}
export function stats(s){
 const list=s.reports
 const sum=key=>list.reduce((n,r)=>n+(r[key]||0),0)
 const total=sum('thrown'),def=sum('attacks'),clean=sum('clean'),times=list.filter(x=>Number.isFinite(x.extension))
 const stored=times.map(r=>r.extension).sort((a,b)=>a-b)
 const pct=(a,b)=>b?Math.round(100*a/b)+'%':'n/a'
 return {accuracy:pct(sum('landed'),total),defence:pct(sum('guarded'),def),clean,
  counters:sum('counters'),head:sum('head'),chest:sum('chest'),body:sum('body'),
  rounds:list.length,thrown:total,kicks:sum('kicks'),extension:times.length?'~'+Math.round(stored[Math.floor(stored.length/2)])+' ms':'n/a'}
}

const validInt=(n,max=1e8)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const validLevel=r=>!own(r,'level')||levels.includes(r.level)&&r.level!=='story'
const validPage=(p,s,index,list)=>{
 const prev=list[index-1]
 return plain(p)&&validInt(p.episode,39)&&validInt(p.round,nights[p.episode].total)&&
   (p.episode<s.episode||p.episode===s.episode&&p.round<=s.round)&&validId(p.where)&&
   (!prev||prev.episode<p.episode||prev.episode===p.episode&&prev.round<p.round)&&
   Array.isArray(p.lines)&&p.lines.length>0&&p.lines.length<=40&&
   (p.answerAt===null||validInt(p.answerAt,p.lines.length))&&
   p.lines.every(l=>Array.isArray(l)&&l.length===2&&validId(l[0])&&typeof l[1]==='string'&&l[1].length<=1000)
}
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o)
const validId=k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/.test(k)&&!own(Object.prototype,k)
// A backup is data, never code. No URLs, templates or HTML come from a
// save. A malformed slot must not break play in the other slots.
export function validSave(s){
 try{
  if(!plain(s)||s.version!==1||typeof s.id!=='string'||!s.id||s.id.length>96||
    !validInt(s.seed,4294967295)||!validInt(s.revision)||!validInt(s.episode,nights.length)||
    !validInt(s.round,12)||!Array.isArray(s.history)||s.history.length!==s.episode||
    !Array.isArray(s.reports)||!Array.isArray(s.choices)||!plain(s.flags)||!plain(s.trust)||
    !plain(s.record)||!validInt(s.cash)||!validInt(s.rank,100)||!s.rank||!Number.isSafeInteger(s.reputation)||
    !timers.includes(s.seconds)||!breaks.includes(s.rest)||!levels.includes(s.difficulty)||
    typeof s.automatic!=='boolean'||typeof s.champion!=='boolean'||
    !Array.isArray(s.locker)||!s.locker.every(k=>gloves.some(g=>g[0]===k)||awards.some(g=>g[0]===k))||!s.locker.includes(s.kit)||
    !Array.isArray(s.milestones)||!s.milestones.every(k=>typeof k==='string'&&k.length<40))return false
  const e=card(s)
  if(e?s.round>e.total||!['scene','round'].includes(s.phase)||s.phase==='round'&&ending(s):s.phase!=='complete'||s.round!==0)return false
  if(s.reports.length!==nights.slice(0,s.episode).reduce((n,k)=>n+k.total,0)+s.round)return false
  if(Object.keys(s.record).length!==lanes.length||!lanes.every(k=>plain(s.record[k])&&['w','l','d'].every(v=>validInt(s.record[k][v],40))))return false
  if(s.journal!==undefined&&(!Array.isArray(s.journal)||s.journal.length>440||!s.journal.every((p,i)=>validPage(p,s,i,s.journal))))return false
  if(Object.keys(s.trust).length!==7||![...'rjflvam'].every(k=>Number.isSafeInteger(s.trust[k])&&Math.abs(s.trust[k])<1000))return false
  if(!s.choices.every(c=>plain(c)&&validId(c.id)&&validId(c.value)&&s.flags[c.id]===c.value&&[0,1].includes(c.side)&&
    validInt(c.episode,39)&&validInt(c.round,nights[c.episode].total)&&(c.episode<s.episode||c.episode===s.episode&&c.round<=s.round)&&typeof c.label==='string'&&c.label.length<256)||
    new Set(s.choices.map(c=>c.id)).size!==s.choices.length||Object.keys(s.flags).length!==s.choices.length||!Object.keys(s.flags).every(validId))return false
  if(!s.history.every((r,k)=>r.night===k+1&&validLevel(r)&&
     (!own(r,'mixed')||r.mixed===true&&!own(r,'level'))&&['loss','draw','win'].includes(r.result)&&
     (r.lane==='camp'&&r.vs===null||lanes.includes(r.lane)&&own(fighters,r.vs))&&
     ['us','them','success','played','purse','rank'].every(a=>validInt(r[a]))))return false
  return s.reports.every(r=>plain(r)&&validLevel(r)&&validForm(r)&&own(stations,r.kind)&&own(fighters,r.vs)&&typeof r.won==='boolean'&&
   ['bell','stopped','knockout'].includes(r.reason)&&['clean','left','right','head','chest','body','braced','touches',
     'landed','blocked','miss','thrown','counters','guarded','evades','attacks','taken','combo','breaks','interrupted',
     'dropsFor','dropsAgainst','lowGas','ms','timed','points','goal','value'].every(k=>validInt(r[k]))&&
     (r.focus==null||typeof r.focus==='string'&&own(work,r.focus))&&
     (r.pad==null||plain(r.pad)&&['pads','pair','ladder'].includes(r.kind)&&
      typeof r.pad.qualified==='boolean'&&validInt(r.pad.rate,100)&&validInt(r.pad.minimum,100)&&
      validInt(r.pad.high)&&validInt(r.pad.low)&&[1,2].includes(r.pad.needed))&&
     ['judgeYou','judgeThem','minimum','needMoves','moves','worked'].every(k=>!own(r,k)||validInt(r[k]))&&
     (r.extension===null||Number.isFinite(r.extension)&&r.extension>=0)&&
     [null,'left','right','shell','counter','high'].includes(r.memory))
 }catch{return false}
}

const prefix='southpaw.career.1.'
const key=i=>prefix+String(i)
const busy='This save changed in another tab. Export a backup here to keep both.'
const blocked='Storage unavailable. Export a backup before leaving.'
export class Careers{
 constructor(storage,checkRoute=()=>true){
  this.storage=storage
  this.checkRoute=checkRoute
  this.cache=new Map()
  this.warnings=new Map()
  // Check the last value actually seen. Revision alone is ambiguous if
  // another window cleared a slot and started a different save in it.
  this.seen=new Map()
 }
 warning(i){return this.warnings.get(i)||''}
 conflict(i){return this.warnings.get(i)===busy}
 check(i){
  if(!this.seen.has(i))return
  try{
   if((this.storage.getItem(key(i))??null)!==this.seen.get(i))this.warnings.set(i,busy)
  }catch{this.warnings.set(i,blocked)}
 }
 reload(i){
  this.seen.delete(i);this.cache.delete(i);this.warnings.delete(i)
  return this.read(i)
 }
 read(i){
  if(this.cache.has(i))return this.cache.get(i)
  let raw
  try{raw=this.storage.getItem(key(i))??null}
  catch{this.warnings.set(i,blocked);return null}
  this.seen.set(i,raw)
  if(raw===null)return null
  try{
   const s=JSON.parse(raw)
   if(validSave(s)&&this.checkRoute(s)){this.cache.set(i,s);this.warnings.delete(i);return s}
  }catch{}
  this.warnings.set(i,'This save could not be read. Switch slot or load a backup.')
  this.cache.set(i,false)
  return false
 }
 write(i,s){
  if(!validSave(s))throw Error('Invalid campaign state')
  try{
   const raw=this.storage.getItem(key(i))??null
   if(raw!==(this.seen.get(i)??null)||raw!==null&&this.cache.get(i)!==s){
    this.warnings.set(i,busy);this.cache.set(i,s);return false
   }
   const data={...s,revision:s.revision+1,stamp:Date.now()}
   const json=JSON.stringify(data)
   this.storage.setItem(key(i),json)
   this.seen.set(i,json)
   Object.assign(s,data)
   this.warnings.delete(i)
   this.cache.set(i,s)
   return true
  }catch{
   this.cache.set(i,s)
   this.warnings.set(i,blocked)
   return false
  }
 }
 remove(i){
  try{
   if(!this.seen.has(i)||(this.storage.getItem(key(i))??null)!==this.seen.get(i)){
    this.warnings.set(i,busy);return false
   }
   this.storage.removeItem(key(i))
  }catch{this.warnings.set(i,blocked);return false}
  this.seen.delete(i);this.cache.delete(i);this.warnings.delete(i)
  return true
 }
 import(text,i){
  if(text.length>1500000||this.read(i)!==null)return false
  let s
  try{s=JSON.parse(text)}catch{return false}
  if(!validSave(s)||!this.checkRoute(s))return false
  s.id=crypto.randomUUID();s.revision=0
  if(this.write(i,s))return true
  // A failed restore must leave the empty slot or the other tab's data
  // as it was. The player still has their original backup file.
  this.cache.delete(i)
  return false
 }
}
