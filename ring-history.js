// Match a measured fist to the last completed canvas draw prior to that
// camera exposure, on the Mac's clock. This is not the projector scanout.
// Never pick the more favourable of two outcomes or delay a strike.
const OLDEST=600,HELD=120
// Whether a picture can have been taken when the shared clock says it was.
export const timely=(capture,at)=>Number.isFinite(capture)&&Number.isFinite(at)&&capture<=at&&at-capture<=OLDEST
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
  while(this.draws.length>160||drawAt-this.draws[0].drawAt>OLDEST+HELD+30)this.draws.shift()
 }
 // Use the very same cutoff as a camera strike. A keyboard round has
 // no camera history, so its opening follows the simulation clock.
 opening(game,at){
  if(!game?.counterUntil||game.done)return 0
  const g=this.grant
  const left=g?.until===game.counterUntil?g.end-at:game.counterUntil-game.time
  return Math.min(1,Math.max(0,left/(game.fromDodge?1160:840)))
 }
 sample(mediaMs,capture,at,latest){
  const valid=timely(capture,at)
  const preceding=valid&&this.draws.findLast(d=>d.drawAt<=capture)
  // During a brief slow redraw the last completed picture still fills
  // the screen. Allow up to 120 ms for that picture, independently of
  // transport delay. Longer holds, a resize or a stream gap invalidate it.
  const use=preceding&&capture-preceding.drawAt<=HELD
  const now=this.draws.at(-1)
  const frame=use?preceding:now?.map===latest?now:{map:latest}
  const sample={...frame,mediaMs,basis:use?'capture':'latest',capture:valid?capture:null}
  // A prolonged stall invalidates the old silhouette, but the timestamp is
  // still usable. A later defense cannot be borrowed by an earlier fist.
  const clock=use?frame:valid?now:null
  if(clock?.grant!==undefined){
   const g=sample.grant=clock.grant
   sample.counter=g&&capture>=g.drawAt&&capture<g.end?
    {until:g.until,elapsedMs:capture-g.drawAt,remainingMs:g.end-capture}:null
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
  const result={map:latest,basis:'latest',...(latest&&d?.map===latest?d:{})}
  if(sample?.counter!==undefined){
   result.capture=sample.capture
   result.counter=sample.counter
   result.grant=sample.grant
  }
  return result
 }
}
