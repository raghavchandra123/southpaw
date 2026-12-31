import {sizeOf} from '../body-scale.js?v=60'
// Experimental 2D projected pace. Outputs are uncalibrated unless the caller
// supplies separate scale factors fitted on OTHER channels. No damage use.
// Frame coordinates in units of image width. Unmirrored x right, y down.
const finite=Number.isFinite
export function fistSample(f={},hand){
 const {t,p,aspect}=f
 if(!finite(t)||!p||!finite(aspect)||!(aspect>0)||!['left','right'].includes(hand))return null
 const i=Number(hand==='right')
 if(![11,12,13+i,15+i,17+i,19+i].every(j=>finite(p[j]?.[0])&&finite(p[j]?.[1])))return null
 const pt=j=>[p[j][0],p[j][1]/aspect]
 const L=pt(11),R=pt(12),W=pt(15+i),a=pt(17+i),b=pt(19+i)
 const F=[(a[0]+b[0])/2,(a[1]+b[1])/2]
 const width=Math.hypot(L[0]-R[0],L[1]-R[1])
 const size=sizeOf(f)
 if(width<.04*size||width>1)return null
 return {t,W,F,width,size,visibility:Math.min(p[15+i][3]??1,p[13+i][3]??1)}
}
function center({t,width:w,size=1,W,F,visibility}){
 if(w<.04*size||w>1||!finite(w)||!finite(visibility)||![W?.[0],W?.[1],F?.[0],F?.[1]].every(finite))return null
 const dx=F[0]-W[0],dy=F[1]-W[1]
 const scale=.80*Math.min(1,.5*w/Math.max(1e-5,Math.hypot(dx,dy)))
 return {x:W[0]+dx*scale,y:W[1]+dy*scale,t,w,visibility}
}
function at(path,t){
 const i=path.findIndex(x=>x.t>=t)
 if(i===0||i<0)return null
 const a=path[i-1],b=path[i],f=(t-a.t)/(b.t-a.t)
 return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,w:a.w+(b.w-a.w)*f}
}
// Pass only one hand's samples and the trigger preceding this punch on
// the same hand. No additional camera frame is requested for this estimate.
export function projected(history,trigger,settled,previous=-Infinity,{peakScale=1,blendScale=1}={}){
 if(!Array.isArray(history)||!finite(trigger)||!finite(settled)||settled<trigger||
    settled-trigger>180||!(finite(previous)||previous===-Infinity)||
    ![peakScale,blendScale].every(x=>finite(x)&&x>0))return null
 const path=[]
 for(const r of history){
  if(!finite(r?.t)||r.t>settled||r.t<settled-630)continue
  const s=center(r)
  if(!s||s.t<=(path.at(-1)?.t??-Infinity))return null
  if(path.length&&s.t-path.at(-1).t>145)path.length=0
  path.push(s)
 }
 const latest=path.at(-1)
 if(path.length<4||latest.t-path[0].t<245||settled-latest.t>110)return null
 let best=null
 for(let i=0;i<path.length-1;i++){
  const a=path[i]
  if(a.visibility<.25||a.t<previous+20)continue
  for(let j=i+1;j<path.length;j++){
   const b=path[j],dt=b.t-a.t
   if(dt<65||dt>265||b.t<trigger-40||b.visibility<.25)continue
   const dx=(b.x-a.x)/a.w,dy=(b.y-a.y)/a.w
   const raw=Math.hypot(dx,dy)*1000/Math.max(100,dt)
   if(!best||raw>best.raw)best={raw,dx,dy,start:a.t,end:b.t,dt}
  }
 }
 if(!best)return null
 const before=at(path,latest.t-100)
 const last100=Math.hypot(latest.x-before.x,latest.y-before.y)*10/before.w
 return {...best,last100,peakEstimate:best.raw*peakScale,blendEstimate:(last100+best.raw)*.5*blendScale}
}
