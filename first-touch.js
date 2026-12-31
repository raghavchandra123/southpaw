// Browsers keep a page silent, and out of full screen, until someone has
// clicked or typed in it. A phone that connects by itself skips that moment.
const quiet=['Escape','Tab','Shift','Control','Alt','Meta','CapsLock']
export class FirstTouch{
 constructor({audio,sign,muted,full}){
  Object.assign(this,{audio,sign,muted,full})
  this.since=null;this.fresh=true
 }
 get silent(){return !this.muted()&&this.audio.ctx?.state!=='running'}
 draw(t){
  if(!this.silent){this.since=null;this.sign.hidden=true;return}
  if(this.since===null){this.since=t;void this.audio.unlock()}
  this.sign.hidden=t-this.since<400
 }
 key(e){
  if(quiet.includes(e.key)||this.since===null)return false
  const shown=!this.sign.hidden
  void this.audio.unlock()
  return shown&&!e.metaKey&&!e.ctrlKey&&!e.altKey
 }
 click(target){
  if(this.since!==null)void this.audio.unlock()
  if(!this.fresh||target?.closest?.('select,input,summary'))return
  this.fresh=false
  if(!target?.closest?.('#full'))this.full()
 }
 changed(){this.fresh=false}
}
