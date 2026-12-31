// A player may lean over their phone to start it and then take several steps
// back. Refit from an already observed, stable window. Continue delivering
// strikes during that window, without an extra countdown or a second player.
import {Hands as CoreHands} from './hands.js?v=60'
import {sizeOf} from './body-scale.js?v=60'
const median=xs=>xs.sort((a,b)=>a-b)[xs.length>>1]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const good=(p,i)=>p?.[i]?.slice(0,2).every(Number.isFinite)&&(p[i][3]??1)>.33
function body(frame){
 const {p,aspect=1,t}=frame
 if(!Number.isFinite(t)||!(aspect>0&&aspect<6)||![0,11,12].every(i=>good(p,i)))return
 const w=Math.hypot(p[11][0]-p[12][0],(p[11][1]-p[12][1])/aspect)
 if(w<.055*sizeOf(frame)||w>.94)return
 return {t,x:p[0][0],y:p[0][1]/aspect,w,frame}
}
export class Hands extends CoreHands {
 reset(){
  super.reset()
  this.recent=[];this.lastArm=null;this.shift=null;this.anchorTime=null
 }
 clear(){
  super.clear()
  this.recent=[];this.shift=null;this.lastArm=null
 }
 rescale(a){
  const {t}=a,b=this.base
  if(!b||this.last==null||t<=this.last||t-this.last>360){
   this.recent=[];this.shift=null
   return
  }
  const far=a.w/b.w<.72||a.w/b.w>1.42
  const shifted=Math.abs(a.x-b.nose[0])>.63*b.w||Math.abs(a.y-b.nose[1])>.48*b.w
  if(!far&&!shifted){this.shift=null;this.recent=[];return}
  this.shift??=t
  this.recent.push(a)
  while(this.recent.length&&this.recent[0].t<t-1150)this.recent.shift()
  if(t-this.shift<(far?990:1850)||this.recent.length<7||t-this.recent[0].t<760)return
  const center={x:median(this.recent.map(p=>p.x)),y:median(this.recent.map(p=>p.y))}
  const w=median(this.recent.map(p=>p.w))
  const stable=this.recent.filter(p=>Math.abs(p.w-w)<.23*w&&distance(center,p)<.25*w)
  if(stable.length<.78*this.recent.length||distance(center,a)>.24*w||Math.abs(a.w-w)>.2*w)return
  if(this.sides.some(q=>t-q.last<380))return
  const starter=new CoreHands()
  for(const r of this.recent)starter.update(r.frame)
  if(!starter.base)return
  this.base=starter.base;this.anchorTime=t
  this.clear()
 }
 update(frame){
  const a=body(frame)
  if(frame.turned){this.recent=[];this.shift=null}
  else if(a)this.rescale(a)
  const r=super.update(frame)
  if(!r.ready)return r
  if(this.anchorTime===frame.t){r.recentered=true;r.calibration=this.base}
  const [left,right,top,bottom]=frame.edges||[0,1,0,1]
  const visible=[15,16].map(i=>good(frame.p,i)&&frame.p[i][0]>left-.06&&frame.p[i][0]<right+.06&&frame.p[i][1]>top-.06&&frame.p[i][1]<bottom+.06)
  const bothOut=visible.every(x=>!x)
  if(!bothOut||this.lastArm==null)this.lastArm=frame.t
  if(bothOut&&frame.t-this.lastArm>540){
   r.note='Both hands out of view'
   r.framing='Step back'
   if(frame.t-this.lastArm>1350){
    r.guard=[false,false];r.duck=false;r.lean=0
    r.valid=r.ready=false
   }
  }
  return r
 }
}
