// Predict a repeated, unsolicited change of level. This only controls
// timing BEFORE the windup. Move at a different time and the read fails.
// Exclude repeated reactions to actual incoming punches.
export class HeadRhythm{
 constructor(){this.moves=[]}
 see(t,active){
  const a=this.moves,last=a.at(-1)
  if(last&&t-last.t<380)return
  if(last&&t-last.t>2100)a.length=0
  a.push({t,active})
  if(a.length>6)a.shift()
 }
 plan(t,usual,lo,hi,intent=.5){
  const a=this.moves
  if(a.length<6||a.filter(m=>!m.active).length<2)return null
  const at=a.at(-1).t
  const period=(at-a[0].t)/(a.length-1)
  if(t-at>period*1.28||period<685||period>1940)return null
  for(let j=1;j<a.length;j++){
   if(Math.abs(a[j].t-a[j-1].t-period)>period*.185)return null
  }
  let best=null
  for(let i=0;i<5;i++){
   const start=at-t+i*period
   const target=Math.min(.885*period,Math.max((.66+.14*intent)*period,675+92*intent))
   const duration=Math.max(lo,Math.min(hi,start+target))
   if(duration-start<606||duration-start>period-96||Math.abs(duration-usual)>530)continue
   if(!best||Math.abs(duration-usual)<Math.abs(best-usual))best={duration,period}
  }
  return best
 }
}
