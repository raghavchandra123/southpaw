import test from 'node:test'
import assert from 'node:assert/strict'
import {Interval} from '../career/interval.js'
import {ScenePlace,HOUR,REST} from '../career/scene-place.js'

const line=n=>({who:'mack',text:'Line number '+n+' says something short.'})
const page=(choice=null)=>({where:'gym',lines:[0,1,2,3].map(line),choice,answered:false})
const scene=(choice,seconds=60)=>new Interval(page(choice),{seconds,automatic:true,tail:6000})
function shop(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
const story={id:'one',episode:0,round:2}
function leave(i,ms,{store=shop(),s=story}={}){
 const p=new ScenePlace(store);p.open(s,i,0)
 for(let t=100;t<=ms;t+=100){i.tick(100);p.keep(i,t)}
 return {store,at:ms}
}
test('a scene that was left goes on at the same line and the time away counts as rest',()=>{
 const i=scene(),{store,at}=leave(i,6000);assert.ok(i.index>0)
 const again=scene();assert.equal(new ScenePlace(store).open(story,again,at+5000),true)
 assert.equal(again.index,i.index);assert.equal(again.review.length,i.index)
 assert.ok(Math.abs(again.elapsed-11000)<1100,String(again.elapsed))
})
test('coming back late still leaves fifteen seconds to get into place',()=>{
 const {store,at}=leave(scene(),6000),again=scene();new ScenePlace(store).open(story,again,at+20*60000)
 assert.equal(again.remaining,REST);assert.ok(REST>=15000)
})
test('left at a question, the line before it is heard again',()=>{
 const ask={id:'q',options:[{label:'a'},{label:'b'}]},i=scene(ask),{store,at}=leave(i,40000);assert.ok(i.asking)
 const again=scene(ask);new ScenePlace(store).open(story,again,at+1000)
 assert.equal(again.index,3);assert.equal(again.asking,false);assert.deepEqual(again.choice,ask)
})
test('after an hour, in another round, career or session, or once it ended, a scene starts from the beginning',()=>{
 const fresh=(change={},wait=1000,after=()=>{})=>{const {store,at}=leave(scene(),6000);after(store);const again=scene();const back=new ScenePlace(store).open({...story,...change},again,at+wait);return [back,again.index,again.elapsed]}
 for(const args of [[{},HOUR+1],[{},-7000],[{round:3}],[{episode:1}],[{id:'two'}]])assert.deepEqual(fresh(...args),[false,0,0])
 assert.deepEqual(fresh({},1000,store=>new ScenePlace(store).clear()),[false,0,0])
 assert.equal(HOUR,3600000)
})
test('a damaged note is not used',()=>{
 for(const text of ['{','null','{"key":"one/0/2/false","at":0,"index":"x","elapsed":null}']){const store=shop();store.setItem('southpaw.scene',text);const i=scene();assert.equal(new ScenePlace(store).open(story,i,10),false);assert.equal(i.index,0)}
})
test('storage that refuses is reported once and never stops the scene',()=>{
 const warn=console.warn,said=[];console.warn=(...a)=>said.push(a.join(' '))
 try{const store=shop();store.setItem=()=>{throw Object.assign(Error('full'),{name:'QuotaExceededError'})};const {store:_}=leave(scene(),6000,{store})}finally{console.warn=warn}
 assert.equal(said.length,1);assert.match(said[0],/QuotaExceededError/)
})
test('a browser that refuses site storage altogether still plays the scene',()=>{
 const own=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),warn=console.warn,said=[];console.warn=(...a)=>said.push(a.join(' '))
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('Access is denied for this document.','SecurityError')}})
 try{
  const p=new ScenePlace(),i=scene();assert.equal(p.open(story,i,0),false)
  for(let t=100;t<=6000;t+=100){i.tick(100);p.keep(i,t)}
  p.clear();assert.ok(i.index>0);assert.equal(said.length,1);assert.match(said[0],/SecurityError/)
 }finally{console.warn=warn;own?Object.defineProperty(globalThis,'localStorage',own):delete globalThis.localStorage}
})
