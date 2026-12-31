import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {corners,below,surface} from '../star-shape.js'
import {strip,nightStars} from '../star-strip.js'
import {CornerAudio} from '../corner-audio.js'

class Element{
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.style={setProperty:(k,v)=>{this.style[k]=v}};this.className='';this.textContent=''}
 append(...a){this.children.push(...a)}
 setAttribute(k,v){this.attributes[k]=String(v);if(k==='class')this.className=String(v)}
}
globalThis.document={createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t)}
const all=(e,name)=>[...(e.className.split(' ').includes(name)?[e]:[]),...e.children.flatMap(c=>all(c,name))]
const words=e=>e.textContent+e.children.map(words).join('')
const key='ring-4.9|bag|120|0'
const saved=(lit,white=0,part=0,o={})=>({reason:'bell',kind:'bag',won:true,...o,stars:{key,work:300,lit,white,part}})

test('the part of a star below the light is what gets drawn',()=>{
 assert.deepEqual(below(1),corners)
 assert.equal(below(0).length,0)
 const lowest=Math.min(...below(.4).map(p=>p[1]))
 assert(Math.abs(lowest-surface(.4))<1e-9)
})
test('a break shows five stars, the unfinished one as full as it was, and never a word',()=>{
 const e=strip(saved(3,0,67),{tick:true})
 assert.equal(all(e,'star').length,5)
 assert.equal(all(e,'amber').length,3)
 assert.equal(all(e,'partial').length,1)
 assert.equal(all(e,'white').length,0)
 assert.equal(all(e,'tick').length,1)
 assert.equal(words(e),'')
 assert.equal(all(strip(saved(3,0,67,{won:false}),{tick:true}),'tick').length,0)
 assert.equal(all(strip(saved(5,2,30,{kind:'fight'}),{tick:true}),'tick').length,0)
})
test('white stars replace amber ones and the next one fills over them',()=>{
 const e=strip(saved(5,2,30))
 assert.deepEqual([all(e,'amber').length,all(e,'white').length,all(e,'partial').length],[5,2,1])
 assert.equal(all(strip(saved(5,5)),'partial').length,0)
})
test('a star he did not finish never wears the look of one he earned',()=>{
 const css=readFileSync(new URL('../career/design.css',import.meta.url),'utf8')
 const looks=name=>[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([,who])=>who.split(',').some(one=>one.trim()==='.star .'+name)).map(([,,look])=>look).join(';')
 for(const [earned,left] of [['amber','partial'],['white','pale']]){
  assert(looks(earned)&&looks(left),earned)
  assert.notEqual(looks(earned),looks(left))
 }
 assert(!looks('partial').includes('#ffae3d'))
 const e=strip(saved(4,0,94))
 assert.deepEqual([all(e,'amber').length,all(e,'partial').length],[4,1])
})
test('a round without stars, or with damaged ones, has no strip',()=>{
 assert.equal(strip({reason:'bell',won:true}),null)
 assert.equal(strip({...saved(3),stars:{key,lit:9}}),null)
})
test('tonight and all-time totals count both colours, and the chips keep pass and fail',()=>{
 const list=[saved(5,1),saved(3,0,20,{won:false}),{reason:'bell',won:true}]
 const {total,chips}=nightStars(list,[saved(4),...list])
 assert.equal(words(all(total,'tonight')[0]),'9')
 assert.equal(words(all(total,'ever')[0]),'13')
 assert.deepEqual(chips.map(c=>c.className),['made','missed','made'])
 assert.deepEqual(chips.map(c=>all(c,'star').length),[5,5,0])
 assert.equal(nightStars([{won:true}],[{won:true}]).total,null)
 assert.equal(all(nightStars(list,list).total,'ever').length,0)
})
test('a new session opens with every star he has ever won, before its first round',()=>{
 const {total,chips}=nightStars([],[saved(5,1),saved(3)])
 assert.equal(words(all(total,'ever')[0]),'9')
 assert.equal(all(total,'tonight').length,0)
 assert.equal(chips.length,0)
 const keys=nightStars([{reason:'bell',won:true}],[saved(2),{reason:'bell',won:true}])
 assert.equal(words(all(keys.total,'ever')[0]),'2')
 assert.equal(all(keys.total,'tonight').length,0)
 assert.equal(nightStars([],[{won:true}]).total,null)
 assert.equal(nightStars([],[]).total,null)
})
test('each star rings higher than the last, white ones are quieter, and every cue has a sound',()=>{
 const heard=name=>{
  const tones=[],levels=[]
  const param=()=>({value:0,setValueAtTime(v){this.first??=v},linearRampToValueAtTime(v){levels.push(v)},exponentialRampToValueAtTime(){}})
  const node=()=>({gain:param(),frequency:param(),Q:param(),pan:param(),connect(){},start(){if(this.tone)tones.push(this.frequency.first)},stop(){}})
  const audio=new CornerAudio()
  audio.mode='fx';audio.output=node()
  audio.ctx={state:'running',currentTime:1,createGain:node,createBiquadFilter:node,createBufferSource:node,createStereoPanner:node,createOscillator:()=>({...node(),tone:true})}
  audio.play(name)
  return {top:Math.max(...tones),loud:Math.max(...levels),count:levels.length}
 }
 const stars=[0,1,2,3,4].map(i=>heard('star'+i)),sparks=[0,1,2,3,4].map(i=>heard('spark'+i)),near=[0,1,2,3].map(i=>heard('near'+i))
 for(const list of [stars,sparks,near])for(let i=1;i<list.length;i++)assert(list[i].top>list[i-1].top)
 assert(Math.abs(stars[4].top/stars[0].top-2)<.01)
 for(let i=0;i<5;i++){assert(sparks[i].loud<stars[i].loud);assert(sparks[i].top>=stars[i].top-1)}
 for(const n of near)assert(n.loud<stars[0].loud/2)
 assert(heard('clap').count>=4)
})
