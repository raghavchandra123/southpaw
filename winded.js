const {sin,PI}=Math
export const windedColour='#8fe3ff'
export const heave=(t,k)=>k*(19+17*sin(t*.0068))
// Head space, over the face. His own gloves hide the chest and chin, so the
// breath climbs past the ears and the sweat flies off the top of the head.
export function breathless(p,t,k){
 if(k<.02)return
 const {start,end,oval}=p
 const breath=(t*.0068/(2*PI))%1
 start(0,0)
 p.c.globalAlpha=k
 oval(-2,65,23,13+7*sin(t*.0068),'#2a0b14')
 oval(-2,71,14,6,'#a4454a')
 for(let i=0;i<3;i++){
  const u=(breath+i/3)%1,r=17+37*u
  p.c.globalAlpha=k*Math.min(1,u*9)*(1-u*u)*.9
  for(const side of [-1,1]){
   const x=side*(34+122*u),y=62-128*u
   oval(x,y,r+5,.84*r+5,'#16304a')
   oval(x,y,r,.84*r,'#e9f7ff')
  }
 }
 for(let i=0;i<8;i++){
  const u=(t/900+i*.382)%1,side=i%2?1:-1
  const x=side*(30+17*(i>>1)+66*u),y=-104+9*(i>>1)-92*u+134*u*u
  p.c.globalAlpha=k*Math.min(1,6*(1-u))
  oval(x,y,12,20,'#0d2a47',side*(.35+.9*u))
  oval(x,y,8,16,'#8fe3ff',side*(.35+.9*u))
 }
 end()
}
