import {Stars,credit,starKey} from './career/stars.js?v=60'

const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
const near=.75,rise=35,dim=500,step=400
const at=(done,needed)=>clamp(done/Math.max(1,needed))

// One round's stars as the player sees and hears them. The stars run on ring
// time. Only the easing of light and the age of a flash use the clock.
export class Lamp{
 constructor({kind,seconds,kicks,history}){
  this.key=starKey(kind,seconds,kicks);this.kicks=!!kicks
  this.stars=new Stars({kind,seconds,past:history(this.key)})
  this.queue=[];this.landed=[]
  this.shown=0;this.room=0
 }
 see(e,t){
  const what=credit(e)
  if(!what)return
  const {stars}=this,from=stars.count,added=stars.add(what,e.at,e.worth,e.limb==='foot')
  for(let n=from;n<from+added;n++){
   this.landed.push(t)
   this.queue.push(n<5?['star',n]:['spark',n-5])
  }
  if(added)this.shown=0
  else if(stars.count<10&&stars.fill>=near)this.queue.push(['near',clamp(Math.floor((stars.fill-near)/(1-near)*4),0,3)])
 }
 // Sounds owed since the last call, as [name, step].
 cues(game,t){
  if(!this.gold&&this.stars.golden(game.time)){this.gold=true;this.queue.push(['clap'])}
  if(this.passedAt===undefined&&game.passed){this.passedAt=t;this.queue.push(['win'])}
  return this.queue.splice(0)
 }
 // Today's job. Judged and free rounds have none.
 job(game,t){
  if(game.passed==null)return null
  const {achieved,goal,moves,needMoves,pad}=game
  const part=Math.min(at(achieved,goal),needMoves?at(moves,needMoves):1)
  return {done:game.passed,part:game.passed?1:Math.min(.95,part),age:this.passedAt===undefined?Infinity:Math.max(0,t-this.passedAt),
   ...(pad?{high:pad.high>=pad.needed,low:pad.low>=pad.needed}:{})}
 }
 view(game,t){
  this.first??=t
  const {stars,landed}=this,dt=Math.max(0,t-(this.seen??t));this.seen=t
  this.shown+=(stars.fill-this.shown)*(1-Math.exp(-dt/rise))
  const since=landed.map(at=>Math.max(0,t-at))
  const room=since.slice(0,5).reduce((n,age)=>n+.2*clamp(age/step),0)
  return {...stars.view(game.time),fill:Math.min(stars.fill,this.shown),since,job:this.job(game,t),
   room:Math.round(room*1e6)/1e6,dim:clamp((t-this.first)/dim),dawn:clamp((game.time-stars.end*5/6)/900)}
 }
 result({reason}){
  if(reason==='knockout')this.stars.finishKnockout()
  return {...this.stars.result(this.key),...(this.kicks?{feet:this.stars.feet}:{})}
 }
}
