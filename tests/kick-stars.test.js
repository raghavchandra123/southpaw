import test from 'node:test'
import assert from 'node:assert/strict'
import {Stars,starKey,starsOf,recentWork,savedWork,keepWork,toKeep} from '../career/stars.js'
import {Lamp} from '../star-lamp.js'
import {boxer} from './made-up-round.js'

// Two minutes of the same effort: a punch every second and a kick every five.
const key=starKey('bag',120,true)
function round(past,{sees=1,punches=1,seed=1,feet=true}={}){
 const next=boxer(seed),lamp=new Lamp({kind:'bag',seconds:120,kicks:true,history:()=>past}),punch={type:'punch',decision:{counted:true}}
 for(let at=1000,n=1;at<=120000;at+=1000,n++){
  if(n%10<10*punches)lamp.see({...punch,at},at)
  if(n%5===0&&feet&&next()/4294967296<sees)lamp.see({...punch,at,limb:'foot',worth:4},at)
 }
 return lamp.result({reason:'bell'})
}
const usual=[1,2,3].map(seed=>toKeep(round([],{seed})))

test('a round with kicks remembers how much of the work they were, a round without says nothing of them',()=>{
 const r=round([]);assert.equal(r.key,key);assert.equal(r.feet,24*4+5*4);assert.equal(r.work,r.feet+240+42)
 assert.deepEqual(toKeep(r),[r.work,r.feet])
 const plain=new Lamp({kind:'bag',seconds:120,history:()=>[]});plain.see({type:'punch',at:10,decision:{counted:true}},10)
 const s=plain.result({reason:'bell'});assert.equal('feet' in s,false);assert.equal(toKeep(s),2)
})
test('the same effort earns the same stars however many of his kicks the camera saw',()=>{
 for(const sees of [1,.9,.7,.5,.2,0])for(let seed=5;seed<25;seed++){
  const r=round(usual,{sees,seed});assert.equal(r.lit,5,sees+' seen: '+JSON.stringify(r))
 }
 assert.equal(round(usual,{feet:false}).lit,5,'feet out of the picture')
})
test('missed kicks are made good only as far as his hands worked',()=>{
 const lazy=round(usual,{punches:.6,feet:false}),busy=round(usual,{punches:.6})
 assert.ok(lazy.lit<=4&&lazy.lit>=3,JSON.stringify(lazy));assert.ok(busy.lit*100+busy.part>=lazy.lit*100+lazy.part)
 const idle=new Stars({kind:'bag',seconds:120,past:usual});idle.add('kick',5000);assert.equal(idle.work,4);assert.equal(idle.reached,4)
})
test('what was made good is not remembered as work, so his usual does not climb by itself',()=>{
 const r=round(usual,{feet:false});assert.equal(r.feet,0);assert.equal(r.work,282)
 const s=new Stars({kind:'bag',seconds:120,past:usual});assert.equal(s.usual,s.due.hand+s.due.feet)
})
test('a kick that is seen always adds its full worth, and more kicks than usual earn more',()=>{
 const s=new Stars({kind:'bag',seconds:120,past:usual});let last=0
 for(let i=1;i<200;i++){const foot=i%4===0;s.add(foot?'kick':'punch',500);assert.ok(s.reached-last>=(foot?4:2)-1e-9);last=s.reached}
 const more=new Lamp({kind:'bag',seconds:120,kicks:true,history:()=>usual})
 for(let at=1000;at<=120000;at+=1000){more.see({type:'punch',at,decision:{counted:true}},at);if(at%3000===0)more.see({type:'punch',limb:'foot',worth:4,at,decision:{counted:true}},at)}
 assert.ok(more.stars.count>5)
})
test('both kinds of memory keep the share of the kicks, and a damaged one is not used',()=>{
 const r=round([]),report=stars=>({reason:'bell',stars})
 assert.deepEqual(starsOf(report(r)),r)
 for(const feet of [-1,1.5,'4',r.work+1,null])assert.equal(starsOf(report({...r,feet})),null)
 assert.deepEqual(recentWork([report(r),report({...r,work:400,feet:80})],key),[[r.work,r.feet],[400,80]])
 let note='';for(const w of [[300,90],[310,95],[320,99],[330,110]])note=keepWork(note,key,w)
 assert.deepEqual(savedWork(note,key),[[310,95],[320,99],[330,110]])
 assert.deepEqual(savedWork(JSON.stringify({[key]:[[1,2],[5],[9,3,1],[7,'1'],[300,40],250]}),key),[[300,40],250])
})
