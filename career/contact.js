import {toRing} from '../strikes.js?v=60'
import {fairContact} from '../fair-contact.js?v=60'

// Hold the picture actually used by the judge. The defence can change
// during inference, or after the arm animation has started. A marker on
// the follow-through would suggest a different target or a false block.
export function contactFrame(clip){
 const e=clip.e
 if(e?.type!=='punch')return null
 const at=e.contact?.displayedAt
 const spot=e.limb==='foot'?e.contact:e.aim
 if(!Number.isFinite(at)||!Number.isFinite(spot?.x)||!Number.isFinite(spot?.y))return null
 return clip.frames.find(f=>f.t===at)??null
}

export function focusContact(canvas,map,e){
 if(!map||map.t!==e.contact?.displayedAt)return
 const foot=e.limb==='foot',at=foot?map.resolve(e.contact.anchor):toRing(e.aim,map.width)
 if(!at||!Number.isFinite(at.x+at.y))return
 // Only label the shot if the reconstructed picture agrees with the
 // stored verdict. A resize, for instance, must never invent an aim.
 const {rule}=e.contact
 const hit=foot?at:rule?fairContact(map,at,{hand:e.hand,...rule}):map.hit(at.x,at.y,12,e.hand)
 if(!foot&&(!hit||hit.zone!==e.contact.zone||hit.pad!==e.contact.pad||
    hit.anchor?.id!==e.contact.anchor?.id))return
 const {x,y}=hit.assisted?hit:at
 const c=canvas.getContext('2d')
 const scale=canvas.height/900,fit=Math.max(.64,Math.min(1,map.width/735))
 const margin=fit*39
 const px=Math.max(-map.width/2+margin,Math.min(map.width/2-margin,x))
 const py=Math.max(margin,Math.min(900-margin,y))
 const miss=e.missed,colour=miss?'#ff9b64':e.blocked?'#ffcf72':'#78fff3'
 c.save()
 try{
  c.setTransform(scale,0,0,scale,canvas.width/2,0)
  // Darken the periphery, keeping the scoring point and nearby target clear.
  const shade=c.createRadialGradient(px,py,46*fit,px,py,490*fit)
  shade.addColorStop(0,'#060f1b00');shade.addColorStop(1,'#020a1b7d')
  c.fillStyle=shade;c.fillRect(-map.width/2,0,map.width,900)
  c.translate(px,py);c.scale(fit,fit)
  c.lineCap='round';c.lineJoin='round'
  const ink='#080f20'
  const outline=()=>{
   c.lineWidth=13;c.strokeStyle=ink;c.stroke()
   c.lineWidth=6;c.strokeStyle=colour;c.stroke()
  }
  c.beginPath()
  if(x!==px||y!==py){
   // A strike outside the frame is indicated by a chevron on the edge.
   // Never relocate an off-screen miss onto the scoring surface.
   c.rotate(Math.atan2(y-py,x-px))
   c.moveTo(-12,-18);c.lineTo(9,0);c.lineTo(-12,18)
   outline()
   return
  }
  if(miss){
   c.moveTo(-14,-14);c.lineTo(14,14)
   c.moveTo(-14,14);c.lineTo(14,-14)
   outline()
   const angle={High:Math.PI/2,Low:-Math.PI/2,Left:0,Right:Math.PI}[e.contact.missDirection]
   if(!Number.isFinite(angle))return
   // An arrow shows the correction, not a fabricated second impact.
   c.rotate(angle);c.beginPath()
   c.moveTo(37,0);c.lineTo(79,0)
   c.moveTo(64,-13);c.lineTo(79,0);c.lineTo(64,13)
   outline()
  }else{
   c.ellipse(0,0,26,26,0,0,2*Math.PI)
   outline()
   c.beginPath();c.ellipse(0,0,8,8,0,0,2*Math.PI)
   c.fillStyle=ink;c.fill()
   c.beginPath();c.ellipse(0,0,4,4,0,0,2*Math.PI)
   c.fillStyle='#fff';c.fill()
  }
 }finally{c.restore()}
}
