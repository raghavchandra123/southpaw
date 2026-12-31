import test from 'node:test'
import assert from 'node:assert/strict'
import {stretched,raising} from '../quiet.js'
import {Hands} from '../current.js'
const row=(t,...arms)=>({t,w:.1,arms:[0,1].map(i=>({x:.07,reach:.95,...arms[i]}))})
const wide=row(100),turned=row(300,{x:-.1},{x:.03})
test('Both arms stay straight after a wide stance',()=>{
 assert(stretched([wide,row(200),turned]))
 assert(!stretched([turned]))
 assert(!stretched([row(-150),turned]))
 assert(!stretched([row(250),turned]))
 assert(!stretched([row(100,{x:.01}),turned]))
})
test('A hand in guard or an arm retracted during the swing stays eligible',()=>{
 for(const i of [0,1]){
  const bent=Array(2).fill(undefined)
  bent[i]={reach:.63}
  assert(!stretched([wide,row(200,...bent),turned]))
  assert(!stretched([wide,row(200),row(300,...bent)]))
 }
})
// Made-up motions in even steps. The forearm, in shoulder widths, stays long as a
// fist rises beside a raised one and shortens as a jab points it at the camera.
const even=(from,to)=>Array.from({length:6},(_,k)=>[40*k,from+(to-from)*k/5])
const lift=even(1,.9),jab=even(1,.3)
const path=(rows,from=.70)=>rows.map(([t,forearm],k)=>({t,w:.14,arms:[{forearm:forearm*.14,reach:from+(.82-from)*k/(rows.length-1)},{forearm:.12}]}))
const risen={speed:4.5,reach:.82,height:-.45,v:.30},shell={height:-.32}
test('A fist lifted into a high guard next to a raised one is not a punch',()=>{
 assert(raising(path(lift),0,risen,shell))
 assert(!raising(path(jab),0,risen,shell))
})
test('A fast, long or low punch and a lone raised hand stay eligible',()=>{
 for(const change of [{speed:9},{reach:.95},{height:0},{v:-.3},{speed:NaN}])assert(!raising(path(lift),0,{...risen,...change},shell),JSON.stringify(change))
 assert(!raising(path(lift),0,risen,{height:.3}))
 assert(!raising([],0,risen,shell))
})
test('A straight up the middle beside a raised guard opens the arm and stays eligible',()=>{
 assert(raising(path(lift,.62),0,risen,shell))
 assert(!raising(path(lift,.45),0,risen,shell))
})
// Both fists rest in a high guard and the punch score is wrong about one.
class Fooled extends Hands{
 constructor(speed){super();this.speed=speed}
 classify(frame,x){
  const r=super.classify(frame,x)
  r.arms?.forEach((a,i)=>Object.assign(a,i===0&&frame.t>=2000&&frame.t<2100?{q:.9,speed:this.speed}:{q:.05}))
  return r
 }
}
function shelled(t){
 const p=Array.from({length:33},()=>[.5,.5,0,.99])
 p[0]=[.5,.22,-.1,.99];p[7]=[.55,.22,-.04,.99];p[8]=[.45,.22,-.04,.99]
 for(let i=0;i<2;i++){
  const k=i?-1:1
  p[11+i]=[.5+k*.12,.37,0,.99];p[13+i]=[.5+k*.13,.55,-.15,.99];p[15+i]=[.5+k*.065,.29,-.17,.99]
  for(const n of [17,19,21])p[n+i]=[.5+k*.075,.25,-.2,.99]
  p[23+i]=[.5+k*.09,.74,0,.99];p[25+i]=[.5+k*.11,.96,0,.99]
 }
 return {t,p,world:p.map(([x,y,z])=>[x-.5,y-.74,z]),aspect:1}
}
test('The detector drops a slow fist joining a high guard, however sure the score is',()=>{
 const strikes=speed=>{const d=new Fooled(speed);let n=0;for(let t=0;t<3000;t+=50)n+=d.update(shelled(t)).events.filter(e=>e.type==='strike').length;return n}
 assert.equal(strikes(4),0)
 assert.equal(strikes(9),1)
})
