import {sparFocus,work} from './camp.js?v=60'
import {fightPlan} from '../corner.js?v=60'
import {fighters,opponent} from '../fighters.js?v=60'
import {stations} from './round.js?v=60'

// No scene text is loaded onto the calendar. A future opponent, venue and
// contract can depend on a choice made just before the opening bell.
export const acts=['New Blood','Amateur Hour','After Dark','Going Pro','The Golden Boy','The Fix','No Corner','The Contender','Twelve Bells']
const starts=[1,5,9,13,18,23,28,32,37]
const venues={gym:'The Arches',hall:'Town Hall',cellar:'The Exchange',show:'Empire Rooms',big:'Crown Arena'}
const types={B:'bag',P:'pads',Q:'pair',L:'ladder',G:'guard',C:'counter',S:'spar'}
const programs=[]
// Camp followed by a scheduled contest. The two are scored separately.
// Each drill can name its own partner. The sequence is the physical workout,
// not a script for punches. Every bout is freeform and runs on camera time.
function night(title,place,camp,vs,partner='',purse=0,total=10){
 const n=programs.length+1,act=starts.findLastIndex(i=>i<=n)
 const work=camp?camp.split(' '):[]
 if(work.length>total||!vs&&work.length!==total)throw Error('Invalid schedule '+n)
 programs.push({n,act,title,place,work,partner,purse,total,vs,fights:total-work.length})
}
night('The call-out','gym','B P S:reece B G:gate Q S:reece S:reece',null,'reece',0,8)
night('Trade price','gym','B Q S:gate L S:albie G:gate P C:reece S:gate S:albie',null,'gate')
night('Three little words','hall','P B G:albie C:gate S:dev Q S:reece','albie','reece')
night('A minute on the clock','gym','B P S:dev L G:gate C:dev S:maurice Q S:maurice S:dev',null,'dev')
night('The draw','hall','B S:gate G:maurice Q C:dev S:albie L','maurice','dev')
night('Tea money','gym','Q B S:toby P G:dev S:harry C:toby L S:reece S:harry',null,'toby')
night('Last bus home','hall','G:maurice B Q S:harry C:gate P S:dev','toby','gate')
night('South of the river','hall','P S:dev B G:harry L C:toby S:reece',s=>win(s,7)?'harry':'dev','reece')
night('A door on the latch','cellar','B L S:pavel Q G:harry C:gate','pavel','gate',410)
night('Night work','cellar','B S:archie P L C:pavel S:teo',s=>s.flags.door==='corner'?'nabil':'archie','teo',550)
night('Fifteen','gym','P G:pavel B Q S:teo C:teo L S:gate S:dev S:reece',null,'teo')
night('Last orders','cellar','B G:nabil S:archie Q C:teo S:pavel',s=>s.flags.return==='walk'?'gate':'teo','gate',780)
night('Blue suit','gym','P B S:joss S:gate G:sully C:joss L Q S:reece S:sully',null,'sully')
night('The small print','show','Q G:teo P S:reece C:joss B','sully','reece',1250)
night('Four corners','show','P S:gate B L G:dev S:teo',s=>win(s,14)?'joss':'harry','gate',1450)
night('Southbound','gym','B S:coast L G:joss P C:coast Q S:lewis S:joss S:lewis',null,'coast')
night('The opening act','show','Q S:coast G:sully B','lewis','coast',1850)
night('Window seat','show','S:teo B C:lewis P',s=>s.flags.corner==='away'?'farid':'coast','teo',2300)
night('Margins','gym','G:lev P S:owen S:farid B Q C:owen L S:grey S:grey',null,'grey')
night('Box office','show','P S:lev G:owen Q','grey','lev',2800)
night('Flowers','show','C:grey B S:coast P',s=>win(s,20)?'owen':'farid','coast',3150)
night('The favourite','big','P C:grey','tony','grey',4800)
night('Short notice','gym','B Q S:santi G:mace S:lev P C:bird L S:farid S:lev',null,'mace')
night('What you saw','show','S:farid Q G:mace C:lev',s=>s.flags.audit==='ask'?'mace':'lev','mace',3750)
night('House rules','gym','L S:dev G:bird S:lev B C:gate P S:grey Q S:dev',null,'dev')
night('Early doors','show','B S:coast Q C:grey',s=>s.flags.bury==='sign'?'dari':'santi','coast',4350)
night('The back stairs','big','P G:bird',s=>s.flags.meet==='ring'&&s.flags.protect!=='paper'?'reece':'bird','bird',7200)
night('Other people’s keys','gym','B P G:gate L S:dev S:grey Q C:grey S:albie S:dev',null,'gate')
night('On the meter','hall','L P S:lewis C:dev','north','dev',1550)
night('Thin walls','gym','B S:farid Q G:iyad C:north P S:teo L S:luke S:luke',null,'farid')
night('Sunday best','hall','P L S:north Q',s=>win(s,29)?'iyad':'coast','north',2100)
night('Second service','show','G:luke S:santi',s=>win(s,31)?'luke':'santi','santi',3600)
night('The visitors','gym','Q S:luke G:vale S:rook L S:atlas C:vex B P S:flint',null,'rook')
night('Red corner','show','B P',s=>s.flags.list==='long'?'vex':'flint','vex',5250)
night('Names on paper','show','Q G:atlas',s=>win(s,34)?'atlas':'rook','atlas',6700)
night('The other semi','big','',s=>win(s,35)?'vale':'dari','dari',8700)
night('In the room','gym','B G:vale Q S:rook C:joss L P S:coast S:bird S:vale',null,'vale')
night('Terms','big','',s=>s.flags.bill==='home'?'north':'bird','bird',9400)
night('Weigh-in','gym','P B S:dev Q S:joss G:vale C:rook L S:lewis S:dev',null,'dev')
night('Twelve bells','big','',s=>finalCard(s).id,'marcus',16000,12)
export const nights=programs
export const win=(s,n)=>s.history[n-1]?.result==='win'
export const card=s=>nights[s.episode]
export function finalCard(s){
 // A sporting qualification can be lost. Even with a terrible record the
 // last night has its own opponent and a reason to be fought.
 const earned=win(s,36)&&win(s,38)&&s.record.pro.w>=5
 if(earned&&s.flags.terms!=='refuse')return {id:'marcus',label:'Title fight',title:true}
 if(s.flags.terms==='refuse'||s.flags.rival==='friends'||s.record.pro.w>=3)return {id:'marcus',label:'Benefit exhibition',title:false}
 return {id:'albie',label:'Club benefit',title:false}
}
export function venue(s){
 const e=card(s)
 if(!e)return ''
 if(e.n===12&&s.flags.return==='walk'||e.n===40&&finalCard(s).id==='albie')return 'hall'
 return e.place
}
export function roomName(s){
 const n=card(s)?.n,key=venue(s)
 if(n===18&&s.flags.corner==='away')return 'Manchester'
 if(key==='gym'&&(n>28||n===28&&s.round>=4))return 'Training room'
 if(key==='gym'&&n===16&&s.flags.lease==='move'&&s.round>=4)return 'Church hall'
 return venues[key]
}
export function opponentId(s){
 const e=card(s)
 if(!e)return ''
 return (typeof e.vs==='function'?e.vs(s):e.vs)||e.partner
}
export const levelNames={amateur:'Easy',club:'Club',pro:'Pro'}
// Only completed contests affect matchmaking. A drill, reload or bad
// exchange during a fight must never move the goalposts. The level that
// actually ran goes on the card, so a move always starts a new sample.
// Older cards with no scores use the results alone.
// One point of score margin equals one ordinary round, two with a knockdown.
export function levelOf(s){
 if(s.difficulty!=='story')return s.difficulty
 const bouts=s.history.filter(r=>r.lane!=='camp'&&r.level&&!r.mixed)
 if(!bouts.length)return 'amateur'
 const current=bouts.at(-1).level
 const restart=bouts.findLastIndex(r=>r.level!==current)
 const last=bouts.slice(Math.max(restart+1,bouts.length-4)),n=last.length
 const prev=bouts[restart]?.level
 const returning=current==='amateur'?prev==='club':prev==='pro'
 const losses=last.filter(r=>r.result==='loss').length
 const points=last.reduce((t,r)=>t+(r.result==='win'?1:r.result==='draw'?.5:0),0)
 function margin(a){
  let count=0,delta=0
  for(const r of a){
   const rounds=nights[r.night-1]?.fights
   if(!rounds||!Number.isFinite(r.us+r.them))return null
   count+=rounds;delta+=r.us-r.them
  }
  return delta/count
 }
 const recent=margin(last)
 if(current!=='amateur'){
  const latest=margin(last.slice(-1)),two=margin(last.slice(-2))
  const setback=latest!=null&&latest < -1
  const roughPair=n>=2&&two!=null&&two<=-.65&&last.slice(-2).every(r=>r.result==='loss')
  const losingStreak=n>=3&&last.slice(-3).every(r=>r.result==='loss')
  const roughRun=losingStreak||losses>=3&&(recent==null||recent<=-.15)||n===3&&points<=.5
  if(setback||roughPair||roughRun)return current==='pro'?'club':'amateur'
 }
 if(n<(returning?4:3)||points/n<.75)return current
 const needed=(current==='amateur'?40:45)+(returning?15:0)
 if(recent!=null&&100*recent<needed)return current
 if(current==='amateur')return 'club'
 if(current==='club'&&n>=4&&(s.episode>=19||s.episode>=12&&recent!=null&&recent>=.7))return 'pro'
 return current
}
export function category(s){
 const e=card(s)
 if(!e?.fights)return 'camp'
 if(e.n===40&&!finalCard(s).title||e.n===12&&s.flags.return==='walk')return 'exhibition'
 if(e.n<9)return 'amateur'
 if(e.n<=12)return 'underground'
 return 'pro'
}
export function roundSpec(s){
 const e=card(s)
 if(!e||s.round>=e.total)return null
 const code=e.work[s.round],rival=opponentId(s)
 const [t,id]=code?.split(':')||['F',rival]
 const kind=t==='F'?'fight':types[t]
 if(!kind||!stations[kind]||id&&!Object.hasOwn(fighters,id))throw Error('Invalid workout in session '+e.n)
 const who=id||e.partner||rival
 const last=s.reports.findLast(x=>x.vs===who&&x.memory&&['fight','spar'].includes(x.kind))
 const level=levelOf(s),a=s.seed^(e.n*1262039+s.round*359779)
 // Retry the same scheduled round with the same initial conditions.
 const focus=kind==='spar'?e.n===1?'open':sparFocus(s.reports.reduce((n,r)=>n+(r.kind==='spar'),0)):null
 return {rival:who,kind,focus,seconds:s.seconds,number:s.round+1,seed:a>>>0,pattern:(a>>>0)%23,
  intro:e.n===1&&level==='amateur',
  fightRound:kind==='fight'?s.round-e.work.length+1:0,
  ...(kind==='fight'&&s.round===e.total-1?{final:true}:{}),
  plan:kind==='fight'?fightPlan(s.round?s.reports.slice(-s.round):[],e.fights):null,
  rematch:last?.memory||null,level,place:kind==='fight'?venue(s):'gym',
  title:kind==='fight'?opponent(who).name:stations[kind].label}
}
export function nextName(s){
 const r=roundSpec(s)
 if(!r)return ''
 const next=work[r.focus]||stations[r.kind]
 return ['spar','counter','guard'].includes(r.kind)?next.label+' · '+opponent(r.rival).name:r.title
}
