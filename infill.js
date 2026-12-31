const shortest=130,longest=425,step=45
const between=(a,b,k)=>a.map((x,i)=>x.map((v,j)=>v+(b[i][j]-v)*k))

// The punch score reads arm speed over fixed delays. When the camera link
// drops a few pictures in a row, draw the missing ones in straight lines.
export function infill(a,b){
 const gap=b.t-a?.t
 if(!(gap>=shortest&&gap<=longest)||![a.p,a.world,b.p,b.world].every(x=>x?.length===33&&x.every(q=>q?.length>=3)))return []
 const n=Math.round(gap/step)
 return Array.from({length:n-1},(_,i)=>{
  const k=(i+1)/n
  return {...b,t:a.t+gap*k,p:between(a.p,b.p,k),world:between(a.world,b.world,k)}
 })
}
