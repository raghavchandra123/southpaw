// The characters have different numbers of decisions and different
// stakes. Helping one person twice doesn't make everyone a confidant.
const bands={f:[5,11],r:[8,15],j:[6,13],a:[13,25],l:[9,17],m:[5,10],v:[2,8]}
export const trustNames={f:'Frank',r:'Reece',j:'Jamie',a:'Asha',l:'Leila',m:'Marcus',v:'Vincent'}
export function standing(t,k){
 const v=t[k],[familiar,close]=bands[k]
 return v>=close?'Close':v>=familiar?'Trusted':v>0?'Warm':v===0?'Cautious':v>-4?'Strained':'Estranged'
}
export const close=(t,k)=>standing(t,k)==='Close'
export const trusted=(t,k)=>close(t,k)||standing(t,k)==='Trusted'
