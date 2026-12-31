// The camera sometimes catches only part of a real punch. One poorly seen
// stroke among full ones still counts. A run of them is fidgeting.
const doubtful=new Set(['lowVisibility','spike','reach','shortStroke','shortSeries','slow','lowCommitment'])
export class Effort{
 constructor(){this.recent=[]}
 counts({weak,decision}){
  const full=!weak||!decision.weakReasons.some(k=>doubtful.has(k))
  const real=full||this.recent.filter(Boolean).length>=2
  this.recent=[...this.recent,full].slice(-3)
  return real
 }
}
