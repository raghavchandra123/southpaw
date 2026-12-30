// Match a measured fist to the last completed canvas draw prior to that
// camera exposure, on the Mac's clock. This is not the projector scanout.
// Never pick the more favourable of two outcomes or delay a strike.
export class RingHistory {
 constructor(){this.reset()}
 reset(){
  this.draws=[]
  this.samples=[]
  this.grant=null
  this.unpainted=null
 }
 defended(e){
  if(!['block','dodge'].includes(e.type)||!Number.isFinite(e.at))return
  const duration=e.type==='dodge'?1160:840
  this.unpainted={until:e.at+duration,duration}
 }
 paint(map,drawAt,guard,game){
  if(!map||!Number.isFinite(drawAt)){this.reset();return}
  const last=this.draws.at(-1)
  if(last&&(last.map.width!==map.width||last.drawAt>=drawAt))this.reset()
  // Start with the first rendered defense. Animation intervals are on
  // the Mac clock and the opportunity can only be consumed once in Spar.
  if(this.grant?.until!==game?.counterUntil)this.grant=null
  if(game?.bonus&&!this.grant){
   // A burst of two camera packets may arrive between paints. Grant the
   // full response only for a new, unseen defense. A pause, resize or
   // stream reset cannot restart an already visible opportunity.
   const fresh=this.unpainted&&Math.abs(this.unpainted.until-game.counterUntil)<=.51
   const remaining=fresh?this.unpainted.duration:Math.min(game.fromDodge?1160:840,game.counterUntil-game.time)
   this.grant={until:game.counterUntil,drawAt,end:drawAt+remaining}
  }
  this.unpainted=null
  this.draws.push({map,drawAt,guard:guard?.slice(),grant:game?this.grant:undefined})
  while(this.draws.length>64||drawAt-this.draws[0].drawAt>310)this.draws.shift()
 }
 sample(mediaMs,capture,at,latest){
  const valid=Number.isFinite(capture)&&Number.isFinite(at)&&capture<=at&&at-capture<=225
  const preceding=valid&&this.draws.findLast(d=>d.drawAt<=capture)
  const use=preceding&&capture-preceding.drawAt<=60
  const now=this.draws.at(-1)
  const frame=use?preceding:now?.map===latest?now:{map:latest}
  const sample={...frame,mediaMs,basis:use?'capture':'latest',capture:valid?capture:null}
  if(use&&frame.grant!==undefined){
   const g=frame.grant
   sample.counter=g&&capture<g.end?{until:g.until,elapsedMs:capture-g.drawAt,remainingMs:g.end-capture}:null
  }
  this.samples.push(sample)
  if(this.samples.length>6)this.samples.shift()
  return sample
 }
 resolve(measuredAt,latest){
  // A high-rate strike can use its first, second or final observation.
  // For uncalibrated clocks leave the original decision-time behavior.
  const sample=this.samples.findLast(s=>s.mediaMs===measuredAt)
  if(sample?.basis==='capture')return sample
  const d=this.draws.at(-1)
  return {map:latest,basis:'latest',...(latest&&d?.map===latest?d:{})}
 }
}
