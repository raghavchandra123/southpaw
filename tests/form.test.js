import assert from 'node:assert/strict'
import test from 'node:test'
import {resultFor} from '../career/round.js'
import {roundForm,validForm,formGroups,braceNote} from '../career/form.js'
import {cornerAdvice,speakChoices} from '../career/interval.js'

function one(overrides={}){
 const base={kind:'fight',level:'club',clean:[],thrown:4,landed:0,bracedHits:0,performance:{shotTiming:{timed:4}}}
 return {...base,...overrides}
}
function shot(n,ms,more={}){
 return {hand:'left',motion:'straight',number:n,estimatedOutMs:ms,visibleMethod:'endpoints',visibleSpeed:3.4,...more}
}
function report(i=1,opts={}){
 return {level:'club',kind:'fight',form:{input:'pixel',braces:{}},ms:60000,thrown:i,clean:1,landed:1,
  braced:0,guarded:i,attacks:2*i,head:1,chest:0,body:0,counters:0,timed:0,...opts}
}
test('camera results keep only clear straights and do not double count duplicate or stale timings',()=>{
 const log=[shot(1,183),shot(1,100),shot(2,154,{motion:'hook'}),shot(3,111,{hand:'right',visibleMethod:'partial'}),
  shot(4,123,{reason:'interrupted'}),shot(5,103),shot(0,201)]
 const r=resultFor(one(),120000,'pixel',log)
 assert(validForm(r))
 assert.deepEqual(r.form,{input:'pixel',braces:{},left:{time:{18:1},pace:{34:1}},right:{time:{11:1},pace:{}}})
 for(const form of [roundForm(one({kind:'pair'}),'mac',log),roundForm(one(),'keys',log)]){
  assert(!form.left&&!form.right)
 }
 assert(!Object.hasOwn(resultFor(one(),90000),'form'))
 assert(validForm(report(3,{form:{input:'mac',braces:{}}})))
})
test('mixed input, level and drill history never leaks into the two comparison windows',()=>{
 const a=Array.from({length:12},(_,i)=>report(i+1))
 a.push(report(50,{form:{input:'keys',braces:{}}}),report(30,{level:'amateur'}),report(40,{kind:'guard'}))
 a.push(report(9,{kind:'spar',focus:'draw'}),report(17,{kind:'spar',focus:'open',form:{input:'mac',braces:{}}}))
 const old=report(600);delete old.form
 const g=formGroups([...a,old])
 assert.deepEqual(g.map(x=>[x.input,x.level]),[['mac','club'],['pixel','amateur'],['keys','club'],['pixel','club']])
 assert.equal(g[0].latest.thrown,17)
 assert.equal(g[0].needed,9)
 assert.equal(g[0].previous,null)
 assert.equal(g[3].latest.thrown,50)
 assert.equal(g[3].previous.thrown,25)
 assert.equal(g[3].latest.attacks,100)
 assert.equal(g[3].latest.ms,300000)
 assert.deepEqual(formGroups([old]),[])
})
test('low sample counts stay explicit and each punch gets equal weight in medians',()=>{
 const records=[
  report(8,{form:{input:'pixel',braces:{},left:{time:{14:2},pace:{33:1}}},timed:2}),
  report(7,{form:{input:'pixel',braces:{},left:{time:{12:6},pace:{20:2,30:1}},right:{time:{16:1},pace:{}}},timed:7})
 ]
 const {latest}=formGroups(records)[0]
 assert.deepEqual(latest.left.time,{count:8,value:12})
 assert.deepEqual(latest.left.pace,{count:4,value:25})
 assert.deepEqual(latest.right.time,{count:1,value:null})
 assert.deepEqual(latest.right.pace,{count:0,value:null})
})
test('invalid hand, counts, histogram and coverage cannot enter the career',()=>{
 const f={input:'pixel',braces:{}}
 const l={time:{14:1},pace:{30:1}}
 const good=report(3,{form:{...f,left:l},timed:1})
 assert(validForm(good))
 for(const form of [null,{...f,arms:[]},{...f,input:'keyboard'},{...f,braces:{rhythm:1}},
  {...f,braces:{constructor:1}},{...f,input:'keys',left:l},{...f,left:{time:{14:1},pace:{22:2}}},
  {...f,left:l,right:l},{...f,left:{time:{'1x':1},pace:{}}},{...f,right:{time:{10000:1},pace:{}}}]){
  assert(!validForm({...good,form}))
 }
 assert(!validForm({...good,kind:'bag'}))
})
test('advice uses recorded causes instead of diagnosing a player from how often a shot was braced',()=>{
 const clean=['target','lowSupport','lowSupport','unrecorded'].map(braceReason=>({braced:true,hand:'left',braceReason}))
 const s=one({clean,landed:4,bracedHits:4})
 const r=resultFor(s,120000,'mac')
 assert(validForm(r))
 assert.deepEqual(r.form.braces,{target:1,lowSupport:2})
 assert.match(cornerAdvice(r),/shoulder movement tracked on 2 of 4/)
 assert.equal(braceNote([{braced:30}]),'')
 assert(!cornerAdvice({...r,form:null}).includes('pattern'))
})
test('a price already in a spoken option is not announced twice',()=>{
 const a=speakChoices([{label:'Pay £40.',cost:40},{label:'Take £80.',effects:{cash:80}}],50)
 assert(!a.includes('pounds'))
 assert.match(speakChoices([{label:'Pay £40.',cost:40}],30),/Unavailable/)
})
