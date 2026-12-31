// Extra movement for a huge hit. It is only ever drawn. The map that judges
// punches keeps the same shape and timing with or without it.
const ease=n=>{const u=Math.min(1,Math.max(0,n));return u*u*(3-2*u)}

// Full within two frames, held for about five, then released. The hold reads
// as a beat of slow motion while the round clock and tracking run on.
export const snap=age=>age>=0?ease(age/28)*(1-ease((age-112)/200)):0

export const sway=age=>age>=0?ease(age/70)*Math.cos(Math.max(0,age-70)*.0075)*Math.exp(-Math.max(0,age-70)/240):0

// One push towards the opponent and back. Repeated oscillation and stacked
// pushes are what make a large projected picture uncomfortable.
export class Nudge{
 constructor(still){this.still=still;this.last=-Infinity}
 hit(el,side,t){
  if(this.still()||t-this.last<650)return
  this.last=t
  const at=(x,scale)=>`translateX(${x}%) scale(${scale})`
  el.animate([{transform:'none'},{transform:at(side*.6,1.026),offset:.16},{transform:at(side*.5,1.022),offset:.4},{transform:'none'}],{duration:300,easing:'ease-out'})
 }
}
