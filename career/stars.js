// Stars reward work, never accuracy, and never decide a round. Raise the
// ruleset when a rule or detector change moves the counted actions of the
// recorded rounds by more than a tenth, so old rounds stop being compared.
export const ruleset='ring-4.9'
const worth={punch:2,block:1,dodge:4,kick:4,knockdown:10}
// The fifth star sits just under his usual, so a punch or two that the camera
// missed never costs him a round he really matched.
const share=[.08,.25,.47,.70,.95],white=.10,last=1/6
const house=kind=>kind==='bag'?270:['pads','pair','ladder'].includes(kind)?190:260
const middle=a=>{const s=a.toSorted((x,y)=>x-y),n=s.length;return n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2}
// One remembered round: its work, and with kicks on how much of that they were.
const split=r=>{const [work,feet=0]=[].concat(r);return {hand:work-feet,feet}}
export const toKeep=({work,feet})=>feet===undefined?work:[work,feet]
export const starKey=(kind,seconds,kicks)=>[ruleset,kind,seconds,+!!kicks].join('|')
export function credit(e){
 if(e.type==='punch')return e.decision.counted&&(e.limb==='foot'&&!e.stale?'kick':'punch')
 if(e.type==='block'||e.type==='dodge')return e.type
 return e.type==='knockdown'&&e.for?'knockdown':null
}

export class Stars{
 constructor({kind,seconds,past=[]}){
  this.end=seconds*1000
  const start=house(kind)*seconds/120,own=past.slice(-3).map(split)
  this.due=own.length?{hand:middle(own.map(r=>r.hand)),feet:middle(own.map(r=>r.feet))}:{hand:start,feet:0}
  this.usual=Math.max(start/2,this.due.hand+this.due.feet)
  this.work=this.feet=this.made=0;this.count=0
 }
 get reached(){return this.work+this.made}
 // The camera sees some of his kicks on one day and most of them on another. When
 // it has seen fewer than usual for what his hands have done, the hands make it good.
 makeGood(){
  const {hand,feet}=this.due
  if(feet&&hand)this.made=Math.max(this.made,feet*Math.min(1,(this.work-this.feet)/hand)-this.feet)
 }
 mark(n){return this.usual*(n<1?0:n<=5?share[n-1]:1+white*(n-5))}
 golden(t){return t>=this.end*(1-last)}
 add(what,t,points=worth[what],foot=what==='kick'){
  const n=points*(this.golden(t)?2:1)
  this.work+=n
  if(foot)this.feet+=n
  else this.makeGood()
  const before=this.count
  while(this.count<10&&this.reached>=this.mark(this.count+1)-1e-9)this.count++
  return this.count-before
 }
 finishKnockout(){this.count=Math.max(5,this.count)}
 at(work){const lo=this.mark(this.count);return (work-lo)/(this.mark(this.count+1)-lo)}
 get fill(){return this.count===10?1:Math.max(0,this.at(this.reached))}
 get lit(){return Math.min(5,this.count)}
 get white(){return Math.max(0,this.count-5)}
 view(t){
  const run=this.mark(5)*(t+Math.max(0,t-this.end*(1-last)))/(this.end*(1+last)),line=this.at(run)
  return {lit:this.lit,white:this.white,fill:this.fill,
   line:this.count>0&&this.count<5&&line>=0&&line<=1+1e-9?line:null,gold:this.golden(t)}
 }
 result(key){
  return {key,work:this.work,lit:this.lit,white:this.white,part:this.count===10?0:Math.min(99,Math.floor(100*this.fill))}
 }
}

const whole=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max
// The only way to read saved stars. A report with none, or with any part
// damaged, simply has no stars.
export function starsOf(report){
 const s=report?.stars
 return s&&typeof s.key==='string'&&/^[\w.-]{1,24}\|[a-z]{2,12}\|\d{1,4}\|[01]$/.test(s.key)&&
  whole(s.work,1e6)&&whole(s.lit,5)&&whole(s.white,s.lit===5?5:0)&&whole(s.part,99)&&(s.feet===undefined||whole(s.feet,s.work))?s:null
}
export const recentWork=(reports,key)=>reports.filter(r=>r.reason==='bell'&&starsOf(r)?.key===key).slice(-3).map(r=>toKeep(r.stars))
export const totalStars=reports=>reports.map(starsOf).reduce((n,s)=>n+(s?s.lit+s.white:0),0)

// Free sparring has no reports, only its last three totals of each kind.
function notes(text){
 try{
  const all=JSON.parse(text)
  return all&&typeof all==='object'&&!Array.isArray(all)?all:{}
 }catch{return {}}
}
const remembered=n=>Array.isArray(n)?n.length===2&&whole(n[0],1e6)&&whole(n[1],n[0]):whole(n,1e6)
export function savedWork(text,key){
 const all=notes(text)
 return Object.hasOwn(all,key)&&Array.isArray(all[key])?all[key].filter(remembered).slice(-3):[]
}
export const keepWork=(text,key,work)=>JSON.stringify({...notes(text),[key]:[...savedWork(text,key),work].slice(-3)})
