// Another app can hold the camera for a moment after a call.
const gaps=[1000,2000,4000,8000,15000],SETTLED=20000
export class CameraRetry{
 constructor({start,now=()=>performance.now(),set=(f,ms)=>setTimeout(f,ms),clear=id=>clearTimeout(id)}){
  Object.assign(this,{start,now,set,clear});this.tries=0;this.since=null;this.timer=null
 }
 later(){
  if(this.since!==null&&this.now()-this.since>SETTLED)this.tries=0
  this.since=null
  this.clear(this.timer);this.timer=null
  if(this.tries>=gaps.length)return false
  this.timer=this.set(()=>{this.timer=null;this.start()},gaps[this.tries++])
  return true
 }
 works(){this.since=this.now()}
 stop(){this.clear(this.timer);this.timer=this.since=null;this.tries=0}
}
