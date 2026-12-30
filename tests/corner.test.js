import test from 'node:test'
import assert from 'node:assert/strict'
import {Interval,HandChoice,readingMs,cornerAdvice} from '../career/interval.js'
import {GloveTracker,glovePosition,coverage} from '../gloves.js'

const line={who:'n',text:'Wait for the bell.'}
const page={where:'hall',lines:[line,line],choice:{id:'pick'}}
test('recovery and conversation run together, decisions never run out of time',()=>{
 const i=new Interval(page,{seconds:30,tail:4600})
 assert.equal(i.phase,'text')
 i.tick(3000,true);assert.equal(i.index,0)
 i.tick(1);assert.equal(i.index,1)
 i.tick(readingMs(line));assert(i.asking)
 assert.equal(i.review.length,2)
 i.tick(500000);i.next();i.skip()
 assert(i.asking&&!i.ended&&!i.remaining)
 i.respond([line])
 assert.equal(i.index,0)
 assert(i.answered)
 i.tick(4000);assert(i.ready&&!i.ended)
 i.tick(4599);assert(!i.ended)
 i.tick(1);assert(i.ended)
 assert.equal(i.review.length,3)
 assert.throws(()=>i.respond([line]))
})
test('rest is a minimum even after skipping and a manual start never times out',()=>{
 for(const auto of [false,true]){
  const i=new Interval({...page,choice:null},{seconds:60,automatic:auto,tail:4500})
  i.paused=true
  i.skip();i.next();i.tick(70000)
  assert.equal(i.index,0)
  assert.equal(i.remaining,60000)
  i.paused=false;i.skip()
  assert(i.ready)
  assert.deepEqual(i.review,page.lines)
  i.tick(59999);assert.equal(i.remaining,1)
  assert(!i.ended)
  i.tick(1);assert.equal(i.ended,auto)
  if(!auto){i.tick(90000);assert(i.ready);i.next();assert(i.ended)}
 }
})
test('a skipped response stays available to review, and an unanswered decision cannot be skipped',()=>{
 const i=new Interval(page)
 i.skip();i.skip()
 assert(i.asking)
 i.respond([line]);i.skip();i.skip()
 assert.equal(i.review.length,3)
 assert(i.ended)
})
function sample(left=.6,right=.6){
 const p=Array(21).fill(null)
 for(const [k,x,y] of [[0,.5,.27],[11,.60,.46],[12,.40,.46],[13,.58,.69],[14,.42,.69],[15,.54,left],[16,.46,right]])p[k]=[x,y,0,.96]
 return {aspect:1.3333,p}
}
const poses=[sample(.15),sample(.60,.15),sample(.15,.15)]
test('hands free choices require a fresh low position and a sustained distinct hand at camera rates',()=>{
 for(const rate of [8,15,24,30,60]){
  for(const side of [0,1,2]){
   const c=new HandChoice(),results=[]
   let at=0
   const hold=(m,ms,allow=true)=>{
    for(const to=at+ms;at<to;at+=1000/rate){
     const action=c.update(m,at,allow)
     if(action!=null)results.push(action)
    }
   }
   hold(poses[side],1750)
   hold(sample(),300)
   hold(poses[side],450)
   hold(poses[(side+1)%3],280)
   hold(poses[2],1550,false)
   assert.deepEqual(results,[])
   hold(sample(),360);hold(poses[side],3600)
   assert.deepEqual(results,[side])
   hold(sample(),380);hold(poses[side],2000)
   assert.deepEqual(results,[side,side])
  }
 }
})
test('frame gaps, occlusion, stale samples and low visibility disarm a gesture',()=>{
 for(const interrupt of ['gap','visibility','order','crop','missing']){
  const c=new HandChoice()
  for(let t=0;t<1240;t+=40)assert.equal(null,c.update(t<320?sample():poses[0],t))
  const p=sample(.15)
  if(interrupt==='visibility')p.p[16][3]=.2
  if(interrupt==='crop')p.p[0][1]=.05
  if(interrupt==='missing')p.p=null
  c.update(p,interrupt==='gap'?1670:interrupt==='order'?1200:1240)
  assert.equal(c.armed,false)
  assert.equal(c.progress,0)
  for(let t=1720;t<3220;t+=40)assert.equal(c.update(poses[0],t),null)
 }
})
test('live wrists vary continuously with the camera, fade individually and never stick after a pause',()=>{
 const t=new GloveTracker()
 const rows=new Set()
 for(let k=0;k<=20;k++){
  t.update(sample(.21+k*.02,.33),k*34)
  const [left,right]=t.read(k*34)
  const a=glovePosition(left,-1,1600),b=glovePosition(right,1,1600)
  assert(a.x<0&&b.x>0)
  rows.add(Math.round(a.y))
  if(k===18)assert(a.y>b.y)
 }
 assert.equal(rows.size,21)
 const partial=sample();partial.p[15][3]=0
 t.update(partial,828)
 assert(t.read(828)[0].weight<1)
 t.update(partial,941)
 assert.equal(t.read(941)[0],null)
 assert.equal(t.read(941)[1].weight,1)
 assert.deepEqual(t.read(1350),[null,null])
 t.reset()
 assert.deepEqual(t.read(131),[null,null])
})
test('a covered centre and tucked elbow require the right height, stance and a fresh observation',()=>{
 const h={x:-.21,y:.06,weight:1,elbowX:-.45,elbowY:1.23,elbowSeen:true,extension:0}
 const b={...h,x:.21,elbowX:.44},guard=[true,true]
 assert(coverage([h,b],guard).tight)
 assert(!coverage([h,b],[false,true]).tight)
 assert(!coverage([h,{...b,extension:.8}],guard).tight)
 const low={...h,y:.78}
 assert.deepEqual(coverage([low,b],[false,true]),{tight:false,low:[true,false]})
 for(const patch of [{elbowSeen:false},{elbowX:-.95},{extension:.8},{weight:.65},{x:.47},{y:1.55}]){
  assert(!coverage([{...low,...patch},b],[false,true]).low[0])
 }
 assert(!coverage([low,b],[false,false]).low[0])
 assert.equal(cornerAdvice(null),'')
})

test('a tracked glove follows the wrist across the middle and stays continuous at the nose',()=>{
 for(const w of [470,980,1600,2000])for(const side of [-1,1]){
  const pose=x=>({x:side*x,y:0,elbowX:side*.54,extension:0})
  const at=x=>side*glovePosition(pose(x),side,w).x
  assert(at(-.18)<0)
  assert(at(.25)>0)
  for(let x=-.3;x<=.35;x+=.01){
   const dx=at(x+.01)-at(x)
   assert(dx>=0&&dx<23)
  }
 }
})
