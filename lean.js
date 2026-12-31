// Where the head rests over the hips in this player's own stance. A bladed
// stance seen from a low camera sits to one side, so a slip one way would
// need far more movement than the other. Short movements barely count, and
// a quarter of the offset stays so the easier side does not become hard.
const cap=(v,m)=>Math.max(-m,Math.min(m,v))
export class Stance{
 constructor(){this.reset()}
 reset(){this.rest=0;this.seen=0;this.last=null}
 read(tilt,t,busy){
  const dt=this.last==null?0:Math.min(120,Math.max(0,t-this.last))
  this.last=t
  if(!busy){
   this.seen+=dt
   this.rest=cap(this.rest+cap(tilt-this.rest,.35)*dt/Math.min(6000,Math.max(800,this.seen)),.5)
  }
  return cap(tilt-.75*this.rest,1)
 }
}
