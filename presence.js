import {stand} from './stance.js?v=60'
// A roundhouse turns the body for up to 870 ms, so only a longer turn means that
// the player has gone. On his back he must not start the clock again either, so
// away from play one turned picture is enough to wait for a steady front view.
const AWAY=1000,BACK=350,HOLE=500
const median=a=>[...a].sort((x,y)=>x-y)[a.length>>1]
function read({p,world,aspect}){
 if(!p?.[0]||![11,12,23,24].every(i=>p[i])||Math.min(p[11][3]??1,p[12][3]??1)<.4)return null
 const torso=(p[23][1]+p[24][1]-p[11][1]-p[12][1])/2
 if(!(torso>.03))return null
 // In metres, so a step back is not taken for bending down. Of a foot outside
 // the picture the tracker makes up a place, often close to the hips.
 const feet=[27,28].filter(i=>world?.[i]&&(p[i]?.[3]??1)>=.5)
 const tall=feet.length?Math.max(...feet.map(i=>world[i][1]))-world[0][1]:null
 return {width:(p[11][0]-p[12][0])*aspect/torso,tall}
}
export class Presence{
 constructor(){this.reset()}
 reset(){this.rows=[];this.since=this.here=this.last=null;this.away=this.back=false;this.why=null}
 get turning(){return this.away||this.since!==null}
 usual(k){const v=this.rows.map(r=>r[k]).filter(x=>x!==null);return v.length>20?median(v):null}
 low(b){return b.tall!==null&&b.tall<.7*this.usual('tall')}
 // `why` is what he was last seen doing, 'turned' or 'low'. `back` marks the one
 // picture on which he counts as facing the camera again. A turn is only timed
 // once the foot of a kick is back on the floor.
 update(f,t,boxing,kicking=false){
  const was=this.away,away=this.watch(f,t,boxing,kicking)
  this.back=was&&!away
  if(!away)this.why=null
  return away
 }
 watch(f,t,boxing,kicking){
  if(this.last!==null&&!(t-this.last>=0&&t-this.last<=HOLE))this.since=this.here=null
  this.last=t
  const b=read(f)
  if(!b){this.since=this.here=null;return this.away}
  if(boxing&&!this.away){
   const turned=b.width<0||b.width<.25*this.usual('width')
   if(turned||this.low(b)){
    if(kicking||this.since===null)this.since=t
    if(t-this.since>=AWAY){this.away=true;this.here=null;this.why=turned?'turned':'low'}
   }else{
    this.since=null
    if(!(t-this.rows.at(-1)?.t<40))this.rows.push({t,...b})
    while(t-this.rows[0].t>6000)this.rows.shift()
   }
   return this.away
  }
  this.since=null
  const turned=stand(f).place==='turned'||b.width<0
  if(turned||this.away&&this.low(b)){this.away=true;this.here=null;this.why=turned?'turned':'low'}
  else if(this.away){
   this.here??=t
   if(t-this.here>=BACK){this.away=false;this.here=null}
  }
  return this.away
 }
}
