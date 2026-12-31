// After a quiet moment the link delivers what it held back, up to a second old.
// Punches judged on those pictures would count late, so play waits for fresh
// ones. Not for long, as a link can also become slower for good, and hardly at
// all when the pictures bear no date.
const EXTRA=200,LIMIT=1500,UNDATED=150,KEEP=90
export class Backlog{
 constructor(){this.lags=[];this.since=null;this.late=false}
 see(lag,at,playing){
  const usual=[...this.lags].sort((a,b)=>a-b)[this.lags.length>>1],dated=Number.isFinite(lag)
  if(playing&&dated){this.lags.push(lag);if(this.lags.length>KEEP)this.lags.shift()}
  if(playing||this.lags.length<10||dated&&lag<usual+EXTRA)this.since=null
  else this.since??=at
  return this.late=this.since!==null&&at-this.since<(dated?LIMIT:UNDATED)
 }
}
