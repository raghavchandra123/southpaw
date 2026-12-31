// Several pages of the game can be open in one browser. The one being used has
// the phone. Only a person looking at or touching a page can move it, so two
// open pages never pull at it.
export function takeTurns(name,{start,stop,locks=navigator.locks,view=window,page=document}){
 let turn=null
 function end(mine){
  if(turn!==mine)return
  turn=null
  if(mine.started)stop()
  mine.release?.()
 }
 function claim(){
  if(turn||page.hidden)return
  const mine=turn={}
  locks.request(name,{steal:true},()=>{
   if(turn!==mine)return
   mine.started=true
   start()
   return new Promise(release=>{mine.release=release})
  }).catch(()=>{}).then(()=>end(mine))
 }
 for(const event of ['focus','pageshow','pointerdown','keydown'])view.addEventListener(event,claim,true)
 page.addEventListener('visibilitychange',claim)
 view.addEventListener('pagehide',()=>{if(turn)end(turn)})
 claim()
}
