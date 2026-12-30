const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
// Fitted to selected frames from six public video channels. World coordinates
// are pose model estimates. Do not infer physical fist speed from them.
export function headGuard(frame,i,w,existing,lastShot){
 const {p,world:g,aspect=1,t}=frame
 const s=11+i,e=13+i,b=15+i
 // An outgoing fist can cross the cheek in projection. Keep that hand
 // open through the shortest in-game exposure, or until recovery clears
 // its pending shot. The opposite hand can cover throughout.
 if(t-lastShot<165)return false
 if(!(w>0&&aspect>0&&p?.[0]?.[3]>.5&&p[s]?.[3]>.5&&p[e]?.[3]>.45&&p[b]?.[3]>.55)||
    !g?.[0]||!g[s]||!g[e]||!g[b])return existing
 const up=(p[e][1]-p[b][1])/aspect/w
 // A sideways or foreshortened forearm, or an elbow already above the
 // nose, can put a punch over the cheek in the camera projection.
 if(up<.25||p[e][1]<p[0][1])return false
 // A high forearm alongside the cheek often looks straight when the
 // camera points up. Preserve existing cover in the original shell region.
 const x=Math.abs(p[b][0]-p[0][0])/w,y=(p[b][1]-p[0][1])/aspect/w
 if(existing&&x<.7&&y>-.72&&y<.30)return true
 // A sharply bent arm at chest height isn't covering the head.
 const index=p[19+i]
 if(!existing&&index?.[3]>.45&&(index[1]-p[0][1])/aspect/w>.55)return false
 const distanceToFace=distance(g[0],g[b])
 const extension=distance(g[s],g[b])/(distance(g[s],g[e])+distance(g[e],g[b]))
 if(![up,distanceToFace,extension].every(Number.isFinite))return existing
 // Only a folded arm near the face can guard. An almost straight arm can
 // look centered when pointing at the lens, even at full reach.
 return distanceToFace<.38&&extension<.84&&
    5.2+3.1*up>10*distanceToFace+5.5*extension
}
