import test from 'node:test'
import assert from 'node:assert/strict'
import {Presence} from '../presence.js'
import {Hands} from '../current.js'

const person=({turn=0,down=0,x=.5}={})=>{
 const p=Array.from({length:33},()=>[x,.5,0,.95]),k=Math.cos(turn*Math.PI/180)
 const put=(i,dx,y)=>{p[i]=[x+dx*k,y+down,0,.95]}
 put(0,0,.30);put(11,.10,.38);put(12,-.10,.38);put(13,.12,.47);put(14,-.12,.47);put(15,.05,.33);put(16,-.05,.33)
 put(23,.07,.58);put(24,-.07,.58);put(25,.07,.74);put(26,-.07,.74);put(27,.07,.9);put(28,-.07,.9)
 return p
}
const metres=({down=0}={})=>{const w=Array.from({length:33},()=>[0,0,0]);w[0]=[0,-.62+3*down,0];w[27]=w[28]=[0,.74,0];return w}
const frame=(who,aspect=.75)=>({p:who?person(who):null,world:who?metres(who):null,aspect})
// Plays pieces of [ms, what he does] at 24 pictures a second.
function play(p,pieces,{boxing=true,from=0,step=1000/24}={}){
 let t=from,at=from;const out=[]
 for(const [ms,make] of pieces){at+=ms;for(;t<at;t+=step)out.push({t,away:p.update(frame(make?.(1-(at-t)/ms)),t,boxing)})}
 out.end=t;return out
}
const front=()=>({}),back=()=>({turn:180}),side=()=>({turn:80})
const firstAway=o=>o.find(x=>x.away)?.t

test('the clock stops soon after the player turns away or bends down to the floor',()=>{
 for(const gone of [back,side,()=>({down:.25})]){
  const t=firstAway(play(new Presence(),[[4000,front],[4000,gone]]))-4000
  assert.ok(t>=950&&t<=1150,String(t))
 }
})
test('no kick and no spinning step stops the clock, not even one after the other',()=>{
 const kicks=Array.from({length:6},()=>[[867,back],[120,front],[867,side],[120,front]]).flat()
 assert.equal(firstAway(play(new Presence(),[[4000,front],...kicks])),undefined)
 const spins=Array.from({length:5},()=>[1100,k=>({turn:360*k})])
 assert.equal(firstAway(play(new Presence(),[[4000,front],...spins])),undefined)
})
test('a kick that turns him right round is not leaving, but staying turned after it is',()=>{
 const p=new Presence();play(p,[[4000,front]])
 const turned=(from,ms,kicking)=>{for(let t=from;t<from+ms;t+=1000/24)if(p.update(frame(back()),t,true,kicking))return t;return null}
 assert.equal(turned(4000,1600,true),null)
 const gone=turned(5600,2000,false);assert.ok(gone-5600>=900&&gone-5600<=1100,String(gone))
})
test('deep ducks, slips and a hole in the video are not leaving',()=>{
 const ducks=Array.from({length:4},()=>[[1500,()=>({down:.1})],[400,front]]).flat()
 assert.equal(firstAway(play(new Presence(),[[4000,front],...ducks])),undefined)
 const p=new Presence(),a=play(p,[[4000,front],[200,back]]),b=play(p,[[300,back],[500,front]],{from:a.end+2000})
 assert.equal(firstAway([...a,...b]),undefined)
})
test('nothing starts again on his back, and he is waited for until he has faced the camera',()=>{
 const p=new Presence(),stop=play(p,[[4000,front],[1300,back]])
 assert.ok(stop.at(-1).away)
 const wait=play(p,[[5000,back],[1000,side]],{boxing:false,from:stop.end})
 assert.ok(wait.every(x=>x.away))
 const flip=play(p,[[80,front],[2000,back]],{boxing:false,from:wait.end})
 assert.ok(flip.every(x=>x.away),'one confused picture is not a turn')
 const home=play(p,[[2000,front]],{boxing:false,from:flip.end}),t=home.find(x=>!x.away).t-flip.end
 assert.ok(t>=300&&t<=450,String(t))
 assert.equal(firstAway(play(p,[[3000,front]],{from:home.end})),undefined)
})
test('a player who starts with his back turned is waited for, one who faces the camera is not',()=>{
 assert.equal(new Presence().update({p:person(back()),aspect:.75},0,false),true)
 assert.equal(new Presence().update({p:person(),aspect:.75},0,false),false)
})
test('after bending down the clock waits until he is up, wherever he then stands',()=>{
 const p=new Presence(),stop=play(p,[[4000,front],[1500,()=>({down:.25})]])
 assert.ok(stop.at(-1).away)
 const wait=play(p,[[6000,()=>({down:.25})]],{boxing:false,from:stop.end});assert.ok(wait.every(x=>x.away))
 const up=play(p,[[800,()=>({down:.01,x:.3})]],{boxing:false,from:wait.end});assert.equal(up.at(-1).away,false)
})
test('stepping back, so that everything stands lower and smaller in the picture, is not bending down',()=>{
 const p=new Presence();play(p,[[4000,front]])
 let away=false
 for(let t=4000;t<8000;t+=40){const f=frame({});f.p=f.p.map(([x,y,...r])=>[.5+(x-.5)*.6,.55+(y-.5)*.6,...r]);away||=p.update(f,t,true)}
 assert.equal(away,false)
})
test('no picture of a person changes nothing by itself',()=>{
 const p=new Presence()
 assert.equal(firstAway(play(p,[[4000,front],[5000,null]])),undefined)
})
test('the detector never takes a turned body for a new place to stand',()=>{
 const place=turned=>{
  const d=new Hands();let moved=0
  const feed=(ms,make,from)=>{for(let t=from;t<from+ms;t+=40)if(d.update({t,at:t,p:person(make()),aspect:.75,world:null,turned:turned&&make!==front}).recentered)moved++}
  feed(2000,front,0);feed(3000,()=>({turn:65}),2000)
  return moved
 }
 assert.ok(place(false)>0);assert.equal(place(true),0)
})
test('turned is said from the first turned picture, away only after a kick could be over',()=>{
 const p=new Presence();play(p,[[4000,front]]);assert.equal(p.turning,false)
 play(p,[[80,back]],{from:4000});assert.equal(p.turning,true);assert.equal(p.away,false)
})
test('feet out of the picture say nothing about his height',()=>{
 // The tracker then makes up the ankles, here right below his hips.
 const cut=(t,seen)=>{const f=frame({});for(const i of [27,28])f.p[i]=[...f.p[i].slice(0,3),seen];f.world[27]=f.world[28]=[0,.05,0];return f}
 for(const seen of [.18,.48]){
  const p=new Presence();play(p,[[4000,front]])
  for(let t=4000;t<9000;t+=42)assert.equal(p.update(cut(t,seen),t,true),false,'feet seen '+seen)
 }
 const never=new Presence();for(let t=0;t<9000;t+=42)assert.equal(never.update(cut(t,.2),t,true),false)
 assert.ok(firstAway(play(never,[[3000,back]],{from:9000})),'his back is still seen')
})
test('with one foot out of the picture bending down is still seen',()=>{
 const p=new Presence();let away=false
 for(let t=0;t<7000;t+=42){const f=frame(t<4000?{}:{down:.25});f.p[28][3]=.2;f.world[28]=[0,-.3,0];away=p.update(f,t,true)}
 assert.equal(away,true)
})
test('why he is waited for: turned round or bent down',()=>{
 const why=(make,then)=>{const p=new Presence(),a=play(p,[[4000,front],[1500,make]]);if(then)play(p,then,{boxing:false,from:a.end});return p.why}
 const down=()=>({down:.25})
 assert.equal(why(front),null);assert.equal(why(back),'turned');assert.equal(why(side),'turned');assert.equal(why(down),'low')
 assert.equal(why(down,[[1000,back]]),'turned');assert.equal(why(back,[[1000,down]]),'low')
 assert.equal(why(down,[[200,front]]),'low','the card does not change while he gets up')
 assert.equal(why(down,[[1000,front]]),null)
})
test('after he turned away in a rest his stance is learned again where he then stands',()=>{
 // Someone who turns away and comes back nearer stands higher in the picture.
 // The stance from before would sit too low for the rest of the round.
 const p=new Presence(),d=new Hands(),nearer=f=>{f.p=f.p.map(([x,y,...r])=>[x,y-.07,...r]);return f}
 let t=0,backs=0
 const feed=(ms,make)=>{for(const end=t+ms;t<end;t+=42){const f=make(),away=p.update(f,t,false);if(p.back){backs++;d.reset()}d.update({...f,t,at:t,turned:p.turning,...(away?{p:null,world:null}:{})})}}
 feed(1500,()=>frame({}));const before=d.base.nose[1];assert.equal(backs,0)
 feed(2000,()=>frame(back()));assert.equal(d.base.nose[1],before);assert.equal(backs,0)
 feed(1600,()=>nearer(frame({})));assert.equal(backs,1)
 assert.ok(Math.abs(d.base.nose[1]-(before-.07/.75))<.005,'learned where he stands now')
})
