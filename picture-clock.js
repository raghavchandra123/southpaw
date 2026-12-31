// A round moves on only when a camera picture arrives, and those come
// unevenly. The drawn fight runs on between them, so it never stands still.
// Nothing that scores reads this clock.
const RUN_ON=180,RECENT=2000
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
export class PictureClock{
 constructor(){this.reset()}
 reset(){this.arrivals=[];this.at=null;this.late=0;this.shown=null;this.seen=null}
 // `late` is how much longer this picture took than the quickest one lately.
 // Counting it in keeps the pace through a hold-up and the burst after it.
 step(media,at){
  this.arrivals=this.arrivals.filter(a=>at-a.at<RECENT)
  this.arrivals.push({at,delay:at-media})
  this.late=at-media-Math.min(...this.arrivals.map(a=>a.delay))
  this.at=at
 }
 read(game,t){
  if(this.at===null)return game.time
  const due=game.time+clamp(t-this.at+this.late,0,RUN_ON)
  const dt=this.seen===null?0:Math.max(0,t-this.seen)
  const from=this.shown??due
  let next=clamp(from+dt+clamp(due-from-dt,-.5*dt,.5*dt),game.time,game.time+RUN_ON)
  // The round decides when his punch arrives, on the picture that shows my guard.
  if(game.phase==='windup'||game.phase==='feint')next=Math.min(next,Math.max(game.time,from,game.until-1))
  this.seen=t
  return this.shown=next
 }
}
