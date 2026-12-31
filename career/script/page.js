import {nights,card,win,opponentId,finalCard,roundSpec} from '../calendar.js?v=60'
import {preview,scorecard,currentRounds,ending} from '../career.js?v=60'
import {opponent} from '../../fighters.js?v=60'

// Short pages are composed at the bell so a result, an old promise or a
// different corner can change the conversation. No future page is rendered.
export const cast={
 d:['Danny Mercer',0], f:['Frank Delaney',1], r:['Reece Donovan',2], m:['Marcus Cole',3],
 j:['Jamie Mercer',4], l:['Leila Hassan',5], v:['Vincent Shaw',6], a:['Asha Bell',7],
 n:['',-1], b:['Len Mercer',8], y:['Nina',9], o:['Owen Griffiths',10], k:['Mick Bird',11],
 x:['Across the ring',-1], u:['Ringside',-1], z:['Danny · Earlier',0]
}
export const places={
 gym:['a',0,'The Arches'], street:['a',1,'East London'],home:['a',2,'Home'],locker:['a',3,'Changing room'],
 hall:['b',0,'Town Hall'],cafe:['b',1,'Vera’s'],cellar:['b',2,'The Exchange'],river:['b',3,'The river'],
 office:['c',0,'Shaw Sports'],paper:['c',1,'The Borough'],park:['c',2,'Lower level'],arena:['c',3,'Crown Arena']
}
export const line=(who,text)=>({who,text})
export function read(raw){
 if(!raw)return []
 return raw.split('|').map(part=>{
  const text=part.trim(),who=text[0]
  if(!Object.hasOwn(cast,who)||text[1]!==' '||text.length<=2)throw Error('Invalid dialogue line')
  return line(who,text.slice(2).trim())
 })
}
export const page=(where,raw,choice=null)=>({where,raw,choice})
export const ask=(id,left,right)=>({id,options:[left,right]})
export const pick=(value,label,reply,effects={},cost=0)=>({value,label,reply,effects,cost})
export function context(s){
 const bout=scorecard(s),all=currentRounds(s),e=card(s)
 const name=opponent(opponentId(s)).name
 const result=preview(s),ko=ending(s)&&all.at(-1)?.reason==='knockout'
 return {flags:s.flags,t:s.trust,w:n=>win(s,n),e,cash:s.cash,all,bout,
   n:e.n,session:s,prev:n=>s.history[n-1],previous:s.history.at(-1),last:all.at(-1),enemy:name,
   ko,score:ko?'Knockout':result.us+' to '+result.them,won:result.result==='win',draw:result.result==='draw',
   night:result,card:finalCard(s),up:bout.us>bout.them,behind:bout.us<bout.them,
   next:roundSpec(s),marks:s.milestones.length,chapter:n=>nights[n-1]}
}
