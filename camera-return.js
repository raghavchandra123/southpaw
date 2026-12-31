import {CameraRetry} from './camera-retry.js?v=60'
// Brings back a camera that stopped giving pictures in the middle of a round.
// `open` answers once new pictures arrive, and says before that when the camera
// was granted. A few tries, then only a click or his camera coming back to the
// list of devices starts again.
const LIMIT=10000,SETTLED=20000,LONG=6000,BREATH=500
const busy=['Camera busy','Close other camera apps','Close other apps, click']
const gone=['No camera found','Connect it again','Connect it again']
const away=['Camera disconnected','Connect it again','Connect it again']
const blocked=['Camera blocked','Allow it, then click','Allow it, then click']
const says={NotReadableError:busy,AbortError:busy,NotFoundError:gone,OverconstrainedError:away,NotAllowedError:blocked,SecurityError:blocked}
function handy(click,change){
 const devices=navigator.mediaDevices
 for(const type of ['pointerdown','keydown'])window.addEventListener(type,click)
 devices?.addEventListener?.('devicechange',change)
 return ()=>{
  for(const type of ['pointerdown','keydown'])window.removeEventListener(type,click)
  devices?.removeEventListener?.('devicechange',change)
 }
}
export class CameraReturn{
 constructor({open,there=async()=>true,use=()=>{},drop=()=>{},listen=handy,now=()=>performance.now(),set=(f,ms)=>setTimeout(f,ms),clear=id=>clearTimeout(id)}){
  Object.assign(this,{open,there,use,drop,listen,now,set,clear})
  this.retry=new CameraRetry({start:()=>this.attempt(),now,set,clear})
  this.since=this.current=null
  this.searching=false
  this.worked=-Infinity
 }
 get card(){
  if(this.since===null)return null
  const [name,trying,ended]=says[this.problem]||['Camera stopped',this.now()-this.since<LONG?'Restarting it…':'Check the camera','Check it, then click']
  return {name,message:this.ended?ended:trying}
 }
 lost(){
  if(this.searching)return
  const fresh=this.since===null&&this.now()-this.worked>=SETTLED
  if(this.since===null)this.hush=this.listen(()=>this.again(),()=>void this.changed())
  this.begin()
  if(fresh){this.retry.stop();this.attempt()}
  else this.later()
 }
 begin(){
  this.since=this.now()
  this.searching=true
  this.ended=this.missed=false
  this.problem=null
 }
 again(){
  if(this.now()-this.tried>=BREATH)this.restart()
 }
 // Headphones change the list of devices too, and so may each try.
 async changed(){
  const there=await this.there(),back=there&&(this.missed||[gone,away].includes(says[this.problem]))
  this.missed=!there
  if(back)this.restart()
 }
 restart(){
  if(!this.searching)return
  this.retry.stop()
  if(this.current)return
  this.begin()
  this.attempt()
 }
 later(){this.ended=!this.retry.later()}
 attempt(){
  const mine=this.current={}
  this.tried=this.now()
  mine.timer=this.set(()=>this.failed(mine),LIMIT)
  this.open(()=>this.clear(mine.timer)).then(got=>{
   if(!this.searching)return this.drop(got)
   this.settle()
   this.use(got)
  },error=>this.failed(mine,error?.name))
 }
 settle(){
  this.clear(this.current?.timer)
  this.current=null
  this.searching=false
  this.retry.works()
  this.clear(this.retry.timer)
 }
 failed(mine,problem){
  if(this.current!==mine)return
  this.clear(mine.timer)
  this.current=null
  this.problem=problem
  if(says[problem]===blocked)this.ended=true
  else this.later()
 }
 // Called for every pose. The first one after a search takes the card away.
 works(){
  if(this.since===null||this.searching)return
  this.since=null
  this.worked=this.now()
  this.hush()
 }
 stop(){
  this.settle()
  this.retry.stop()
  if(this.since!==null)this.hush()
  this.since=null
 }
}
