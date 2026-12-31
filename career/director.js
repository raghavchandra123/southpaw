import {ruling,roundPoints,scored,showCard,movesLine} from './judging.js?v=60'
import {work} from './camp.js?v=60'
import {Replay} from './tape.js?v=60'
import {padInstructions,outstanding} from './pads.js?v=60'
import {scouting} from '../corner.js?v=60'
import {scene} from './script/index.js?v=60'
import {epilogue} from './script/end.js?v=60'
import {cast,read} from './script/page.js?v=60'
import {cutaway,setting} from './cuts.js?v=60'
import {card,roundSpec,nextName} from './calendar.js?v=60'
import {ending,currentRounds,scorecard,resolveChoice,rememberPage} from './career.js?v=60'
import {stations} from './round.js?v=60'
import {Interval,HandChoice,cornerAdvice,briefingMs,speakChoices} from './interval.js?v=60'
import {ScenePlace} from './scene-place.js?v=60'
import {$,put,node,money,lineTag,duration} from './book.js?v=60'
import {opponent} from '../fighters.js?v=60'
import {selection,voiceAvailable} from './sound.js?v=60'
import {strip} from '../star-strip.js?v=60'
import {starsOf} from './stars.js?v=60'

const clock=ms=>Math.floor(Math.ceil(ms/1000)/60)+':'+String(Math.ceil(ms/1000)%60).padStart(2,'0')
function panel(id,src,k){
 const el=$(id)
 el.style.backgroundImage='url("./art/'+src+'.webp")'
 el.style.backgroundPosition=(k%2?'100%':'0%')+' '+(k>=2?'100%':'0%')
}
function trim(value){return value.replace(/[.]$/,'')}
function sayAs(id){return cast[id]?.[0]||''}
function button(side,pick,cash,keys){
 const b=$('answer'+side)
 const cost=pick.cost?'  ·  '+money(pick.cost):pick.effects?.cash?'  ·  +'+money(pick.effects.cash):''
 b.children[0].textContent=(side?'2    Right':'1    Left')+cost
 b.children[1].textContent=pick.label
 b.disabled=pick.cost>cash
 b.classList.toggle('short',b.disabled)
 b.children[2].style.width='0%'
}
export class Director{
 constructor(book,handlers){
  this.book=book;this.score=book.score;this.handlers=handlers
  this.hands=new HandChoice();this.bookmark=new ScenePlace()
  this.replay=new Replay($('roundTape'),(text,index,total)=>{
   put('reelTime',(this.studying?'Shot review  ·  '+this.studying.label+' × '+this.studying.count:'Round replay   '+index+' / '+total)+'   ·   '+text.label)
   put('reelTitle',text.headline);put('reelTip',text.tip)
  })
  $('studyClip').onclick=()=>this.study()
  $('watchBack').onclick=()=>{
   if(!this.i?.ready||this.i.paused)return
   if(this.replay.active)this.replay.clear()
   else this.replay.start(this.tape,this.i.auto?this.i.remaining-this.i.tail-400:Infinity)
   this.showReel()
  }
  $('reviewScene').onclick=()=>this.transcript()
  $('transcriptClose').onclick=()=>$('transcript').close()
  $('transcript').onclose=()=>{if(this.transcribing){this.transcribing=false;this.resume()}}
  $('nextLine').onclick=()=>this.act('next')
  $('continueScene').onclick=()=>this.act('skip')
  $('answer0').onclick=()=>this.answer(0);$('answer1').onclick=()=>this.answer(1)
  $('readAloud').onclick=()=>{
   if(!voiceAvailable()){put('readAloud','Voice unavailable');return}
   this.score.setRead(!this.score.read||this.score.fx.mode==='mute')
   if(this.score.read){this.handlers.audible();this.narrate()}
   this.voiceButton()
  }
 }
 get active(){return !!this.i}
 get asking(){return !!this.i?.asking}
 get story(){return this.book.s}
 get isAfter(){return !!this.after}
 get change(){return this.i?.phase+':'+this.i?.index+':'+this.i?.answered}
 open(keys=false,tape=[]){
  this.after=null;this.keys=keys;this.tape=tape.clips||tape
  this.lessons=tape.lessons||[];this.lessonIndex=0
  const s=this.story,e=card(s)
  this.load(scene(s),{seconds:s.round&&!ending(s)?s.rest:0,automatic:ending(s)||s.automatic,tail:ending(s)?800:4650})
  if(this.bookmark.open(s,this.i,Date.now())){this.paint();this.meters()}
  put('sceneNumber','Act '+(e.act+1)+'   /   '+e.title)
  this.score.set(selection(s,ending(s)?'closing':'scene'))
 }
 ending(){
  this.after=epilogue(this.story)
  this.keys=true;this.pos=0;this.score.set('stairs')
  this.lastPage()
 }
 lastPage(){
  this.load(this.after[this.pos],{automatic:true,tail:0})
  put('sceneNumber','Epilogue   /   '+(this.pos+1)+' of '+this.after.length)
 }
 load(page,options){
  this.i=new Interval(page,options)
  this.studying=null;$('studyClip').hidden=true
  this.manual=false;this.replay.clear();$('watchBack').hidden=true;$('reel').hidden=true
  this.last=performance.now();this.hands.reset()
  this.lastGesture=-Infinity;this.current=null
  const s=this.story,location=setting(s,page.where,this.isAfter)
  this.location=location;this.cut=cutaway(s,page.where,this.isAfter)
  const lived=currentRounds(s).at(-1)
  const corner=lived&&!this.after
  put('place',location[2])
  $('cinema').dataset.where=page.where
  $('cinema').dataset.closing=String(this.isAfter)
  $('restRule').hidden=$('restBadge').hidden=!this.i.delay
  $('recovered').hidden=!corner
  const stars=corner?strip(lived,{drop:true,tick:true}):null
  $('cornerStars').replaceChildren(...stars?[stars]:[])
  this.notes=stars?{from:this.last,next:0,lit:starsOf(lived).lit}:null
  if(corner){
   const c=scorecard(s)
   const metric=lived.kind==='fight'?c.us+' to '+c.them:lived.value+' / '+lived.goal+' '+(work[lived.focus]||stations[lived.kind]).units
   const label=lived.kind==='fight'?'R'+c.rounds:'Gym bout'
   const cardLine=lived.kind==='fight'&&showCard(s)?'   ·   Card '+metric:''
   put('lastRound',scored(lived)?label+(lived.won?' won  ':' lost  ')+roundPoints(lived).join(' / ')+cardLine:
    'Training '+(lived.won?'✓':'')+'  /  '+metric+(lived.needMoves?'   ·   '+movesLine(lived):''))
   const performance=lived.pad?lived.pad.rate+(lived.pad.minimum?'% clean':'% on the pads')+(lived.value>=lived.goal&&!lived.won?'   ·   '+outstanding(lived.pad):''):
    (scored(lived)?ruling(lived)+'   ·   ':'')+lived.clean+' clean'+(lived.attacks?'   ·   '+lived.guarded+' / '+lived.attacks+' defended':'')
   put('cornerNumbers',performance+(lived.extension?'   ·   ~'+Math.round(lived.extension/10)*10+' ms':''))
   $('lastRound').hidden=!!stars&&!scored(lived)
   $('cornerNumbers').hidden=!!stars
  }
  this.brief();this.paint();this.meters()
 }
 brief(){
  const s=this.story,r=roundSpec(s),lived=currentRounds(s).at(-1)
  this.hasRound=!!r
  if(r){
   const job=work[r.focus]||stations[r.kind],guide=opponent(r.rival)
   put('nextRound','Up next    /    '+(s.round+1)+' of '+card(s).total+'    /    '+duration(s.seconds))
   put('taskName',r.kind==='fight'?lineTag(s,r)+'    ·    '+guide.name:nextName(s))
   const advanced=r.level!=='amateur'&&['counter','guard'].includes(r.kind)
   put('taskText',advanced?'Blue body shot · slip or duck with a hand up. Violet uppercut · slip or close both gloves in front of your cheeks.':job.goal)
   const tip=padInstructions(r.kind,r.seconds)||(r.kind==='fight'||r.kind==='spar'?scouting(r,guide):
    advanced?job.goal:lived?cornerAdvice(lived):'Find the centre and bring both hands into view.')
   put('coachTip',tip)
   this.i.tail=briefingMs($('taskText').textContent,$('coachTip').textContent)
  }else{
   put('nextRound','Session complete')
   put('taskName','The bell')
   put('taskText','Your completed rounds are on the card.')
   put('coachTip','')
  }
 }
 voiceButton(){
  const on=this.score.read&&this.score.fx.mode!=='mute'
  put('readAloud',on?'Voice on':'Read aloud')
  $('readAloud').setAttribute('aria-pressed',String(on))
 }
 paint(){
  const i=this.i
  if(!i||i.ended||this.current===this.change)return
  // A two-hand hold may span a subtitle. A different action (choice,
  // skip, start) must always begin with both hands lowered again.
  const old=this.current?.split(':')[0]
  this.current=this.change
  $('storyText').scrollTop=0
  if(old!==i.phase){this.hands.reset();this.lastGesture=-Infinity}
  this.score.silence()
  const s=this.story
  const phase=i.phase,asking=i.asking,live=i.line
  $('cinema').dataset.phase=phase
  $('choices').hidden=!asking
  $('readAloud').hidden=i.ready&&!this.hasRound
  $('briefing').hidden=!i.ready||this.isAfter
  if(i.ready&&this.hasRound){
   if(this.tape?.length&&!this.manual&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
    this.replay.start(this.tape,i.remaining-i.tail-400)
   }
   this.showReel()
  }
  $('subtitle').hidden=i.ready
  const line=live||i.review.at(-1)
  const cut=this.cut&&line?.who==='n'&&!i.ready
  const [sheet,k]=cut?this.cut:this.location
  panel('backdrop',sheet,k)
  $('actor').hidden=true
  if(line&&!i.ready){
   const [name,k]=cast[line.who]
   const serious=!!this.after||s.episode>=8&&s.episode<13||s.episode>=18&&s.episode<31||s.episode>=36
   const severe=serious&&k>=0&&k<=7&&(line.text.includes('?')||s.round%3!==1||asking)
   if(k>=0){
    const group=severe?k<4?'d':'e':['a','b','c'][Math.floor(k/4)]
    panel('actor','cast-'+group,k%4)
    $('actor').hidden=false
    $('actor').dataset.face=['d','z','l','r','v','b','o'].includes(line.who)?'left':'right'
   }
   $('subtitle').dataset.type=name?'speech':'action'
   put('speaker',name)
   put('words',line.text)
   $('words').dataset.long=line.text.length>166?'long':'short'
   $('sentence').hidden=!live
   if(live)this.narrate()
  }
  $('nextLine').hidden=!live
  $('continueScene').hidden=asking
  $('reviewScene').disabled=!i.review.length&&!live
  this.voiceButton()
  put('continueScene',this.isAfter?'Skip ending':i.ready?!this.hasRound?'Finish session':'Start round':'Skip scene')
  if(asking){
   this.narrate()
   i.choice.options.forEach((opt,side)=>button(side,opt,s.cash,this.keys))
   const poor=i.choice.options.some(opt=>opt.cost>s.cash)
   put('chooseWarning',poor?'Purse  '+money(s.cash)+'  /  One option is out of reach':'')
  }
  this.gesture()
 }
 study(){
  const i=this.i
  if(!i?.ready||i.paused||!this.hasRound||this.replay.active||!this.lessons?.length)return false
  this.studying=this.lessons[this.lessonIndex]
  this.hands.reset();this.last=performance.now()
  if(!this.replay.start([this.studying.clip],Infinity)){this.studying=null;return false}
  this.lessonIndex=(this.lessonIndex+1)%this.lessons.length
  this.showReel();this.meters()
  return true
 }
 showReel(){
  // A hold started during a replay must never start the next round.
  this.hands.reset();this.lastGesture=-Infinity;this.gesture()
  const r=this.replay.active
  if(!r&&this.studying){
   this.studying=null
   // Leave the player a moment to read the next task after a manual review.
   this.i.offset=Math.min(this.i.offset,Math.max(0,this.i.tail-2500))
  }
  const next=this.lessons?.[this.lessonIndex]
  $('studyClip').hidden=r||!next
  if(next)put('studyClip','R  ·  Review '+next.label+' × '+next.count)
  $('reel').hidden=!r
  $('briefing').hidden=r
  $('readAloud').hidden=r
  if(r)this.score.silence()
  else this.narrate()
  $('watchBack').hidden=!r&&(!this.tape?.length||this.i.auto&&this.i.remaining<this.i.tail+5000)
  put('watchBack',this.studying?'Back to briefing':r?'See next round':'Replay')
 }
 act(which){
  const i=this.i
  if(!i||i.paused||i.asking)return
  if(which==='skip'&&this.isAfter){this.done();return}
  if(which==='skip'){this.manual=true;i.skip()}
  else i.next()
  this.last=performance.now()
  if(this.isAfter&&i.ready)i.next()
  if(i.ended)this.advance()
  else {this.paint();this.meters()}
 }
 answer(side){
  const i=this.i
  if(!i?.asking||i.paused||![0,1].includes(side))return
  const s=this.story,q=i.choice
  if(q.options[side].cost>s.cash){this.hands.reset();this.gesture();return}
  const picked=resolveChoice(s,q,side),reply=read(picked.reply)
  rememberPage(s,i.where,[...i.review,...reply],i.review.length)
  this.brief()
  this.book.save(false);this.handlers.chosen(q.id,side)
  this.score.fx.play('click')
  i.respond(reply);this.last=performance.now()
  this.paint();this.meters()
 }
 gesture(){
  const i=this.i,h=this.hands
  if(!i)return
  if(i.asking){
   for(const n of [0,1])$('answer'+n).children[2].style.width=(h.side===n?h.progress*100:0)+'%'
   put('chooseHint',this.keys?'Choose with 1 / 2 or click':h.armed?'Hold one hand high, elbow in  ·  or press 1 / 2':h.note+'  ·  or press 1 / 2')
  }
  const optional=i.auto?'Rest  ·  Lower hands to enable skipping':h.note
  const hold=this.keys?'':!h.armed?optional:h.side===2?'Hold  '+Math.round(h.progress*100)+'%':this.replay.active?'Both hands high and apart to skip replay':i.ready?'Both hands high and apart to continue':'Both hands high and apart to skip'
  put('gesture',i.asking?'Your call':this.isAfter?'Enter  /  Next':this.keys?'Enter  /  Next':hold)
 }
 observe(m,t){
  if(!this.i||this.keys||this.i.paused||document.hidden)return
  this.lastGesture=t
  const action=this.hands.update(m,t,!this.asking,!this.asking)
  this.gesture()
  if(action===2&&this.replay.active){this.replay.clear();this.showReel();return}
  if(action===2)this.act('skip')
  if(this.asking&&action!==null&&action!==2)this.answer(action)
 }
 meters(){
  const i=this.i
  if(!i)return
  if(i.delay){
   put('restTime',clock(i.remaining))
   put('restLabel',this.studying?'On hold':i.remaining?'Recovery':i.asking?'Your call':i.ready?'Ready':'Take your time')
   $('restFill').style.width=i.remaining/i.delay*100+'%'
  }
  if(i.line)$('sentence').children[0].style.transform='scaleX('+Math.min(1,i.offset/i.duration)+')'
  if(i.ready&&i.auto&&this.hasRound){
   const sec=Math.max(i.remaining,i.tail-i.offset)
   put('continueScene',this.studying?'Start round':sec>0?'Start now  ·  '+clock(sec):this.score.speaking?'Start now':'Start round')
  }
 }
 tick(t){
  const i=this.i
  if(!i||i.paused)return
  // Never skip dialogue due to a slow asset, a blocked tab or waking a Mac.
  const dt=Math.min(350,Math.max(0,t-this.last))
  this.last=t
  if(!this.studying)i.tick(dt,!!this.score.speaking)
  if(!this.isAfter)this.bookmark.keep(i,Date.now())
  const n=this.notes
  if(n&&n.next<n.lit&&t-n.from>=250*(n.next+1))this.score.fx.play('star'+n.next++)
  if(!this.keys&&t-this.lastGesture>225&&this.lastGesture!==-Infinity){
   this.lastGesture=-Infinity
   this.hands.reset();this.hands.note='Step into view';this.gesture()
  }
  if(i.ended){this.advance();return}
  if(this.replay.active){
   this.replay.step(dt)
   if(!this.replay.active)this.showReel()
  }else if(i.ready&&!$('watchBack').hidden&&i.auto&&i.remaining<i.tail+5000)$('watchBack').hidden=true
  this.paint();this.meters()
 }
 advance(){
  if(this.after&&++this.pos<this.after.length){this.lastPage();return}
  this.done()
 }
 done(){
  const after=this.isAfter
  if(!after){rememberPage(this.story,this.i.where,this.i.review);this.bookmark.clear()}
  this.stop()
  if(after)this.handlers.after()
  else this.handlers.ready()
 }
 key(k){
  if(!this.i||this.i.paused)return false
  if(k==='r')return this.study()
  if(this.asking){
   if(k==='1')this.answer(0)
   else if(k==='2')this.answer(1)
   else return false
  }else if(k==='enter'||k==='arrowright')this.act('next')
  else if(k==='x')this.act('skip')
  else return false
  return true
 }
 transcript(){
  if(!this.i||this.i.paused)return
  this.pause();this.transcribing=true
  const list=[...this.i.review]
  if(this.i.line)list.push(this.i.line)
  $('textLog').replaceChildren(...list.map(({who,text})=>{
   const p=node('p')
   if(sayAs(who))p.append(node('strong',sayAs(who)+'  '))
   p.append(text);return p
  }))
  $('transcript').showModal()
 }
 pause(){
  if(this.i)this.i.paused=true
  this.hands.reset();this.score.stop()
 }
 narrate(){
  if(!this.i||this.i.paused||this.replay.active)return
  const line=this.i.asking?{text:speakChoices(this.i.choice.options,this.story.cash)}:
   this.i.ready&&this.hasRound?{text:$('taskName').textContent+'. '+$('taskText').textContent+' '+$('coachTip').textContent}:
   this.i.line
  this.score.say(line)
  // A restarted line gets the full speech allowance. Never put time
  // back on the recovery clock, including after a pause or transcript.
  if(this.score.speaking&&this.i.line)this.i.offset=0
  const words=line?.text?.match(/[a-zA-Z0-9’]+(?:-[a-zA-Z0-9]+)*/g)?.length||0
  this.i.speechUntil=this.score.speaking?this.i.offset+Math.min(46000,1650+640*words):0
 }
 resume(){
  if(!this.i)return
  this.i.paused=false;this.last=performance.now()
  this.score.set(selection(this.story,this.after?'epilogue':ending(this.story)?'closing':'scene'))
  this.gesture();this.narrate()
 }
 stop(){
  this.i=null;this.after=null;this.transcribing=false;this.tape=[];this.lessons=[];this.studying=null;this.replay.clear()
  this.hands.reset();this.score.stop()
  if($('transcript').open)$('transcript').close()
 }
}
