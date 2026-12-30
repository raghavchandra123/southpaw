// The thread resolves from decisions that precede the match, not a
// reaction time test while somebody is trying to catch their breath.
export function outcomeO(g){
 const onFile=g.concern==='official'||g.callOwen==='ask'
 const support=g.owen==='sit'||g.answerO==='no'
 if(g.late==='object'&&onFile||onFile&&support&&g.late==='family')return 'home'
 return onFile||support||g.late==='object'?'ward':'lost'
}
export function sourceCount(g){
 return +(g.protect==='paper')+ +(g.voice==='send')+ +(g.receipt==='copy')+ +(g.source==='me')+
  +(g.grey==='share')+ +(g.audit==='ask')+ +(g.bury==='refuse')
}
export function witness(g){
 // Qualification depends on what happened before the interview. Later
 // changes in a relationship cannot take a statement back.
 if(g.witness==='mate')return (g.friend==='wrong'||g.bury==='sign'||g.protect==='quiet')&&
  (g.rentR==='testify'||g.pass==='badge'||g.newborn==='night')?'mate':'none'
 if(g.witness==='coach')return g.apology==='stay'||g.walk==='carry'||g.lead==='both'||g.parcel==='take'?'coach':'none'
 return 'none'
}
export function dossier(g){
 return sourceCount(g)+ +(g.copies==='both')+ +(g.tape==='copy')+ +(witness(g)!=='none')+
  +(g.red==='give')+ +(g.ledger==='press')+ +(g.release==='all')
}
export function eligible(s){
 return s.history[35]?.result==='win'&&s.history[37]?.result==='win'&&s.record.pro.w>=5
}
export function finding(g){
 const n=dossier(g)
 if(n>=7&&g.ledger==='press'&&g.release==='all')return 'trial'
 if(n>=5&&g.release==='all'||n>=6&&g.ledger==='press'||n>=9&&witness(g)!=='none')return 'ban'
 if(n>=4||g.ledger==='press')return 'fine'
 return 'quiet'
}
