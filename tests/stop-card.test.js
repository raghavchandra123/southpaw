import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {stopCard,SILENT} from '../stop-card.js'
import {StreamTime} from '../stream-time.js'
import {Hands} from '../current.js'

const T=.2,a=.75
function person({x=.5,back=false,size=1}={}){
 const p=Array.from({length:33},()=>[x,.3,0,.99]),k=back?-1:1,put=(i,dx,y)=>{p[i]=[x+k*dx*T*size/a,.5+(y-.5)*size,0,.99]}
 p[0]=[x,.5-.2*size,0,.99];put(11,.29,.37);put(12,-.29,.37);put(23,.17,.57);put(24,-.17,.57);put(25,.17,.75);put(26,-.17,.75);put(27,.17,.95);put(28,-.17,.95)
 return {p,aspect:a}
}
const learning={ready:false,note:'Finding your stance'},known={ready:true,note:'Tracking'}
const card=over=>stopCard({linked:true,quiet:40,pose:learning,m:person(),...over})

test('silence on the phone link is never blamed on the player',()=>{
 for(const pose of [learning,known,null])for(const m of [person(),null]){
  const c=card({quiet:SILENT+1,pose,m})
  assert.deepEqual([c.mark,c.title,c.detail],['phone','Phone link lost',''])
 }
 assert.equal(card({linked:false,m:null}).mark,'phone')
 assert.ok(SILENT<=500,'said before the clock stops at 850 ms')
})
test('a phone that stays away hands over to the pairing card, which knows what the phone needs',()=>{
 assert.equal(card({quiet:2500}).mark,'phone')
 for(const over of [{quiet:3500},{quiet:3500,linked:false},{quiet:300000,off:true,m:null},{quiet:SILENT+1,off:true}]){
  const c=card(over)
  assert.deepEqual([c.mark,c.title,c.detail],['pair','',''])
 }
 assert.equal(card({off:false,quiet:40}).mark,'body','and gives the place back with the first picture')
})
test('with pictures arriving the figure shows where he stands',()=>{
 const seen=over=>{const c=card(over);return [c.mark,c.place,c.title]}
 assert.deepEqual(seen({m:{p:null,search:{state:'looking'}},pose:{ready:false,note:'Show your head and shoulders'}}),['body','none','Step into view'])
 assert.deepEqual(seen({m:person({back:true}),away:'turned'}),['body','turned','Face the camera'])
 assert.deepEqual(seen({m:person(),away:'low'}),['body','sitting','Stand up'],'someone who ties a lace is not told to face the camera')
 assert.deepEqual(seen({m:{p:null,search:{state:'looking'}},pose:{ready:false,note:'Show your head and shoulders'},away:'turned'}),['body','none','Step into view'],'turned round and then gone')
 assert.deepEqual(seen({m:person()}),['body','ready','Finding your stance'])
 assert.equal(card({m:person()}).place,'ready')
 assert.equal(card({m:person()}).detail,'','someone who faces the camera is not told to face it')
 assert.equal(card({pose:known}).title,'Ready')
 for(const [m,say] of [[person({x:.08}),'Step into view'],[person({x:.92}),'Step into view'],[person({size:2}),'Step back'],[person({size:.22}),'Step closer']])assert.deepEqual([card({m}).title,card({m}).detail],[say,''])
 assert.deepEqual([card({m:person({size:2}),pose:known}).title,card({m:person({size:2}),pose:known}).detail],['Ready',''])
 const hidden=card({m:person(),pose:{ready:false,note:'Both hands out of view',framing:'Step back'}});assert.deepEqual([hidden.title,hidden.detail],['Both hands out of view','Step back'])
})
test('the built-in camera keeps its own message',()=>{
 const c=stopCard({mac:{name:'Device camera',message:'Starting'},quiet:5000,linked:false,pose:null,m:null})
 assert.deepEqual([c.mark,c.title,c.detail],['none','Device camera','Starting'])
})
test('every card fits a glance and there are two pictures beside the pairing card',()=>{
 const all=[];for(const quiet of [0,1000,9000])for(const off of [false,true])for(const linked of [false,true])for(const m of [null,person(),person({back:true})])for(const pose of [learning,known])for(const away of [null,'turned','low'])all.push(card({quiet,off,linked,m,pose,away}))
 assert.deepEqual([...new Set(all.map(c=>c.mark))].sort(),['body','pair','phone'])
 for(const c of all)assert.ok((c.title+' '+c.detail).trim().split(/\s+/).length<=6,c.title+' '+c.detail)
 const page=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')
 for(const id of ['stopMark','calPhone'])assert.match(page,new RegExp(`id="${id}"`))
 for(const id of ['newCode'])assert.doesNotMatch(page+fs.readFileSync(new URL('../fight.js',import.meta.url),'utf8'),new RegExp(id))
})
test('the stance learned before a short hole holds on the new connection of the same camera',()=>{
 const time=new StreamTime(),hands=new Hands();let seq=0,ready
 const feed=(pathId,at,mediaMs)=>{const m=time.map({streamId:7,pathId,seq:seq++,mediaMs,...person()},at);ready=hands.update({t:m.mediaMs,at,p:m.p,aspect:m.aspect,world:null}).ready}
 for(let t=0;t<1500;t+=42)feed('one',5000+t,90000+t)
 assert.ok(ready);seq=0
 hands.clear();feed('two',8400,12)
 assert.ok(ready,'no second look for the stance')
})
