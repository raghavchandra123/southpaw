// Used by the card, corner and round history. A knockdown overrides the
// points only when one boxer has more of them than the other.
export const scored=r=>r.kind==='fight'||r.kind==='spar'&&r.focus==='open'
export const showCard=s=>s.episode!==39||s.round<6||s.flags.count==='show'||s.round===12
export function roundPoints(r){
 const wide=r.reason==='knockout'||r.reason==='stopped'||(r.dropsFor||0)!==(r.dropsAgainst||0)
 const loser=wide?8:9
 return r.won?[10,loser]:[loser,10]
}
export function ruling(r,full=false){
 if(!r||!scored(r))return ''
 if(r.reason==='knockout')return 'Knockout'
 const marks=r.judgeYou+' to '+r.judgeThem+' marks'
 const kd=(r.dropsFor||0)-(r.dropsAgainst||0)
 if(kd)return 'Knockdowns '+r.dropsFor+' to '+r.dropsAgainst+(full?'  ·  '+marks:'')
 if(r.judgeYou==null)return ''
 // Rounds saved before punches were counted were held to clean hits.
 const [n,what]=r.worked==null?[r.clean,'clean required']:[r.worked,'punches']
 if(n<r.minimum&&!r.won)return n+' of '+r.minimum+' '+what+(full?'  ·  '+marks:'')
 if(r.judgeYou===r.judgeThem)return r.judgeYou+' marks each  ·  damage tiebreak'
 return marks
}
// Defence used to need dodges the camera had seen. Every punch counts now.
export const movesLine=r=>r.moves==null?r.evades+' / '+r.needMoves+' evades':r.moves+' / '+r.needMoves+' moves'
