import assert from 'node:assert/strict'
import test from 'node:test'
import {Hands} from '../current.js'

const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k),ease=k=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,k)))
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a))
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
// Metres from the hips, y down, z away from the camera. Arm joints are for
// the player's left side and mirrored for the right.
const guard={elbow:[.2,-.26,-.12],wrist:[.09,-.57,-.27]},carried={elbow:[.24,-.22,.03],wrist:[.13,-.22,-.23]}
const paths={
 straight:[[0,carried],[150,{elbow:[.17,-.61,-.28],wrist:[.04,-.7,-.53]}],[185,{elbow:[.17,-.61,-.28],wrist:[.04,-.7,-.53]}],[400,carried]],
 uppercut:[[0,guard],[150,{elbow:[.23,-.22,-.02],wrist:[.17,-.02,-.2]}],[270,{elbow:[.17,-.34,-.24],wrist:[.05,-.62,-.32]}],[310,{elbow:[.17,-.34,-.24],wrist:[.05,-.62,-.32]}],[520,guard]],
}
function arm(path,t){
 if(t<0||t>=path.at(-1)[0])return path[0][1]
 const k=path.findIndex(p=>p[0]>t),[a,A]=path[k-1],[b,B]=path[k],s=ease((t-a)/(b-a))
 return {elbow:mix(A.elbow,B.elbow,s),wrist:mix(A.wrist,B.wrist,s)}
}
function session(kind,{height,far=2.1,fps=19,count=8}){
 const eye=[0,height,-far],Z=unit(sub([0,-.45,0],eye)),X=unit(cross([0,1,0],Z)),Y=cross(Z,X),aspect=9/16,frames=[]
 for(let t=0;t<1500+count*1100;t+=1000/fps){
  const j=Math.floor((t-1500)/1100),pts=Array.from({length:33},()=>[0,-.5,0])
  pts[0]=[0,-.75,-.1];pts[7]=[.07,-.74,0];pts[8]=[-.07,-.74,0]
  for(const i of [0,1]){
   const s=i?-1:1,{elbow,wrist}=arm(paths[kind],t>=1500&&j%2===i?t-1500-j*1100:-1),set=(n,[x,y,z])=>{pts[n+i]=[s*x,y,z]}
   set(11,[.19,-.52,0]);set(13,elbow);set(15,wrist)
   const out=unit(sub(wrist,elbow))
   for(const [n,w] of [[17,.03],[19,-.03],[21,-.03]])set(n,[wrist[0]+out[0]*.09+w,wrist[1]+out[1]*.09,wrist[2]+out[2]*.09])
   set(23,[.12,0,0]);set(25,[.13,.42,-.04]);set(27,[.14,.84,0])
  }
  const world=pts.map(p=>[dot(p,X),dot(p,Y),dot(p,Z)])
  const p=pts.map((v,n)=>{const q=sub(v,eye),z=dot(q,Z),f=.95/z;return [.5+dot(q,X)*f/aspect,.4+dot(q,Y)*f,world[n][2]*f/aspect,.99]})
  frames.push({t,p,world,aspect})
 }
 return frames
}
function styles(kind,view){
 const d=new Hands()
 return session(kind,view).flatMap(f=>d.update(f).events.filter(e=>e.type==='strike').map(e=>e.style))
}
const share=(list,name)=>list.filter(s=>s===name).length/list.length

test('a straight thrown from chest height is not an uppercut because it rises in the picture',()=>{
 for(const height of [-.4,.1,.5]){
  const seen=styles('straight',{height})
  assert(seen.length>=7,`${height}: ${seen}`)
  assert.equal(share(seen,'straight'),1,`${height}: ${seen}`)
 }
})
test('a dropped and scooped fist is still an uppercut from a low phone',()=>{
 for(const height of [-.4,.1,.3]){
  const seen=styles('uppercut',{height})
  assert(seen.length>=7,`${height}: ${seen}`)
  assert(share(seen,'uppercut')>=.8,`${height}: ${seen}`)
 }
})
