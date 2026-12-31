import {FIRST,Still,within} from './camera-still.js?v=60'
// A phone camera can stop giving pictures and still call itself live. Nothing
// else notices that, so whoever opened it is told once.
const LOOK=250,SILENT=2500,ANSWER=9000
export function watchPictures(track,video,silent,now=()=>performance.now()){
 const still=new Still()
 let seen=false
 const timer=setInterval(()=>{
  if(track.readyState==='ended')return clearInterval(timer)
  const counts=[track.stats?.deliveredFrames,video.getVideoPlaybackQuality?.().totalVideoFrames]
  seen||=counts.some(n=>n>0)
  if(still.look(now(),...counts)<=(seen?SILENT:FIRST))return
  clearInterval(timer)
  silent()
 },LOOK)
}
// Once the camera is allowed no person has to answer, so only a camera that
// hangs takes this long. Chrome itself gives up after ten seconds, with an error
// that makes openCamera wait as long again for every other picture size.
export function askCamera(get,wanted,allowed){
 const answer=get(wanted)
 return allowed?within(answer,ANSWER,late=>late.getTracks().forEach(t=>t.stop())):answer
}
