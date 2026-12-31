import test from 'node:test'
import assert from 'node:assert/strict'
import {GloveTracker} from '../gloves.js'

const fields=['x','y','elbowX','elbowY','extension']
// A body whose right fist sits `x` picture widths from the middle.
function body(x,y=.45){
 const p=Array.from({length:33},()=>[.5,.5,0,.95]),at=(i,a,b)=>{p[i]=[a,b,0,.95]}
 at(0,.5,.32);at(11,.6,.4);at(12,.4,.4);at(13,.63,.5);at(14,.37,.5);at(15,.56,.45);at(16,x,y);at(19,.56,.43);at(20,x,y-.02)
 return {p,aspect:.5625,world:null}
}
const wave=t=>.42+.06*Math.sin(t/110)
function watch(gap,path=wave,ms=3000){
 const g=new GloveTracker(),out=[];let next=0,last=0
 for(let t=0;t<ms;t+=1000/60){
  while(next<=t){g.update(body(path(next)),next);last=next;next+=gap}
  out.push({t,drawn:g.show(Math.max(last,t),t)[1],held:g.read(last)[1]})
 }
 return out
}
const steps=(out,key)=>out.slice(30).map((o,i,a)=>i?Math.abs(o[key].x-a[i-1][key].x):0).slice(1)
test('the drawn gloves move on every refresh at any camera rate',()=>{
 for(const gap of [1000/24,1000/30,1000/60]){
  const out=watch(gap),fast=out.map((o,i)=>i>30&&Math.abs(Math.cos(o.t/110))>.6)
  let still=0,n=0;for(let i=31;i<out.length;i++)if(fast[i]){n++;if(Math.abs(out[i].drawn.x-out[i-1].drawn.x)<1e-4)still++}
  assert(n>50&&still===0,gap+': still on '+still+' of '+n)
 }
 const out=watch(1000/24),worst=k=>Math.max(...steps(out,k))
 assert(worst('drawn')<.9*worst('held'),worst('drawn')+' '+worst('held'))
})
test('a still glove settles where the camera sees it, and drawing never touches what the guard is judged on',()=>{
 const out=watch(1000/24,()=>.44),end=out.at(-1)
 for(const key of fields)assert(Math.abs(end.drawn[key]-end.held[key])<1e-6,key)
 const a=new GloveTracker(),b=new GloveTracker()
 for(let k=0;k<60;k++){
  const t=k*41;a.update(body(wave(t)),t);b.update(body(wave(t)),t)
  for(const ahead of [1,15,30])a.show(t+ahead,t+ahead)
  assert.deepEqual(a.read(t+20),b.read(t+20));assert.deepEqual(a.hands,b.hands);assert.deepEqual(a.trails,b.trails)
 }
})
test('a drawn glove holds through a short Wi-Fi pause, then lets go, and comes back where the hand is',()=>{
 const g=new GloveTracker(),weight=(at)=>g.show(at,at)[1]?.weight
 g.update(body(.44),0)
 for(const at of [0,95,150,185])assert.equal(weight(at),1,String(at))
 assert(weight(240)<1&&weight(240)>.5&&weight(300)<weight(240));assert.equal(weight(330),undefined);assert.equal(weight(500),undefined)
 g.update(body(.30),520)
 const [,h]=g.read(520),[,d]=g.show(520,520);assert.equal(d.x,h.x)
 g.reset();assert.deepEqual(g.show(530,530),[null,null])
})
test('the guard still lets go of a hand as soon as before, whatever is drawn',()=>{
 const g=new GloveTracker();g.update(body(.44),0)
 for(const [at,w] of [[0,1],[95,1],[120,120/145],[200,40/145]]){g.show(at,at);assert(Math.abs(g.read(at)[1].weight-w)<1e-9,String(at))}
 g.show(240,240);assert.equal(g.read(240)[1],null)
})
