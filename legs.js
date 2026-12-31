// What the kick detector knows about the legs, for the hand detector. During a
// kick the arms swing for balance. The arm on the kicking side swings down
// and out, and its way home right after the landing looks like a punch too.
// A punch already on its way when the foot leaves the floor still counts, and
// so does any punch thrown while a foot is up without a kick.
const LEAD=150,HOME=240,HUNG=330
export const withLegs=Policy=>class extends Policy{
 update(signal,triggers){
  const {t,arms,legs}=signal
  if(!arms||!legs?.ready)return super.update(signal,triggers)
  const {chamber,landedAt}=legs,kick=chamber?.kicked,landed=landedAt!=null&&t-landedAt<HOME
  this.hung??=[-Infinity,-Infinity]
  arms.forEach((a,i)=>{if(a.yHead>.8&&a.xHead>.65)this.hung[i]=t})
  if(kick)this.kicking=chamber.leg==='left'?0:1
  if(!kick&&!landed)return super.update(signal,triggers)
  const saved=this.sides.map(s=>({...s})),i=super.update(signal,triggers)
  if(i<0||!(kick?t-chamber.since>LEAD:i===this.kicking&&t-this.hung[i]<HUNG))return i
  if(signal.audit)signal.audit[i].veto=kick?'kicking':'arm coming home'
  Object.assign(this.sides[i],{last:saved[i].last,low:Math.min(saved[i].low,arms[i].q)})
  return -1
 }
}
