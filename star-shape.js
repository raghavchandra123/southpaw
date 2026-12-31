const TAU=Math.PI*2
export const corners=Array.from({length:10},(_,i)=>{const a=i*TAU/10-Math.PI/2,r=i%2?.47:1;return [Math.cos(a)*r,Math.sin(a)*r]})
const bottom=Math.max(...corners.map(p=>p[1])),steps=400
const width=y=>{
 const cuts=[]
 corners.forEach(([x1,y1],i)=>{
  const [x2,y2]=corners[(i+1)%10]
  if((y1<=y)!==(y2<=y))cuts.push(x1+(y-y1)*(x2-x1)/(y2-y1))
 })
 cuts.sort((a,b)=>a-b)
 return cuts.reduce((n,x,i)=>n+(i%2?x:-x),0)
}
const levels=(()=>{
 const slice=(bottom+1)/steps,sums=[0]
 for(let i=0;i<steps;i++)sums.push(sums[i]+width(bottom-(i+.5)*slice))
 return sums.map(n=>n/sums[steps])
})()
// Height of the light, from the lower points up to -1 at the tip, so that
// the lit part of the star has this share of its area.
export function surface(part){
 if(part<=0)return bottom
 if(part>=1)return -1
 const i=levels.findIndex(n=>n>=part)
 return bottom-(bottom+1)*(i-1+(part-levels[i-1])/(levels[i]-levels[i-1]))/steps
}
// The lit part of the star, as an outline.
export function below(part){
 if(part<=0)return []
 if(part>=1)return corners
 const level=surface(part),out=[]
 corners.forEach((p,i)=>{
  const q=corners[(i+1)%corners.length]
  if(p[1]>=level)out.push(p)
  if((p[1]>=level)!==(q[1]>=level))out.push([p[0]+(q[0]-p[0])*(level-p[1])/(q[1]-p[1]),level])
 })
 return out
}
