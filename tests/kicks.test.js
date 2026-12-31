import test from 'node:test'
import assert from 'node:assert/strict'
import {KickDetector} from '../kicks.js'
import {stick,play,kickAt,bump} from './stick-player.js'

const random=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32}

test('a clear kick gives one event for the leg that lifted, at every frame rate',()=>{
 for(const fps of [12,15,20,30,60])for(const i of [0,1]){
  const {kicks,settled}=play(new KickDetector(),4000,kickAt(i,2000),{fps})
  assert.equal(kicks.length,1,`${fps} per second, leg ${i}`)
  assert.equal(kicks[0].leg,i?'right':'left')
  assert.equal(settled.length,1)
  assert.equal(settled[0].id,kicks[0].id)
 }
})
test('the event comes on the way up and says when the foot left the floor',()=>{
 for(const fps of [20,60]){
  const {kicks:[e]}=play(new KickDetector(),4000,kickAt(1,2000),{fps})
  assert.ok(e.at>2000&&e.at<=2000+(fps===60?200:260),`${fps}: ${e.at}`)
  assert.equal(e.at,e.measuredAt)
  assert.ok(e.liftedAt>=1900&&e.liftedAt<=2100)
 }
})
test('body size, picture shape and distance do not change the answer',()=>{
 for(const leg of [.1,.22,.4])for(const aspect of [9/16,3/4,16/9]){
  const {kicks}=play(new KickDetector(),4000,kickAt(0,2000),{leg,aspect,floor:Math.min(1.45,.95/aspect)})
  assert.equal(kicks.length,1,`leg ${leg} shape ${aspect}`)
 }
})
test('feet low in a wide picture are seen as far down as in a normal one',()=>{
 const heard=(down,edges)=>{const d=new KickDetector();return play({update:(f,o)=>d.update({...f,edges},o)},4000,kickAt(1,2000),{leg:.2,floor:(.5+(down-.5)*(edges?2:1))*16/9}).kicks.length}
 for(const edges of [undefined,[-.8,1.8,-.5,1.5]]){
  for(const down of [.75,.85,.95])assert.equal(heard(down,edges),1,edges+' '+down)
  assert.equal(heard(1.2,edges),0,'below the true picture')
 }
})
test('uneven frames, short gaps and a noisy track still give one kick',()=>{
 for(let seed=1;seed<=20;seed++){
  const r=random(seed),clock=()=>r()<.06?170:35+r()*35
  const {kicks}=play(new KickDetector(),4500,kickAt(seed%2,2300),{clock,noise:.006,random:r})
  assert.equal(kicks.length,1,`seed ${seed}`)
  assert.equal(kicks[0].leg,seed%2?'right':'left')
 }
})
test('stepping, squatting, ducking, bouncing, slipping and a small foot lift stay quiet, also in a drill',()=>{
 const moves={
  still:()=>({}),
  'step in':t=>({step:[.12*bump(t,2000,200,5000,1),.12*bump(t,2300,200,5000,1)]}),
  'front foot in and back':t=>({step:[.2*bump(t,2000,150,500,200),0]}),
  squat:t=>({hip:.45*bump(t,2000,500,300,500)}),
  duck:t=>({hip:.25*bump(t,2000,200,60,200),lean:.05*bump(t,2000,200,60,200)}),
  bounce:t=>({foot:[.07*Math.abs(Math.sin(t/140)),.07*Math.abs(Math.sin(t/140))],hip:-.05*Math.abs(Math.sin(t/140))}),
  jump:t=>({foot:[.35*bump(t,2000,150,30,150),.35*bump(t,2000,150,30,150)],hip:-.35*bump(t,2000,150,30,150)}),
  slip:t=>({lean:.12*bump(t,2000,250,60,250)}),
  'light foot':t=>({foot:[.1*bump(t,2000,150,60,150),0]})
 }
 for(const [name,motion] of Object.entries(moves))for(const expected of [false,true]){
  const {kicks}=play(new KickDetector(),5000,motion,{options:{expected},noise:.002,random:random(9)})
  assert.equal(kicks.length,0,`${name}${expected?' in a drill':''}`)
 }
})
test('walking up to the phone and back does not kick',()=>{
 const d=new KickDetector()
 const {kicks}=play(d,9000,t=>{
  const near=bump(t,2000,2200,1000,2200),leg=.3+.5*near,stride=t>2000&&t<7400?Math.sin(t/260):0
  return {leg,floor:1.3+.5*near,foot:[.14*Math.max(0,stride),.14*Math.max(0,-stride)],knee:[.1*Math.max(0,stride),.1*Math.max(0,-stride)]}
 },{fps:20})
 assert.equal(kicks.length,0)
})
test('speed without height never triggers',()=>{
 const {kicks}=play(new KickDetector(),4000,t=>({side:[0,-.5*bump(t,2000,90,20,90)]}),{fps:30})
 assert.equal(kicks.length,0)
})
test('a drill accepts knees and small kicks that are ignored otherwise',()=>{
 const small=kickAt(1,2000,{foot:.27,knee:.3,side:.12}),bent=kickAt(0,2000,{foot:.24,knee:.55,side:.02})
 for(const [name,motion] of Object.entries({small,bent})){
  assert.equal(play(new KickDetector(),4000,motion,{fps:30}).kicks.length,0,name)
  const {kicks}=play(new KickDetector(),4000,motion,{fps:30,options:{expected:true}})
  assert.equal(kicks.length,1,name+' in a drill')
  assert.equal(kicks[0].expected,true)
 }
})
test('one kick per lift: holding the leg out does not repeat, two quick kicks give two',()=>{
 assert.equal(play(new KickDetector(),6000,kickAt(1,2000,{hold:1800})).kicks.length,1)
 const twice=t=>{const a=kickAt(1,2000)(t),b=kickAt(1,2620)(t);return {foot:a.foot.map((v,i)=>v+b.foot[i]),knee:a.knee.map((v,i)=>v+b.knee[i])}}
 assert.equal(play(new KickDetector(),5000,twice).kicks.length,2)
 const both=t=>{const a=kickAt(0,2000)(t),b=kickAt(1,2700)(t);return {foot:a.foot.map((v,i)=>v+b.foot[i]),knee:a.knee.map((v,i)=>v+b.knee[i])}}
 assert.deepEqual(play(new KickDetector(),5000,both).kicks.map(e=>e.leg),['left','right'])
})
test('the settled event carries height, side and strength',()=>{
 const run=(o,more)=>play(new KickDetector(),4000,kickAt(1,2000,o),{fps:30,options:{expected:true},...more}).settled[0]
 assert.equal(run({foot:.35,knee:.3}).height.band,'low')
 assert.equal(run({foot:1.2,knee:.6}).height.band,'body')
 assert.equal(run({foot:.4,knee:.6}).height.band,'body','a knee strike is as high as the knee')
 assert.equal(run({foot:1.75,knee:.8}).height.band,'head')
 assert.ok(Math.abs(run({foot:1,knee:.5}).height.value-.505)<.05,'half of standing height at the hip')
 assert.deepEqual(run({},{flat:true}).height,{band:null,value:null,confidence:0})
 for(const e of [run({}),run({foot:1.5})])for(const v of [e.height.confidence,e.aim.confidence,e.strength,e.legConfidence])assert.ok(v>=0&&v<=1)
 const {kicks:[first],settled:[last]}=play(new KickDetector(),4000,kickAt(1,2000,{foot:1.75}),{fps:30})
 assert.ok(first.height.confidence<=.35&&first.height.value<=last.height.value,'the first event is still on its way up')
 assert.ok(run({side:.3}).aim.x>run({side:-.1}).aim.x)
 assert.ok(run({up:140}).strength>run({up:420}).strength)
})
test('a leg in the air is reported before the kick and until it lands',()=>{
 const {states,kicks}=play(new KickDetector(),4000,kickAt(1,2000),{fps:30}),up=states.filter(s=>s.chamber)
 assert.ok(up.length>5)
 assert.ok(up[0].t<=kicks[0].at)
 assert.ok(up.every(s=>s.chamber.leg==='right'&&s.t>=1990&&s.t<=2700))
 assert.equal(states.at(-1).chamber,null)
 assert.ok(states.at(-1).landedAt>kicks[0].at&&states.at(-1).landedAt<2700)
 const slow=play(new KickDetector(),5000,t=>({foot:[.45*bump(t,2000,900,200,900),0],knee:[.3*bump(t,2000,900,200,900),0]}),{fps:30})
 assert.equal(slow.kicks.length,0)
 assert.ok(slow.states.some(s=>s.chamber))
 assert.equal(slow.states.at(-1).landedAt,null,'a foot put down without a kick is no landing')
})
test('without legs, without a person or on a repeated picture it says so and stays quiet',()=>{
 const d=new KickDetector(),r=play(d,3000,kickAt(1,2000),{seen:.1})
 assert.equal(r.kicks.length,0);assert.ok(r.states.every(s=>!s.ready))
 for(const bad of [{t:4000,p:null,aspect:1},{t:4010,p:[],aspect:1},{t:NaN,p:null},{t:4020,p:stick().p,aspect:0}])assert.deepEqual(d.update(bad),{ready:false,events:[],chamber:null,landedAt:null})
 const e=new KickDetector(),f=stick({t:0});e.update(f);assert.deepEqual(e.update(f).events,[])
})
test('after a break or a new position the feet are learned again',()=>{
 const d=new KickDetector();play(d,3000,()=>({}))
 const after=play(d,4000,kickAt(0,1500),{start:9000,leg:.62,floor:1.6})
 assert.equal(after.kicks.length,1)
 d.reset();assert.equal(play(d,4000,kickAt(1,2000),{start:20000}).kicks.length,1)
 d.clear();assert.equal(play(d,4000,kickAt(1,2000),{start:0}).kicks.length,1)
})
test('the pose packet is only read',()=>{
 const d=new KickDetector(),deep=o=>{if(o&&typeof o==='object'){Object.freeze(o);Object.values(o).forEach(deep)}return o}
 let n=0
 for(let t=0;t<4000;t+=50){const f=stick({...kickAt(1,2000)(t),t}),before=JSON.stringify(f);n+=d.update(deep(f)).events.length;assert.equal(JSON.stringify(f),before)}
 assert.ok(n>0)
})
test('a moment of mixed-up legs in the middle of a kick is not a landing',()=>{
 for(const fps of [20,30,60])for(const [up,hold,down] of [[220,60,260],[600,100,600]])for(const share of [.5,.8,1])for(const swapped of [false,true])for(const expected of [false,true]){
  const from=2000+up*share,motion=kickAt(1,2000,{foot:1.5,up,hold,down})
  const {kicks,settled,states}=play(new KickDetector(),5000,t=>{
   const m=motion(t),lost=t>=from&&t<from+1000/fps+.01
   return !lost?m:swapped?{foot:[.35,.02],knee:[.1,0]}:{}
  },{fps,options:{expected}})
  const name=`${fps} per second, rise ${up}, at ${share}, swapped ${swapped}, drill ${expected}`
  assert.equal(kicks.length,1,name);assert.equal(kicks[0].leg,'right',name);assert.equal(settled.length,1,name)
  const landed=states.at(-1).landedAt,floor=2000+up+hold+down
  assert.ok(landed>floor-.45*down&&landed<=floor+50,`${name}: landed at ${landed}`)
  assert.ok(states.every(s=>s.landedAt==null||s.t>floor-.45*down),name)
 }
})
test('a second kick from the same leg without a rest still counts, at every frame rate',()=>{
 const sum=(a,b)=>({foot:a.foot.map((v,i)=>v+b.foot[i]),knee:a.knee.map((v,i)=>v+b.knee[i])})
 for(const fps of [12,15,20,30,60])for(const gap of [560,620,700])for(const second of [1,1.6]){
  const {kicks}=play(new KickDetector(),5000,t=>sum(kickAt(1,2000)(t),kickAt(1,2000+gap,{foot:second})(t)),{fps})
  assert.equal(kicks.length,2,`${fps} per second, ${gap} ms apart, second ${second}`)
 }
})
test('it only says ready while a kick could be counted',()=>{
 for(const expected of [false,true])for(const hidden of [0,1]){
  const d=new KickDetector(),starts=[4000,6500,9000,13000,15000],states=[]
  let caught=0
  for(let t=0;t<17000;t+=50){
   const lift=starts.map(s=>kickAt(1,s)(t)),of=k=>[0,1].map(i=>lift.reduce((a,m)=>a+m[k][i],0))
   const f=stick({t,foot:of('foot'),knee:of('knee'),side:of('side')}),blind=t>2000&&t<11000
   if(blind)f.p=f.p.map((v,i)=>i===27+hidden?[...v.slice(0,3),.2]:v)
   const r=d.update(f,{expected});states.push({t,ready:r.ready,chamber:r.chamber});caught+=r.events.filter(e=>e.type==='kick'&&e.at>12000).length
  }
  const during=(a,b)=>states.filter(s=>s.t>=a&&s.t<b)
  assert.ok(during(1000,2000).every(s=>s.ready))
  assert.ok(during(4000,11000).every(s=>!s.ready&&!s.chamber),'an unseen foot')
  assert.ok(during(11500,12900).every(s=>s.ready),'seen again')
  assert.equal(caught,2)
 }
})
test('losing the player for a moment in the middle of a kick is not a landing either',()=>{
 for(const fps of [20,30,60])for(const expected of [false,true]){
  const d=new KickDetector(),motion=kickAt(1,2000,{foot:1.5,up:400,hold:150,down:450}),step=1000/fps,kicks=[],landed=new Set()
  for(let t=0;t<5000;t+=step){
   const mixed=t>=2420&&t<2420+step||t>=2560&&t<2560+step,gone=!mixed&&t>=2420&&t<2560
   const r=d.update(gone?{t,p:null,world:null,aspect:9/16}:stick({...(mixed?{}:motion(t)),t}),{expected})
   kicks.push(...r.events.filter(e=>e.type==='kick'));if(r.landedAt!=null)landed.add(r.landedAt)
  }
  assert.equal(kicks.length,1,`${fps} per second, drill ${expected}`)
  assert.ok([...landed].every(t=>t>2750),`${fps} per second: landed at ${[...landed]}`)
 }
})
test('a wobble on the way down is not a second kick',()=>{
 for(const fps of [20,30,60])for(const expected of [false,true]){
  const path=[[2000,0],[2200,1.8],[2400,1.8],[2500,.5],[2590,.45],[2640,.87],[2720,.87],[2860,0]]
  const height=t=>{const n=path.findIndex(p=>p[0]>t);if(n<1)return 0;const [a,b]=[path[n-1],path[n]];return a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0])}
  const {kicks}=play(new KickDetector(),5000,t=>({foot:[0,height(t)],knee:[0,.55*height(t)]}),{fps,options:{expected}})
  assert.equal(kicks.length,1,`${fps} per second, drill ${expected}`)
 }
})
test('a kick that lands in front has landed, though the feet are no longer level',()=>{
 for(const fps of [12,20,30,60])for(const forward of [.16,.3])for(const expected of [false,true]){
  const motion=kickAt(1,2000),wave=t=>.012*Math.sin(t/37)
  const {kicks,states}=play(new KickDetector(),5000,t=>({...motion(t),step:[wave(t),t>2400?forward:0]}),{fps,options:{expected}})
  const name=`${fps} per second, ${forward} forward, drill ${expected}`
  assert.equal(kicks.length,1,name)
  assert.ok(states.filter(s=>s.t>2540+280).every(s=>!s.chamber?.kicked),name)
  assert.ok(states.at(-1).landedAt>2350&&states.at(-1).landedAt<2700,name)
 }
})
test('quick kicks and knees from alternate legs all count, though both feet are hardly ever down together',()=>{
 const sum=ms=>Object.fromEntries(['foot','knee','side'].map(k=>[k,[0,1].map(i=>ms.reduce((a,m)=>a+m[k][i],0))]))
 for(const fps of [12,15,20,30,60])for(let ph=0;ph<60;ph+=15){
  const {kicks}=play(new KickDetector(),5000,t=>sum([kickAt(0,2000+ph)(t),kickAt(1,2540+ph)(t)]),{fps})
  assert.deepEqual(kicks.map(e=>e.leg),['left','right'],`${fps} per second, ${ph}`)
 }
 for(const fps of [20,30,60]){
  const knee=(i,at)=>kickAt(i,at,{foot:.6,knee:.8,side:0,up:180,hold:20,down:180})
  const {kicks}=play(new KickDetector(),6000,t=>sum([0,1,2,3,4,5].map(n=>knee(n%2,2000+350*n)(t))),{fps,options:{expected:true}})
  assert.deepEqual(kicks.map(e=>e.leg),['left','right','left','right','left','right'],`knees at ${fps} per second`)
 }
})
test('a raised foot that jumps to the other side of the picture is the same kick',()=>{
 for(const fps of [20,30,60])for(const expected of [false,true]){
  const motion=kickAt(1,2000,{foot:1.6,up:250,hold:150,down:300})
  const {kicks}=play(new KickDetector(),5000,t=>{const m=motion(t),swap=t>=2260&&t<2420;return swap?{foot:[...m.foot].reverse(),knee:[...m.knee].reverse()}:m},{fps,options:{expected}})
  assert.deepEqual(kicks.map(e=>e.leg),['right'],`${fps} per second, drill ${expected}`)
 }
})
