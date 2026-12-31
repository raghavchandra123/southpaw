// Straight, hook or uppercut at the moment a punch fires, read from the arm
// path that led to it. A phone on the floor makes every punch rise in the
// picture, so rising alone says nothing. What separates a scooped punch is a
// forearm that pointed down first.
// Fitted on labelled punches. Public benchmark packs 2-4 took no part. Rows are
// mean, scale and one slope per type.
const types=['straight','hook','uppercut']
const model=[
 [.1263,.4939,.4583,.0939,-.5522], // lowest the forearm pointed
 [.3751,.2021,.3587,.2797,-.6385], // widest the elbow flared
 [.3605,.4174,-.9578,.7817,.176], // travel across the body
 [.2849,.4606,.8739,.2266,-1.1005], // where the forearm pointed 150 ms ago
 [.2032,.4319,.5512,-.0888,-.4625], // elbow opening over 60 ms
 [.6493,.2189,-.063,-.4446,.5076], // highest the forearm pointed
 [.1694,.2801,-.2126,.6891,-.4765], // elbow flare now
 [.5144,.2385,.3863,-.2331,-.1532], // reach toward the camera
]
const bias=[1.8938,-.1518,-1.742]
const length=v=>Math.hypot(...v)||1
function pose(row,i,w){
 const a=row.arms[i],upper=[a.ex3,a.ey3,a.ez3],fore=[a.wx-a.ex3,a.wy-a.ey3,a.deep-a.ez3],u=length(upper),f=length(fore)
 return {t:row.t,x:a.x/w,flare:a.u/w,up:-fore[1]/f,open:upper.reduce((s,v,k)=>s+v*fore[k],0)/u/f,deep:a.deep}
}
function before(path,ms,key){
 const t=path.at(-1).t-ms,k=path.findLastIndex(p=>p.t<=t)
 if(k<0)return path[0][key]
 const a=path[k],b=path[k+1]
 return a[key]+(b[key]-a[key])*(t-a.t)/(b.t-a.t)
}
export function strokeType(history,i,w){
 const end=history.at(-1).t,path=history.filter(r=>end-r.t<=260).map(r=>pose(r,i,w)),now=path.at(-1),all=k=>path.map(p=>p[k])
 const values=[Math.min(...all('up')),Math.max(...all('flare')),Math.max(...all('x'))-now.x,before(path,150,'up'),
  now.open-before(path,60,'open'),Math.max(...all('up')),now.flare,now.deep]
 if(!values.every(Number.isFinite))return null
 const z=values.map((v,k)=>Math.max(-3,Math.min(3,(v-model[k][0])/model[k][1])))
 const scores=bias.map((b,k)=>z.reduce((s,v,j)=>s+v*model[j][k+2],b))
 return types[scores.indexOf(Math.max(...scores))]
}
