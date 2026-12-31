// The one switch for kicks, in the lobby, and the keys that kick.
export const kickKeys={z:'left',v:'right'}
export class KickSwitch{
 constructor({storage,button,changed}){
  this.on=storage.get('kicks','on')!=='off'
  // Who answered the last calls and with which leg, from one round to the next.
  this.habit={ignored:0,leg:'right'}
  const show=()=>button.setAttribute('aria-checked',String(this.on))
  button.onclick=()=>{this.on=!this.on;this.habit.ignored=0;storage.set('kicks',this.on?'on':'off');show();changed(this.on)}
  show()
 }
 get forRound(){return this.on&&this.habit}
}
