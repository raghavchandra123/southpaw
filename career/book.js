import {braceNote,sourceNames} from './form.js?v=60'
import {showForm} from './form-view.js?v=60'
import {ruling,roundPoints,scored,movesLine} from './judging.js?v=60'
import {setting} from './cuts.js?v=60'
import {validRoute} from './script/index.js?v=60'
import {padProgress} from './pads.js?v=60'
import {work} from './camp.js?v=60'
import {progress,skills} from './honours.js?v=60'
import {trustNames,standing} from './ties.js?v=60'
import {Careers,fresh,purchase,gloves,stats,timers,breaks,playTime,currentRounds,preview,scorecard,ending,divisionNames} from './career.js?v=60'
import {acts,card,nights,nextName,roundSpec,levelOf,levelNames,roomName,finalCard,category,opponentId} from './calendar.js?v=60'
import {opponent,palettes} from '../fighters.js?v=60'
import {voiceAvailable} from './sound.js?v=60'
import {cornerAdvice} from './interval.js?v=60'
import {cast,places} from './script/page.js?v=60'
import {nightStars} from '../star-strip.js?v=60'
export const $=id=>document.getElementById(id)
export const put=(id,text)=>{if($(id).textContent!==String(text))$(id).textContent=text}
export const money=sum=>'£'+sum.toLocaleString('en-GB')
const km=s=>s.record.pro
export function duration(seconds){
 const min=Math.floor(seconds/60),sec=seconds%60
 return min?(min+'m'+(sec?' '+sec+'s':'')):sec+'s'
}
const pretty=ms=>ms>=3600000?Math.floor(ms/3600000)+'h '+Math.floor(ms/60000)%60+'m':duration(Math.floor(ms/1000))
export function lineTag(s,r){
 const e=card(s)
 return e.n===40?finalCard(s).label:r.kind==='fight'?'Fight '+(s.round-e.work.length+1)+' / '+e.fights:nextName(s)
}
export function node(tag,name='',cls=''){
 const e=document.createElement(tag)
 if(name)e.textContent=name
 if(cls)e.className=cls
 return e
}
const btn=(label,fn)=>{const b=node('button',label);b.onclick=fn;return b}
export function grid(id,items){
 $(id).replaceChildren(...items.map(([value,label])=>{
  const cell=node('div')
  cell.append(node('b',String(value)),node('span',label))
  return cell
 }))
}
const timeFor=(s,k=card(s))=>{
 if(!k)return 0
 const rounds=k.total-s.round
 return (s.seconds+3)*rounds+s.rest*Math.max(0,rounds-1+(s.round&&s.phase==='scene'?1:0))
}
const rounded=s=>Math.round(s/60)+' min'
const progressPercent=s=>s.phase==='complete'?100:Math.min(99,s.reports.length/4)
const levelLabel=r=>r.mixed?'Mixed':r.level?levelNames[r.level]:'Level unrecorded'
const title=s=>s.episode===40?'Complete':'Session '+(s.episode+1)+' / 40'
const record=r=>[r.w,r.l,r.d].join(' / ')
const won={win:'Win',loss:'Loss',draw:'Draw'}
const clear='Save unavailable'
const pages={records:'Career',tempo:'Intervals',gloves:'Locker',slots:'Saves'}

export function downloadCareer(game,slot){
 if(!game)return false
 try{
  const data=new Blob([JSON.stringify(game)],{type:'application/json'})
  const a=document.createElement('a')
  const url=URL.createObjectURL(data)
  a.href=url
  a.download='Southpaw-career-'+(slot+1)+'-'+game.reports.length+'-'+Date.now()+'.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),12000)
  return true
 }catch{return false}
}
export class Book{
 constructor({score,storage,onSelect}){
  this.score=score
  this.dialogVersion=0
  $('careerBook').addEventListener('close',()=>{this.dialogVersion++})
  this.onSelect=onSelect
  this.storage=storage
  this.saves=new Careers({
   getItem:k=>globalThis.localStorage.getItem(k),setItem:(k,v)=>globalThis.localStorage.setItem(k,v),
   removeItem:k=>globalThis.localStorage.removeItem(k)
  },validRoute)
  globalThis.addEventListener?.('storage',e=>{
   if(e.key!==null&&!e.key?.startsWith('southpaw.career.1.'))return
   for(let i=0;i<3;i++)this.saves.check(i)
   this.notice()
   if($('careerBook').open&&!$('slotsTab').hidden)this.showSlots()
  })
  const index=Number(storage.get('slot','0'))
  this.slot=[0,1,2].includes(index)?index:0
  this.openSlot(this.slot,false)
  for(const [control,name] of Object.entries({manage:'records',intervals:'tempo',locker:'gloves',saves:'slots'}))$(control).onclick=()=>this.open(name)
  $('rescue').onclick=()=>{if(!downloadCareer(this.s,this.slot))put('saveProblem','Download unavailable. Return to Saves.')}
  $('bookClose').onclick=()=>$('careerBook').close()
  $('saveBackup').onclick=()=>{if(!downloadCareer(this.s,this.slot))put('recapSaved','Backup download unavailable. Open Saves in your career.')}
  $('importSave').onclick=()=>{const file=$('careerFile');file.value='';file.click()}
  $('careerFile').onchange=async()=>{
   const version=++this.dialogVersion
   const active=()=>version===this.dialogVersion&&$('careerBook').open&&!$('slotsTab').hidden
   const file=$('careerFile').files?.[0]
   if(!file)return
   const target=[0,1,2].find(i=>this.saves.read(i)===null)
   if(target==null){put('fileMessage','Choose an empty slot first. Nothing was replaced.');return}
   try{
    const content=file.size<=1500000?await file.text():''
    if(!active())return
    if(content&&this.saves.import(content,target)){
     this.openSlot(target);this.showSlots();put('fileMessage','Backup loaded into slot '+(target+1)+'.');return
    }
   }catch{}
   if(active())put('fileMessage',this.saves.warning(target)||'That file could not be loaded. Use a Southpaw career backup.')
  }
  for(const [id,key,values] of [['workFor','seconds',timers],['recoverFor','rest',breaks]]){
   $(id).replaceChildren(...values.map(sec=>{const item=node('option',duration(sec));item.value=sec;return item}))
   $(id).onchange=()=>{this.s[key]=+$(id).value;this.save();this.refreshTempo()}
  }
  $('campLevel').onchange=()=>{this.s.difficulty=$('campLevel').value;this.save();this.refreshTempo()}
  $('autoplay').onchange=()=>{this.s.automatic=$('autoplay').value==='yes';this.save();this.refreshTempo()}
  $('showReel').onchange=()=>storage.set('reel',$('showReel').value)
  $('music').onchange=()=>this.score.setMusic($('music').value)
  $('speech').onchange=()=>{this.score.setRead($('speech').value==='yes');this.refreshTempo()}
  globalThis.speechSynthesis?.addEventListener?.('voiceschanged',()=>{if($('careerBook').open)this.refreshTempo()})
 }
 get replay(){return this.storage.get('reel','auto')==='auto'}
 get done(){return this.s.phase==='complete'}
 get closing(){return !this.done&&ending(this.s)}
 get canPlay(){return !this.damaged&&!this.done}
 openSlot(i,notify=true){
  this.slot=i
  const saved=this.saves.read(i)
  this.damaged=saved===false
  this.s=saved||fresh()
  if(notify){this.storage.set('slot',String(i));this.render();this.onSelect?.()}
 }
 save(render=true){
  const saved=!this.damaged&&this.saves.write(this.slot,this.s)
  this.notice()
  if(render)this.render()
  return saved
 }
 notice(){
  const alert=this.damaged?'Unreadable slot. Switch to another slot or restore a backup.':this.saves.warning(this.slot)
  put('saveAlert',alert);$('saveAlert').hidden=!alert
  put('bookNotice',alert)
  put('saveProblem',alert)
  $('saveWarning').hidden=!alert||this.damaged
  put('pauseWarning',alert)
  $('pauseWarning').hidden=!alert
 }
 render(){
  const s=this.s,e=card(s),r=roundSpec(s)
  const isNew=s.reports.length===0&&!s.choices.length
  put('slotLabel','Slot '+(this.slot+1))
  put('chapterLabel',e?'Act '+(e.act+1)+'  /  '+acts[e.act]:'The Long Count  /  Complete')
  $('careerTitle').replaceChildren(isNew?'The long ':e?'Session ':'Final ',node('em',isNew?'count':e?String(e.n).padStart(2,'0'):'bell'))
  const num=s.round+1
  const front=e?[e.title,r?'Round '+num+' of '+e.total:'Closing scene',r&&nextName(s)].filter(Boolean).join('  /  '):'40 sessions  /  '+s.choices.length+' decisions  /  '+pretty(playTime(s))+' in the ring'
  put('chapterSummary',this.damaged?clear:isNew?'Step into Danny Mercer’s gloves. Start on the bag and pads, then box your first opponent in round 3. Make choices between rounds.':front)
  const bar=$('storyProgress')
  bar.hidden=isNew
  bar.children[0].style.width=progressPercent(s)+'%'
  const soFar=nightStars(currentRounds(s),s.reports)
  $('lobbyStars').hidden=!soFar.total
  if(soFar.total){
   $('lobbyStars').replaceChildren(soFar.total,$('lobbyStars').lastElementChild)
   $('lobbyStars').lastElementChild.replaceChildren(...soFar.chips)
  }
  put('nextTitle',isNew?'40 sessions  ·  About '+Math.round((400*(s.seconds+3)+360*s.rest)/3600)+' hours':e?roomName(s)+'  /  '+(r?levelNames[levelOf(s)]:levelLabel(preview(s))):s.champion?'Champion':record(km(s))+' pro')
  put('sessionLength',e?isNew?'First session ~'+rounded(timeFor(s)):(r?'~'+rounded(timeFor(s))+' left':'Final scene'):money(s.cash))
  put('intervals',duration(s.seconds)+' / '+duration(s.rest))
  $('ending').hidden=!this.done&&!this.closing
  put('ending',this.done?'Watch ending':'Finish session')
  this.notice()
 }
 open(page){
  this.dialogVersion++
  put('bookTitle',pages[page])
  for(const t in pages)$(t+'Tab').hidden=t!==page
  put('fileMessage','')
  if(page==='records')this.showRecords()
  if(page==='tempo')this.refreshTempo()
  if(page==='gloves')this.showGloves()
  if(page==='slots')this.showSlots()
  this.notice()
  if(!$('careerBook').open)$('careerBook').showModal()
  $('careerBook').scrollTop=0
 }
 refreshTempo(){
  const s=this.s,e=card(s)
  $('workFor').value=String(s.seconds);$('recoverFor').value=String(s.rest)
  $('autoplay').value=s.automatic?'yes':'no';$('campLevel').value=s.difficulty
  $('showReel').value=this.replay?'auto':'off'
  $('music').value=String(this.score.volume)
  $('speech').value=this.score.read?'yes':'no'
  put('paceHelp',(s.difficulty==='story'?
   'Adaptive starts on Easy. Win several bouts clearly to move up. A heavy loss can move you down for the next session.':
   levelNames[s.difficulty]+' stays fixed until you change it.')+' Training and mixed-level bouts do not change Adaptive.')
  put('estimate',e?'About '+rounded(timeFor(s))+' left this session, plus scenes outside recovery.':'Career complete.')
  put('voiceAvailability',voiceAvailable()?'Read aloud uses your device’s English voice. Text stays on screen.':'Local English voice unavailable. Text stays on screen.')
 }
 showSlots(){
  this.dialogVersion++
  let confirming=null
  const blocks=[0,1,2].map(i=>{
   this.saves.check(i)
   const saved=this.saves.read(i),active=i===this.slot
   const card=node('div','','slot')
   const head=node('div')
   head.append(node('b','Slot '+(i+1)+(active?'  /  Selected':'')),
    node('div',saved?title(saved)+'  ·  '+saved.reports.length+' rounds  ·  '+pretty(playTime(saved)):saved===false?clear:'Empty'))
   const row=node('div','','row')
   const pick=btn(saved?'Continue here':'New career',()=>{
    if(saved===false)return
    this.openSlot(i);this.save();$('careerBook').close()
   })
   pick.disabled=saved===false
   if(saved){
    row.append(btn('Backup',()=>put('fileMessage',downloadCareer(saved,i)?'Backup download requested.':'Download unavailable.')))
   }
   if(this.saves.conflict(i)){
    head.append(node('small','Changed in another tab. Back up your copy here before switching.'))
    row.append(btn('Load latest from browser',()=>{
     this.saves.reload(i)
     if(active)this.openSlot(i)
     this.showSlots();this.notice()
    }))
    card.append(head,row);return card
   }
   if(saved!==null){
    const drop=btn('Delete',()=>{
     if(confirming)confirming()
     this.dialogVersion++
     const cancel=btn('Cancel',()=>{dismiss();drop.focus()})
     const dismiss=()=>{
      row.hidden=false;box.remove();confirming=null;put('fileMessage','')
     }
     const remove=btn('Delete career '+(i+1),()=>{
      if(confirming!==dismiss||!$('careerBook').open)return
      if(!this.saves.remove(i)){put('fileMessage','Could not delete. Check for another open tab.');return}
      if(active)this.openSlot(i)
      this.showSlots();put('fileMessage','Slot '+(i+1)+' cleared.')
     })
     const box=node('div','','slotConfirm')
     const bar=node('div','','row')
     bar.append(cancel,remove)
     box.append(node('p','Permanently delete this career? Camera recordings stay in Recordings.'),bar)
     confirming=dismiss
     row.hidden=true;card.append(box);cancel.focus()
    })
    row.append(drop)
   }
   row.append(pick)
   card.append(head,row);return card
  })
  $('slots').replaceChildren(...blocks)
  $('importSave').disabled=![0,1,2].some(i=>this.saves.read(i)===null)
  if($('importSave').disabled)put('fileMessage','Loading a backup requires an empty slot.')
 }
 showGloves(){
  const s=this.s
  put('wallet',money(s.cash)+' in the purse')
  const {count,gear}=progress(s)
  const pair=([id,label,cost],award)=>{
   const own=s.locker.includes(id),on=s.kit===id
   const item=btn('',()=>{
    if(purchase(s,id)){this.save();this.showGloves()}
   })
   const swatch=node('div','','swatch')
   const [c,d,e,f,h]=palettes[id]
   swatch.style.background='linear-gradient(135deg,'+[h,f,c,e,d].join(',')+')'
   const names=node('div','','pairName')
   names.append(node('b',label))
   if(award)names.append(node('small',award.rule))
   item.append(swatch,names,node('span',on?'Wearing':own?'Wear':award?award.value+' / '+award.goal:money(cost)))
   item.disabled=on||!own&&(!!award||s.cash<cost)
   item.setAttribute('aria-pressed',String(on))
   return item
  }
  $('gear').replaceChildren(...gloves.map(g=>pair(g)))
  $('earnedPairs').replaceChildren(...gear.map(a=>pair([a.id,a.label],a)))
  $('marksList').replaceChildren(...skills.map(([name,target])=>{
   const row=node('p')
   row.append(node('strong',name+'   /   '+count[name]+' of '+s.episode+' sessions'),node('br'),target)
   return row
  }))
 }
 showRecords(){
  const s=this.s,tot=stats(s),up=s.episode
  put('careerLine',title(s)+'  ·  '+pretty(playTime(s))+' active  ·  '+money(s.cash)+'  ·  '+(s.champion?'Champion':s.rank<100?'Pro rank '+s.rank:'Unranked'))
  grid('totals',[[s.reports.length,'Rounds'],[s.choices.length,'Decisions'],[tot.thrown,'Thrown'],...(tot.kicks?[[tot.kicks,'Kicks']]:[]),[tot.accuracy,'Landed'],[tot.defence,'Defended'],[tot.extension,'Typical extension']])
  showForm(s.reports)
  put('badges',s.milestones.length?'Skills shown  /  '+s.milestones.join('  ·  '):'Finish your first session to start building your record.')
  const rows=[]
  for(const k in s.record){
   const rec=s.record[k]
   if(!rec.w&&!rec.d&&!rec.l)continue
   rows.push(node('p',divisionNames[k]+'  ·  '+record(rec)+'  W / L / D'))
  }
  const regulars=Object.keys(trustNames).filter(k=>s.trust[k]!==0)
  if(regulars.length){
   rows.push(node('h3','Your circle'),node('p',regulars.map(k=>trustNames[k]+'  /  '+standing(s.trust,k)).join('   ·   ')))
  }
  $('standings').replaceChildren(...rows)
  const list=[]
  let end=s.reports.length
  for(let k=Math.min(39,up);k>=0;k--){
   const e=nights[k],result=s.history[k],decisions=s.choices.filter(c=>c.episode===k)
   const n=k===up?s.round:e.total
   const pages=s.journal?.filter(p=>p.episode===k)
   if(!n&&!decisions.length&&!pages?.length)continue
   const reports=s.reports.slice(end-n,end);end-=n
   const section=node('details')
   const desc=!result?'In progress':result.vs?won[result.result]+'  ·  '+opponent(result.vs).name+'  ·  '+result.us+' / '+result.them:result.success+' of '+result.played+' training targets'
   section.append(node('summary',e.n+'. '+e.title+'   /   '+desc+(result?'  ·  '+levelLabel(result):'')))
   if(result?.purse)section.append(node('p','Purse  '+money(result.purse)))
   if(decisions.length)section.append(node('p','You chose  /  '+decisions.map(x=>x.label).join('  ·  ')))
   if(pages?.length){
    const part=node('details','','journal')
    part.append(node('summary','Read scenes  /  '+pages.length))
    // Build long transcripts only after the player opens the journal.
    part.ontoggle=()=>{
     if(!part.open||part.children.length>1)return
     for(const page of pages){
      const at=!page.round?'Opening':page.round===e.total?'Closing':'After round '+page.round
      const name=Object.hasOwn(places,page.where)?setting({episode:page.episode,round:page.round,flags:s.flags},page.where)[2]:''
      part.append(node('h4',at+(typeof name==='string'?'  /  '+name:'')))
      const choice=decisions.find(c=>c.round===page.round)
      for(const [index,[who,text]] of page.lines.entries()){
       if(choice&&page.answerAt===index)part.append(node('p',choice.label,'picked'))
       const line=node('p')
       if(cast[who]?.[0])line.append(node('strong',cast[who][0]+'   '),text)
       else line.append(node('em',text))
       part.append(line)
      }
     }
    }
    section.append(part)
   }
   for(const [i,r] of reports.entries())section.append(node('p',roundRow(r,i)))
   list.push(section)
  }
  $('pastNights').replaceChildren(...list)
 }
 recap(){
  const s=this.s,last=s.history.at(-1),e=nights[s.episode-1]
  const list=s.reports.slice(-e.total)
  const sum=k=>list.reduce((a,r)=>a+r[k],0),kicks=list.reduce((a,r)=>a+(r.kicks||0),0)
  const pct=(a,b)=>sum(b)?Math.round(100*sum(a)/sum(b))+'%':'n/a'
  const cleanest=list.toSorted((a,b)=>b.clean-a.clean)[0]
  const timed=list.map(x=>x.extension).filter(Number.isFinite).toSorted((a,b)=>a-b)
  const nextLevel=levelOf(s)
  const changed=s.difficulty==='story'&&last.level&&last.vs&&nextLevel!==last.level&&!this.done
  const label=levelLabel(last)+(changed?'   /   Next up  '+levelNames[nextLevel]:'')
  put('recapTag','Session '+e.n+' / 40   ·   '+pretty(sum('ms'))+' active   ·   '+label)
  put('recapTitle',s.champion?'Champion':last.vs?({win:'You win',draw:'A draw',loss:'Decision lost'})[last.result]:'Camp done')
  put('recapOutcome',last.vs?opponent(last.vs).name+'  ·  '+last.us+' to '+last.them+(last.purse?'   /   +'+money(last.purse):''):last.success+' of '+last.played+' training targets')
  grid('summaryStats',[[sum('thrown'),'Thrown'],...(kicks?[[kicks,'Kicks']]:[]),[pct('landed','thrown'),'Landed'],[sum('clean'),'Clean'],[pct('guarded','attacks'),'Defended'],[sum('counters'),'Counters'],[timed.length?'~'+Math.round(timed[Math.floor(timed.length/2)]/10)*10+' ms':'n/a','Extension']])
  const {chips,total}=nightStars(list,s.reports)
  chips.forEach((chip,i)=>{chip.title=roundRow(list[i],i)})
  $('roundPips').replaceChildren(...chips)
  $('recapStars').replaceChildren(...total?[total]:[])
  const {earned,last:stamps}=progress(s)
  $('recapKit').hidden=!earned.length&&!stamps.size
  put('recapKit',earned.length?'New in your locker   /   '+earned.map(a=>a.label).join(' · '):stamps.size+' of '+skills.length+' skills this session   /   See Locker for progress')
  const cue=sum('braced')>=3&&sum('braced')>=.2*sum('landed')?braceNote(list):''
  put('recapTip',(cleanest.clean?'Most clean hits in round '+(list.indexOf(cleanest)+1)+' with '+cleanest.clean+'. ':'')+(cue||cornerAdvice(list.at(-1))))
  put('recapSaved',this.saves.warning(this.slot)||'Progress saved here. '+(this.done?'Career complete.':'Up next  /  '+card(s).title))
  $('watchEnding').hidden=!this.done
 }
}
export function roundRow(r,i){
 const head=r.kind==='fight'?opponent(r.vs).name:work[r.focus]?.label||r.kind
 const outcome=scored(r)?(r.won?'won  ':'lost  ')+roundPoints(r).join(' / ')+'  ·  '+ruling(r,true):r.value+' / '+r.goal+(r.needMoves?' · '+movesLine(r):'')
 return (i+1)+'. '+head+(r.level?'  ·  '+levelNames[r.level]:'')+(r.form?'  ·  '+sourceNames[r.form.input]:'')+'  ·  '+outcome+(r.pad?'  ·  '+padProgress(r.pad):'')+'  ·  '+r.clean+' clean of '+r.thrown+' thrown'+(r.braced?'  ·  '+r.braced+' braced':'')+'  ·  '+r.head+' head, '+r.chest+' chest, '+r.body+' body  ·  '+r.guarded+' of '+r.attacks+' defended  ·  '+(r.extension?'~'+Math.round(r.extension/10)*10+' ms ('+r.timed+' timed)':'No clear timing')
}
