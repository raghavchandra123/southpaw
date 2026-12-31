import {KickCalls} from './kick-calls.js?v=60'
// The last step of the tutorial. A boot, one leg and then the other, and no words
// to read. It ends by itself, because the camera may not see his feet at all.
const GIVE=5000,PAUSE=900,TRIES=3,ENOUGH=2,BLIND=6000
class Staged extends KickCalls{moment(){return null}}
export class KickStep{
 constructor(game){
  this.game=game;this.calls=game.kicks.calls=new Staged()
  this.landed=this.tries=0;this.next=this.lost=null
 }
 see(pose){this.room=!!pose?.legs?.room}
 // True when there is nothing more to wait for.
 over(){
  const {game,calls}=this,{time}=game
  if(calls.now){this.next=null;return false}
  if(this.landed>=ENOUGH||this.tries>=TRIES)return true
  this.next??=time+PAUSE
  this.lost=this.room?null:this.lost??time
  if(this.lost!=null)return time-this.lost>BLIND
  if(time<this.next)return false
  this.tries++
  calls.start(game,'opening',{length:GIVE})
  game.opponentGuard=[true,true]
  return false
 }
 get view(){return {title:'Kick',hint:'',progress:this.landed/ENOUGH}}
}
