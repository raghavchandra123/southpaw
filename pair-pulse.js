// Whether the other side is still there. Silence is counted on a clock that no
// correction can move. That clock may stand still while a device sleeps, so
// after a sleep the other side is asked, and has a moment to answer. Until then
// nothing else counts, because it may have been waiting here since before.
const beat=JSON.stringify({type:'beat'}),ask=JSON.stringify({type:'ask'}),yes=JSON.stringify({type:'yes'})
const now=()=>performance.now()

export function openPulse(channel,{beat:every,lost,proof},onSilent){
 let heard=now(),seen=Date.now(),over=false,asked=false,soon
 function stop(){
  over=true
  clearInterval(timer);clearTimeout(soon)
  channel.removeEventListener('message',hear)
 }
 function end(){
  if(over)return
  stop()
  onSilent()
 }
 function say(word){try{channel.send(word)}catch{end()}}
 function hear({data}){
  if(data===ask)say(yes)
  if(asked&&data!==yes)return
  asked=false
  heard=now();seen=Date.now()
 }
 const check=()=>{if(now()-heard>=lost)end()}
 const timer=setInterval(()=>{say(beat);check()},every)
 channel.addEventListener('message',hear)
 return {
  stop,
  get silence(){return now()-heard},
  // A page that was hidden or locked may trust the wall clock about how long.
  doubt(away=false){
   if(over)return
   if(away&&Math.abs(Date.now()-seen)>=lost)return end()
   asked=true
   heard=Math.min(heard,now()-lost+proof)
   clearTimeout(soon)
   soon=setTimeout(check,proof+5)
   say(ask)
  }
 }
}
