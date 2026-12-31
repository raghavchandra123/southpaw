import test from 'node:test'
import assert from 'node:assert/strict'
import {PlayerSearch,body,same,tiles} from '../player-search.js'

const W=720,H=1280,aspect=W/H
// A standing body in full-picture coordinates. tall is nose to ankle, so today's player is about .5.
function person({x=.5,y=.45,tall=.5,hidden=[],vis=.97}={}){
 const at=(dx,dy)=>[x+dx*tall/aspect,y+dy*tall,0,vis]
 const p=Array.from({length:33},()=>at(0,-.45))
 p[0]=at(0,-.45)
 for(const [i,dx,dy] of [[11,.09,-.33],[12,-.09,-.33],[13,.13,-.2],[14,-.13,-.2],[15,.06,-.36],[16,-.06,-.36],
  [23,.05,0],[24,-.05,0],[25,.06,.28],[26,-.06,.28],[27,.07,.55],[28,-.07,.55],[29,.07,.57],[30,-.07,.57],[31,.09,.58],[32,-.09,.58]])p[i]=at(dx,dy)
 for(const i of hidden)p[i][3]=.05
 return p
}
const junk=(x=.2,y=.7)=>person({x,y,tall:.3,vis:.6}).map((a,i)=>i>22?[x+.01*i/33,y-.05,0,.1]:a)
const centre=p=>[(p[23][0]+p[24][0])/2,(p[23][1]+p[24][1])/2]

// The model as measured: a body needs about .3 of the shown height to be found, then stays held at any size.
class Room{
 constructor(people=[]){this.people=people;this.looks=0;this.views=[];this.forgot=0;this.cost=0;this.time=0;this.held=null;this.blink=0;this.wrong=null}
 now=()=>this.time
 show(p,r){return {p:p.map(a=>[(a[0]*W-r.x)/r.w,(a[1]*H-r.y)/r.h,a[2],a[3]]),world:p.map(a=>a.slice(0,3))}}
 find(r){
  const size=q=>(q[27][1]-q[0][1])*H/Math.max(r.w,r.h)
  const hit=this.people.filter(q=>{const [x,y]=centre(q);return size(q)>=.3&&size(q)<1&&x*W>r.x&&x*W<r.x+r.w&&y*H>r.y&&y*H<r.y+r.h}).sort((a,b)=>size(b)-size(a))[0]
  return hit||null
 }
 track=(view,t)=>{const r=this.follow(view,t);this.watch?.(r);return r}
 follow(view,t){
  assert(!(t<=this.at),'the tracker needs rising times');this.at=t
  const r=view?{x:view.x*W,y:view.y*H,w:view.z*W,h:view.z*H}:{x:0,y:0,w:W,h:H};this.views.push(view)
  if(this.blink>0){this.blink--;this.held=null;return null}
  if(this.held){
   const [x,y]=this.held.c
   const q=this.people.find(q=>{const s=this.show(q,r).p,c=centre(s),tall=s[27][1]-s[0][1];return Math.hypot(c[0]-x,c[1]-y)<.3*Math.max(tall,this.held.tall)&&tall/this.held.tall>.65&&tall/this.held.tall<1.5})
   if(!q){this.held=null;return null}
   return this.keep(this.show(q,r))
  }
  const q=this.find(r)
  if(q)return this.keep(this.show(q,r))
  return !view&&this.wrong?this.show(this.wrong,r):null
 }
 keep(o){this.held={c:centre(o.p),tall:o.p[27][1]-o.p[0][1]};return o}
 look=r=>{if(this.single)return;this.looks++;this.time+=this.cost;const q=this.find({x:r.x,y:r.y,w:r.side,h:r.side});if(q)return this.show(q,{x:r.x,y:r.y,w:r.side,h:r.side});return this.litter?.(r)||null}
 forget=t=>{assert(t>this.at);this.at=t;this.held=null;this.forgot++}
}
function rig(people,setup={}){
 const room=Object.assign(new Room(people),setup),s=new PlayerSearch(room)
 let t=1000
 const step=(dt=42)=>{t+=dt;const before=room.looks,r=s.update({w:W,h:H,t});return {...r,t,looks:room.looks-before}}
 const run=(n,dt)=>Array.from({length:n},()=>step(dt))
 return {room,s,step,run}
}
const close=(p,q,e=.01)=>assert(p&&Math.hypot(centre(p)[0]-centre(q)[0],centre(p)[1]-centre(q)[1])<e&&Math.abs(p[27][1]-q[27][1])<e,JSON.stringify([p&&centre(p),centre(q)]))

test('the body check passes a standing player at any size and refuses collapsed, upside-down and headless shapes',()=>{
 for(const tall of [.6,.5,.3,.15,.1])assert(body(person({tall}),aspect).whole)
 assert.equal(body(junk(),aspect).whole,false)
 assert.equal(body(person().map(a=>[a[0],1-a[1],a[2],a[3]]),aspect).loose,false)
 assert.equal(body(person({y:1.05,tall:1.3}),aspect).close,true)
 assert.equal(body([[.5,.2,0,1]],aspect),null)
 assert.equal(body(null,aspect),null)
})

test('at today\'s distance the tracker\'s own answer is returned untouched and nothing else runs',()=>{
 for(const tall of [.6,.5,.42]){
  const own=[],{room,run}=rig([person({tall})],{watch:r=>own.push(r)})
  const got=run(60)
  got.forEach((r,i)=>{assert.equal(r.p,own[i].p);assert.equal(r.world,own[i].world);assert.equal(r.search,null)})
  assert.equal(room.looks,0);assert.equal(room.forgot,0);assert(room.views.every(v=>v===null))
 }
})

test('a small body that is still sliding into place is not reported yet',()=>{
 const slide=i=>person({tall:.34,x:.5+.03*Math.max(0,8-i)}),{room,run}=rig([slide(0)]),got=[]
 for(let i=0;i<30;i++){room.people=[slide(i)];got.push(run(1)[0])}
 const first=got.findIndex(r=>r.p);assert(first>=8&&first<14,String(first));close(got[first].p,slide(30))
 const walk=i=>person({tall:.34,x:.3+.004*i}),b=rig([walk(0)]);let n=-1
 for(let i=0;i<20&&n<0;i++){b.room.people=[walk(i)];if(b.run(1)[0].p)n=i}
 assert.equal(n,3)
})

test('side-on at today\'s distance, with one leg behind the other, still counts at once',()=>{
 const own=[],{room,run}=rig([person({hidden:[25,27,29,31]})],{watch:r=>own.push(r)}),got=run(40)
 got.forEach((r,i)=>assert.equal(r.p,own[i].p))
 assert.equal(room.looks,0);assert.equal(room.forgot,0)
})

test('a faint figure in a crop is not a player, unless the player was just there',()=>{
 const faint=person({tall:.2,vis:.93}).map((a,i)=>i>0&&i<11||i>14&&i<23?[a[0],a[1],a[2],.6]:a)
 assert.equal(body(faint,aspect).whole,true)
 assert(rig([faint]).run(120).every(r=>r.p===null))
 const {room,run}=rig([person({tall:.2})]);run(40);room.people=[faint];room.blink=1
 assert(run(12).at(-1).p)
})

test('when a crop agrees with what the tracker already follows, the tracker is left alone',()=>{
 const who=person({tall:.45,vis:.93}),dim=who.map((a,i)=>i>24?[a[0],a[1],a[2],.4]:a)
 const own=[],{room,s,run}=rig([dim],{watch:r=>own.push(r),look:r=>room.show(who,{x:r.x,y:r.y,w:r.side,h:r.side})})
 const got=run(30),first=got.findIndex(r=>r.p)
 assert(first>0&&first<10,String(first));assert.equal(room.forgot,0);assert(room.views.every(v=>v===null))
 got.slice(first).forEach((r,i)=>assert.equal(r.p,own[first+i].p))
})

test('a smaller body has to hold for four pictures, then its own answer is returned untouched too',()=>{
 const own=[],{room,run}=rig([person({tall:.34})],{watch:r=>own.push(r)}),got=run(40)
 assert.deepEqual(got.slice(0,4).map(r=>[!!r.p,r.search?.state]),[[false,'settling'],[false,'settling'],[false,'settling'],[true,undefined]])
 got.slice(3).forEach((r,i)=>assert.equal(r.p,own[i+3].p))
 assert.equal(room.looks,0)
})

test('a distant player is found from scratch anywhere in the picture within a second, then followed in the whole picture',()=>{
 for(const tall of [.25,.2,.15,.12])for(const x of [.2,.5,.8])for(const y of [.35,.5,.65]){
  const who=person({x,y,tall}),{room,run}=rig([who]),limit=tall<.15?36:24,got=run(limit),first=got.findIndex(r=>r.p)
  assert(first>=3&&first<limit,`size ${tall} at ${x},${y}: ${first}`)
  for(const r of got.slice(first))close(r.p,who)
  assert(got.slice(0,first).every(r=>r.search?.state))
  const looks=room.looks,later=run(20)
  assert.equal(room.looks,looks,'no more searching once held')
  for(const r of later.slice(-8)){close(r.p,who);assert.equal(r.search,null)}
  assert.equal(room.views.at(-1),null)
 }
})

test('a wrong first answer in the whole picture neither counts as the player nor stops the search',()=>{
 for(const tall of [.2,.15]){
  const who=person({tall}),{run}=rig([who],{wrong:junk()}),got=run(30),first=got.findIndex(r=>r.p)
  assert(first>=3&&first<24)
  for(const r of got.slice(first))close(r.p,who)
 }
})

test('an empty room and furniture never give a player',()=>{
 for(const setup of [{},{wrong:junk()},{wrong:junk(),litter:r=>({p:junk(.5,.5),world:junk()})}]){
  const {run}=rig([],setup),got=run(500)
  assert(got.every(r=>r.p===null&&r.world===null&&r.search.state==='looking'))
 }
})

test('a shape seen for a frame or two is not trusted',()=>{
 const {room,run}=rig([person({tall:.2})])
 for(let i=0;i<200;i++){room.people=i%6<2?[person({tall:.2,x:i%12<6?.3:.7})]:[];assert.equal(run(1)[0].p,null)}
})

test('a distant player who slips from the tracker is back at once, in the same place',()=>{
 const who=person({tall:.18}),{room,run}=rig([who]);run(40)
 room.blink=1
 const got=run(30)
 assert(got.every(r=>r.p),'no gap in the results')
 for(const r of got)close(r.p,who)
 assert.equal(got.at(-1).search,null)
})

test('someone else in the room is never taken for a player who is momentarily missed',()=>{
 const who=person({tall:.2,x:.3}),other=person({tall:.45,x:.75,y:.5}),{room,run}=rig([who]);run(40)
 room.people=[who,other];room.blink=1
 for(const r of run(60))if(r.p)close(r.p,who)
 const near=person({tall:.5,x:.35}),b=rig([near]);b.run(20)
 b.room.people=[other];b.room.blink=1
 const got=b.run(8);assert(got.every(r=>r.p===null));assert(got.slice(1).some(r=>r.search.state==='other'))
 b.room.people=[near];b.room.held=null
 const back=b.run(30);assert(back.filter(r=>r.p).length>22);for(const r of back)if(r.p)close(r.p,near)
})

test('a player who comes back later somewhere else is taken again',()=>{
 const a=person({x:.25,tall:.45}),b=person({x:.75,tall:.45}),{room,run}=rig([a]);run(20)
 room.people=[];run(40);room.people=[b]
 const got=run(12);assert(got.some(r=>r.p));close(got.at(-1).p,b)
})

// Both models always see this person the same way. A frame costs what it cost on the Mac: about 10 ms to track and 5 or more for each look.
function plain(who,{w=W,h=H,track=10,look=5,model=true,extra}={}){
 let time=0,t=1000;const looks=[],world=[[0,0,0]],own={p:who,world}
 const s=new PlayerSearch({now:()=>time,forget(){},track:()=>{time+=track;return own},
  look(r){if(!model)return;time+=look;looks.push(r);const seen=extra?.(r)||who;return {p:seen.map(a=>[(a[0]*w-r.x)/r.side,(a[1]*h-r.y)/r.side,a[2],a[3]]),world}}})
 return {s,own,looks,step:(dt=42)=>s.update({w,h,t:t+=dt}),
  wait(ms){for(let n=0;n*42<ms;n++)if(this.step().p)return n*42;return Infinity}}
}
const costs=[[0,0],[8,4],[10,5],[10,6],[12,5],[20,10],[60,40]]

test('a player so near that the legs run out of the picture counts on the first frame, untouched',()=>{
 const near=[[{y:1.05,tall:1.2}],[{y:.6,tall:.8}],[{y:.72,tall:1.15,hidden:[25,26,27,28,29,30,31,32]},{w:1280,h:720}],[{y:.88,tall:1.5,hidden:[25,26,27,28,29,30,31,32]},{w:1280,h:720}]]
 for(const [who,view] of near)for(const [track,look] of costs){
  const a=view?.w/view?.h||aspect,p=person(who).map(q=>[.5+(q[0]-.5)*aspect/a,...q.slice(1)]),b=body(p,a)
  assert.equal(b.whole,false);assert.equal(b.close,true)
  const one=plain(p,{...view,track,look})
  for(let i=0;i<60;i++)assert.equal(one.step().p,p)
  assert.equal(one.looks.length,0)
 }
})

test('hidden legs or hips cost a player at most a second, however slow a look is and with no second model at all',()=>{
 for(const hidden of [[25,26,27,28],[23,24],[23,24,25,26,27,28]])for(const [track,look] of costs)for(const model of [true,false]){
  const ms=plain(person({tall:.45,hidden}),{track,look,model}).wait(60000)
  assert(ms>=600&&ms<=1000,JSON.stringify({hidden,track,look,model,ms}))
 }
})

test('a flickering hip or a missed picture does not start the wait again',()=>{
 const who=person({tall:.45,hidden:[25,26,27,28]}),dim=who.map((a,i)=>i===23?[a[0],a[1],a[2],.3]:a),one=plain(who)
 let n=0;const own=one.own
 one.s.eye.track=()=>++n%7===0?null:n%3===0?{...own,p:dim}:own
 assert(one.wait(60000)<=1500)
})

test('a crop that keeps finding somebody who is not there does not start the wait again either',()=>{
 const stray=person({x:.2,y:.4,tall:.2})
 for(const [track,look] of costs)for(const every of [1,2,5]){
  let n=0;const ms=plain(person({tall:.45,x:.6,hidden:[25,26,27,28]}),{track,look,extra:()=>++n%every===0&&stray}).wait(60000)
  assert(ms<=3000,JSON.stringify({track,look,every,ms}))
 }
})

// Furniture as the tracker misreads it: hips and shoulders seen, but slumped, with the nose level with the shoulders.
const slumped=(o={})=>{const p=person({x:.25,y:.85,tall:.3,vis:.9,hidden:[25,26,27,28],...o}),s=(p[11][1]+p[12][1])/2;return p.map((a,i)=>i<11?[a[0],s-.004,a[2],a[3]]:a)}
test('a slumped shape that only the tracker sees is never a player, and never stops the search for a real one',()=>{
 assert.equal(body(slumped(),aspect).loose,true)
 const {run}=rig([],{wrong:slumped()});assert(run(800).every(r=>r.p===null))
 const far=person({x:.7,y:.4,tall:.2}),inside=r=>{const [x,y]=centre(far),share=(far[27][1]-far[0][1])*H/r.side;return share>=.3&&share<1&&x*W>r.x&&x*W<r.x+r.side&&y*H>r.y&&y*H<r.y+r.side}
 for(const [track,look] of costs){
  const one=plain(slumped(),{track,look,extra:r=>inside(r)&&far});let i=0
  while(i<80&&one.step().search?.state!=='settling')i++
  assert(i<80,JSON.stringify({track,look}))
 }
})

test('a faint shape reaching out of the picture is furniture until the still model sees it too',()=>{
 const faint=person({y:.72,tall:1.15,vis:.8,hidden:[23,24,25,26,27,28,29,30,31,32,13,14,15,16]}).map((a,i)=>i>16&&i<23?[a[0],a[1],a[2],.2]:a),b=body(faint,aspect)
 assert.equal(b.trunk,true);assert.equal(b.close,false)
 const {run}=rig([],{wrong:faint});assert(run(800).every(r=>r.p===null))
 const ms=plain(faint).wait(60000);assert(ms>=1000&&ms<4000,String(ms))
})

test('a slumped shape both models keep seeing is taken for a player after a moment, not refused for good',()=>{
 for(const [track,look] of costs){const ms=plain(slumped(),{track,look}).wait(60000);assert(ms>=1000&&ms<4000,JSON.stringify({track,look,ms}))}
 const ms=plain(slumped(),{model:false}).wait(60000);assert(ms>=1000&&ms<4000,String(ms))
})

test('a player without visible hips stays held through a missed picture and is not searched for again',()=>{
 const one=plain(person({tall:.45,hidden:[23,24,25,26,27,28]}));one.wait(2000)
 const looks=one.looks.length;for(let i=0;i<200;i++)assert(one.step().p)
 assert.equal(one.looks.length,looks)
 const track=one.s.eye.track;one.s.eye.track=()=>null;one.step();one.s.eye.track=track
 assert(one.step().p)
})

test('slow machines take one look per frame, quick ones a few',()=>{
 const slow=rig([],{cost:40});assert(slow.run(40).every(r=>r.looks===1))
 const quick=rig([],{cost:5}),n=quick.run(40).map(r=>r.looks);assert(n.every(k=>k>=2&&k<=3),n.join())
})

test('without a second model the whole-picture answer still works and the reason is reported',()=>{
 const {room,run}=rig([person({tall:.2})],{single:true})
 assert(run(20).every(r=>r.p===null&&r.search.state==='starting'))
 room.people=[person()];room.held=null
 assert(run(1)[0].p)
})

test('crops cover the whole picture, big ones first',()=>{
 for(const [w,h] of [[720,1280],[960,1280],[1280,720]]){
  const all=tiles(w,h);assert(all.length<=40,all.length)
  assert(all.every((q,i)=>!i||q.side<=all[i-1].side))
  for(const share of [.2,.15])for(let x=.12;x<=.88;x+=.04)for(let y=.2;y<=.8;y+=.04){
   const tall=share*Math.max(w,h),cx=x*w,cy=y*h
   if(cy-.5*tall<0||cy+.6*tall>h)continue
   assert(all.some(q=>tall/q.side>=.3&&tall/q.side<.8&&cx-.2*tall>=q.x&&cx+.2*tall<=q.x+q.side&&cy-.5*tall>=q.y&&cy+.6*tall<=q.y+q.side),`${w}x${h} ${share} ${x} ${y}`)
  }
 }
})

test('distance allowed between two sightings grows with the time between them',()=>{
 const a=body(person({x:.3}),aspect),b=body(person({x:.8}),aspect)
 assert(same(a,a,0,aspect));assert(!same(a,b,42,aspect));assert(same(a,b,900,aspect))
 assert(!same(a,body(person({x:.3,tall:.2}),aspect),42,aspect))
})
