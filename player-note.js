const pickingUp=m=>['settling','zoom','back'].includes(m?.search?.state)
// Two short lines about the player the camera can or cannot see.
export function playerNote(m,pose,away=null){
 if(away)return [away==='low'?'Stand up':'Face the camera','']
 if(pose?.ready)return ['Ready','']
 if(m?.p&&pose)return [pose.note,pose.framing||'Face the camera']
 if(pickingUp(m))return ['Got you','Stay there']
 const state=m?.search?.state
 if(state==='off'&&!m.search.unsure)return ['Step closer','']
 return ['Step into view',state==='other'?'Someone else is in view':'Head to feet']
}
export const missingLimit=m=>pickingUp(m)?1400:800
// When the player was last seen. A silence that has just ended is over by the
// time the frame after it is handled, so its length is passed in.
export const awaySince=({now,lastFrame,lastGood},silentMs=0)=>Math.min(now-silentMs,lastFrame,lastGood)
// Time to count in after the player comes back.
export const returnWait=(awayMs,fresh=false)=>fresh?3000:awayMs>1450?1000:0
