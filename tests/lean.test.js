import assert from 'node:assert/strict'
import test from 'node:test'
import {Hands} from '../current.js'
import {Stance} from '../lean.js'

// A player standing in front of a low phone. shift moves the head and
// shoulders sideways over still hips, in shoulder widths to image right.
function standing(t,shift=0){
 const p=Array.from({length:33},()=>[.5,.5,0,.99]),w=.24,x=shift*w
 p[0]=[.5+x,.22,-.1,.99];p[7]=[.55+x,.22,-.04,.99];p[8]=[.45+x,.22,-.04,.99]
 for(let i=0;i<2;i++){
  const k=i?-1:1
  p[11+i]=[.5+k*.12+x,.37,0,.99];p[13+i]=[.5+k*.13+x,.55,-.15,.99];p[15+i]=[.5+k*.065+x,.29,-.17,.99]
  for(const n of [17,19,21])p[n+i]=[p[15+i][0]+k*.01,p[15+i][1]-.04,-.2,.99]
  p[23+i]=[.5+k*.09,.74,0,.99];p[25+i]=[.5+k*.11,.96,0,.99]
 }
 return {t,p,world:p.map(([a,b,c])=>[a-.5,b-.74,c]),aspect:1}
}
const play=(d,shift,ms,from)=>{let r;for(let t=0;t<ms;t+=50)r=d.update(standing(from+t,shift(t)));return r}

test('a stance with the head resting over the front foot reads as upright, and both slips need a similar reach',()=>{
 const size=side=>{
  const d=new Hands()
  const rest=play(d,()=>.13,9000,0)
  assert(Math.abs(rest.lean)<.1,'resting lean '+rest.lean)
  for(let move=0;move<.6;move+=.01)if(Math.abs(d.update(standing(9000+move*5000,.13+side*move)).lean)>.68)return move
 }
 const [left,right]=[size(1),size(-1)]
 assert(Math.abs(left-right)<.09,left+' to one side, '+right+' to the other')
})
test('a short slip keeps its full size and a gap in tracking keeps the stance',()=>{
 const d=new Hands()
 play(d,()=>.13,9000,0)
 assert(play(d,()=>-.3,350,9000).lean>.95)
 play(d,()=>.13,1000,9350)
 assert(Math.abs(play(d,()=>.13,200,10950).lean)<.15)
 d.reset()
 play(d,()=>0,1000,20000)
 assert.equal(d.stance.rest,0)
})
test('walking off and back takes a new body reference but keeps the stance',()=>{
 const d=new Hands()
 play(d,()=>.13,9000,0)
 let first
 for(let t=12500;t<14500&&!first;t+=50){const r=d.update(standing(t,.13));if(r.ready)first=r}
 assert(Math.abs(first.lean)<.1,'lean on return '+first.lean)
})
test('punching and ducking frames, and a movement held for a moment, do not become the stance',()=>{
 const s=new Stance()
 for(let t=0;t<8000;t+=50)s.read(-.3,t,false)
 const rest=s.rest
 for(let t=8000;t<10000;t+=50)s.read(-1,t,true)
 assert.equal(s.rest,rest)
 for(let t=10000;t<10600;t+=50)s.read(-1.4,t,false)
 assert(Math.abs(s.rest-rest)<.05)
 for(let t=11000;t<60000;t+=50)s.read(2,t,false)
 assert(s.rest<=.5)
})
