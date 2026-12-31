import {least} from '../body-scale.js?v=60'
// Three arm trajectories for comparison only. The original event style
// still determines feedback, collision, damage, stamina and recovery.
// Fit on public benchmark 1, including its internal split, after removing
// severe crops and grouping calibration by source channel. Packs 2-4 never
// train or select the model. Scores are uncalibrated softmax weights.
const classes=['straight','hook','uppercut']
// Each row is mean, scale, and the three regularized class slopes.
// Inputs are normalized and clipped at three standard deviations.
const parameters=[
 [0.42564602,0.6799908,-0.73385403,0.88290408,-0.14905006], // dx
 [0.37120061,0.62222414,-0.32419468,0.14143892,0.18275576], // dy
 [0.52834416,0.35738439,-0.36239939,0.70563822,-0.34323883], // fx
 [0.4337608,0.27417738,0.3730704,-0.59653136,0.22346096], // fy
 [-0.01751998,0.62591432,-0.24545534,0.9133634,-0.66790806], // relX
 [-0.15812108,0.42596014,-0.86309349,0.08493686,0.77815663], // relY
 [0.85242648,0.27203537,0.43046072,-0.07656315,-0.35389756], // depth
 [0.2717378,0.31418773,-0.25400025,-0.123686,0.37768625], // deep
 [0.54599504,0.51464249,-0.38943603,-0.13984036,0.52927639], // rise
 [0.60241471,0.54714655,-0.3893162,0.58660579,-0.19728959], // across
 [0.64788598,0.26003018,-0.01517416,-0.44985993,0.4650341], // lowElbow
 [0.36403242,0.27475311,0.28620241,0.61805177,-0.90425418], // flare
 [-0.12223532,0.12,-0.16106194,-0.1511496,0.31221155], // knuckleX
 [-0.11115842,0.12,0.15582916,0.25450815,-0.41033731], // knuckleY
 [0.36541086,0.54268724,0.31603743,0.2269386,-0.54297603], // lastIn
 [0.25613335,0.44794413,-0.52887153,0.07117176,0.45769978], // lastUp
 [0.11335885,0.13605659,0.34882945,0.07636254,-0.42519199], // lastReach
 [0.37223855,0.47310893,-0.34116725,-0.1406848,0.48185205], // prevIn
 [0.36235307,0.47646557,-0.26999851,-0.11471367,0.38471218], // prevUp
]
const intercept=[2.3972631,-0.24802966,-2.14923344]

const max=(p,k)=>Math.max(...p.map(x=>x[k]))
const min=(p,k)=>Math.min(...p.map(x=>x[k]))
function inputs(trail,i,onset,shot){
 const sign=i?-1:1
 const path=trail.filter(r=>r.t>=onset-280&&r.arms[i]?.vis>=.26&&r.w>least(.04,r))
 if(path.length<2||path.at(-1).t<onset)return
 const w=path.map(r=>r.w).sort((a,b)=>a-b)[Math.floor((path.length-1)*.75)]
 const p=path.map(r=>{
  const a=r.arms[i]
  return {t:r.t,x:sign*a.x/w,y:a.y/w,ex:sign*a.e.x/w,ey:a.e.y/w,
   gx:sign*(a.h.x-r.mid.x)/w,gy:(a.h.y-r.mid.y)/w,
   reach:a.reach,d:a.depth,fist:a.fist}
 })
 const q=p.find(r=>r.t===shot.measuredAt)??p.at(-1)
 const now=p.filter(r=>r.t>=onset-95)
 const z=p.findLast(r=>r.t<=onset)??q
 const prev=p.findLast(r=>r.t<=onset-60)??p[0]
 const first=p.findLast(r=>r.t<=onset-150)??p[0]
 const f=q.fist,dx=shot.projection?.dx??0,dy=shot.projection?.dy??0
 return [-dx*sign,-dy,q.ex-q.x,q.ey-q.y,q.gx,q.gy,q.d,q.d-min(p,'d'),
  max(p,'y')-q.y,max(p,'x')-q.x,max(now,'ey'),max(now,'ex'),
  f?sign*(f.F[0]-f.W[0])/w:0,f?(f.F[1]-f.W[1])/w:0,
  prev.x-q.x,prev.y-q.y,q.reach-prev.reach,first.x-z.x,first.y-z.y]
}

// Call after shot.projection is set, while the resolver is settling this
// event. Pass the same trail as projected(). No future frames or IDs.
export function reviewStyle(trail,i,onset,shot){
 if(![0,1].includes(i)||!Array.isArray(trail)||!Number.isFinite(onset)||!Number.isFinite(shot?.measuredAt))return null
 const x=inputs(trail,i,onset,shot)
 if(!x?.every(Number.isFinite))return null
 const logits=intercept.slice()
 for(let k=0;k<x.length;k++){
  const [m,scale,a,b,c]=parameters[k],v=Math.max(-3,Math.min(3,(x[k]-m)/scale))
  logits[0]+=a*v
  logits[1]+=b*v
  logits[2]+=c*v
 }
 const peak=Math.max(...logits),style=classes[logits.indexOf(peak)]
 const score=1/logits.reduce((s,y)=>s+Math.exp(y-peak),0)
 return {style,score,comparable:score>=.75}
}
