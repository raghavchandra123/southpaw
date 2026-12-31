import {least} from './body-scale.js?v=60'
// A high hook can finish in front of the cheek at a sparse cadence.
// Require the throwing elbow to reach shoulder height and a substantial
// sideways forearm. The other elbow stays down while the fist crosses.
export function highHook(history,i,a,b){
 if(!(a.cover&&a.q>.76&&b.q<.14&&a.vis>.72&&a.ev>.72&&b.ev>.65&&
      a.speed>5&&a.speed<20&&a.reach>.44&&a.reach<.83))return false
 const z=history.at(-1),p=z.arms[i],o=z.arms[1-i]
 const before=history.filter(r=>z.t-r.t>=55&&z.t-r.t<=240)
 if(!before.length)return false
 const w=Math.max(least(.055,z),z.w,...before.map(r=>r.w))
 if(!(p.ez3>.2&&p.u>.20*w&&p.v<.09*w&&p.u-p.x>.43*w&&o.v>.12*w&&
      Math.abs(p.ny)<.36*w&&Math.abs(p.v-p.y)<.62*w))return false
 return before.some(r=>{
  const q=r.arms[i],free=r.arms[1-i]
  return q.vis>.65&&q.ev>.65&&free.ev>.6&&q.v-p.v>.53*w&&q.nx-p.nx>.12*w&&p.reach-q.reach>.12&&
   Math.abs(o.v-free.v)<.16*w&&p.deep>=q.deep-.02
 })
}
