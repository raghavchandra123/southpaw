import assert from 'node:assert/strict'
import test from 'node:test'
import {RoundTape} from '../career/tape.js'
function input(){
 const tape=new RoundTape()
 let number=0
 return {
  punch(at,features={},complete=true){
   tape.recents=Array.from({length:12},(_,i)=>({t:at-(11-i)*50}))
   tape.last=at
   tape.record({type:'punch',at,number:++number,hand:'left',zone:'head',...features},at)
   for(const c of tape.picks.values())if(c.at===at&&complete)c.frames.push({t:at+620})
  },
  review(){return tape.review([],'fight')},
  finish(kind='fight'){
   const result=tape.finish([],kind)
   assert(result.length<=4)
   for(const a of result)for(const b of result)if(a!==b){
    assert.notEqual(a.key,b.key)
    assert(Math.abs(a.at-b.at)>=1820)
   }
   return result
  }
 }
}
const miss={missed:true,zone:'miss',contact:{zone:'miss',missDirection:'High'}}
const block={blocked:true,contact:{zone:'glove'}}
test('a correction at the bell cannot erase a usable earlier miss',()=>{
 const r=input()
 r.punch(1000,miss)
 r.punch(4500,{counter:true})
 r.punch(8900,miss,false)
 assert.deepEqual(r.finish().map(c=>c.at),[1000,4500])
})
test('a blocked shot must not obscure the sole usable successful example',()=>{
 const r=input()
 r.punch(1000,miss)
 r.punch(5800,block)
 r.punch(6200,{counter:true})
 assert.deepEqual(r.finish().map(c=>c.key).sort(),['miss','reply'])
})
test('the short cut includes a success and a correction, and a longer cut includes a block and a miss',()=>{
 const r=input()
 r.punch(1000,miss)
 r.punch(4700,{counter:true})
 r.punch(7100,block)
 r.punch(12000,{braced:true})
 r.punch(16000,{guardBreak:true})
 const rows=r.finish().map(c=>c.key)
 assert(rows.slice(0,2).includes('reply'))
 assert(rows.slice(0,2).some(v=>['miss','guard'].includes(v)))
 assert(rows.includes('miss')&&rows.includes('guard'))
})
test('pad replays prefer the punches that earned a high or low mark',()=>{
 const r=input()
 const pad=(zone,y,mark)=>({zone,contact:{zone,pad:0},aim:{y},...(mark?{mark}:{})})
 r.punch(1000,pad('head',-.6,'high'));r.punch(3200,pad('chest',-.1,'low'))
 r.punch(6700,miss);r.punch(9000,pad('head',.31));r.punch(12000,pad('chest',.95))
 const clips=r.finish('pads')
 assert.equal(clips[0].key,'miss')
 assert.deepEqual(clips.slice(1).map(c=>c.e.mark).sort(),['high','low'])
})
test('a light miss still explains where the fist went',()=>{
 const r=input()
 r.punch(1100,{...miss,weak:true})
 const [c]=r.finish('ladder')
 assert.equal(c.key,'miss')
 assert.match(c.text.tip,/down/)
})

test('a common bracing issue gets the first replay and a separate manual example',()=>{
 const r=input()
 r.punch(1000,miss)
 r.punch(3250,block)
 r.punch(5550,{braced:true,braceReason:'target'})
 r.punch(7900,{braced:true,braceReason:'target'})
 r.punch(10200,{braced:true,braceReason:'target'})
 r.punch(12700,{counter:true})
 r.punch(15200,{weak:true,decision:{weakReasons:['tired']}})
 const {clips,lessons}=r.review()
 assert.equal(clips[0].key,'brace')
 assert.equal(clips[1].key,'reply')
 assert.equal(clips.length,4)
 assert.equal(lessons.length,4)
 assert.equal(lessons[0].count,3)
 assert.match(lessons[0].clip.text.tip,/height/)
 assert.match(lessons.find(x=>x.clip.key==='light').clip.text.tip,/stamina/)
 assert.deepEqual(r.review(),{clips:[],lessons:[]})
})
test('the last incomplete shot cannot get a manual review button',()=>{
 const r=input()
 r.punch(1000,{braced:true},false)
 assert.deepEqual(r.review(),{clips:[],lessons:[]})
})
