import test from 'node:test'
import assert from 'node:assert/strict'
import {LegMotion,shove} from '../kick-motion.js'

const quiet={leg:null,foot:0,knee:0,up:0,kicked:false,age:1e6,hit:null,call:null}
const up=(leg,foot,knee,o={})=>({...quiet,leg,foot,knee,...o})
const landed=(leg,kick,age,o={})=>({...quiet,age,hit:{id:kick,kick,leg,x:0,y:600,anchor:{id:'trunk',u:0,v:174},level:'solid',power:.7,...o}})
// Draws sixty pictures a second and returns what each one showed.
const film=(m,from,to,k)=>{const out=[];for(let t=from;t<to;t+=1000/60)out.push({t,...m.view(k(t),t)});return out}
const only=(row,side)=>row.legs.find(l=>l.side===side)

test('no leg is drawn while both feet are on the floor',()=>{
 const m=new LegMotion()
 assert(film(m,0,300,()=>quiet).every(r=>r.legs.length===0))
})
test('the leg starts up in the first picture after his does, on his side, and keeps going up smoothly',()=>{
 const m=new LegMotion();film(m,0,100,()=>quiet)
 const jumpy=[.36,.2,.54,.43,.83,.82,.92],rows=film(m,100,340,t=>up('right',jumpy[Math.min(6,Math.floor((t-100)/33))],.3))
 assert(only(rows[0],1).lift>.05,'nothing in the first picture');assert.equal(only(rows[0],-1),undefined)
 const lift=rows.map(r=>only(r,1).lift);assert(lift.at(-1)>.9,'ends at '+lift.at(-1))
 for(let i=1;i<lift.length;i++)assert(lift[i]>lift[i-1]-.05&&lift[i]<lift[i-1]+.36,'jumps '+lift[i-1]+' to '+lift[i])
})
test('a leg the camera mixes up for a few frames stays on its side',()=>{
 const m=new LegMotion(),rows=film(m,0,300,t=>up(t>120&&t<190?'left':'right',.7,.5))
 assert(rows.every(r=>!only(r,-1)))
 const other=film(m,300,900,()=>up('left',.7,.5));assert(only(other.at(-1),-1).lift>.9);assert.equal(only(other.at(-1),1),undefined)
})
test('a kick snaps out from where the leg is, holds, comes back and leaves',()=>{
 const m=new LegMotion();film(m,0,200,()=>up('left',.6,.6))
 const rows=film(m,200,1100,t=>({...landed('left',1,t-200),leg:t<500?'left':null,foot:.7,knee:.6,kicked:true}))
 const reach=rows.map(r=>only(r,-1)?.reach??0),at=ms=>reach[Math.round(ms*.06)]
 assert(reach[0]>=.25);assert(at(67)>.97);assert(at(150)>.97);assert(at(420)<.02)
 assert(rows.at(-1).legs.length===0,'the leg is left hanging')
 assert.equal(only(rows[3],-1).level,'solid');assert.deepEqual(only(rows[3],-1).anchor,{id:'trunk',u:0,v:174})
})
test('a kick that was never seen coming, like one from the keys, still shows the whole leg',()=>{
 const m=new LegMotion();m.view(quiet,0)
 const rows=film(m,16,900,t=>landed('right',1,t-16))
 assert(only(rows[4],1).reach>.97&&only(rows[4],1).lift>.8);assert.equal(rows.at(-1).legs.length,0)
})
test('the other leg can kick while the first one is still coming back',()=>{
 const m=new LegMotion();film(m,0,250,t=>landed('right',1,t))
 const row=film(m,250,330,t=>landed('left',2,t-250)).at(-1)
 assert(only(row,-1).reach>.9);assert(only(row,1).reach>0&&only(row,1).reach<.9)
})
test('a second kick from the same leg never jumps back first',()=>{
 const m=new LegMotion(),a=film(m,0,240,t=>landed('right',1,t)).at(-1),b=m.view(landed('right',2,0),250)
 assert(only(b,1).reach>=only(a,1).reach-.15)
})
test('a new round, or a kick from before it, starts with no leg',()=>{
 const m=new LegMotion();film(m,0,100,()=>up('right',.9,.9));m.clear()
 assert.deepEqual(m.view(quiet,120).legs,[]);assert.deepEqual(m.view(landed('left',9,4000),140).legs,[])
})
test('each picture gets its own copy, so a replay keeps what was drawn',()=>{
 const m=new LegMotion(),a=m.view(up('right',.9,.9),0),kept=JSON.stringify(a);m.view(up('right',.9,.9),100);assert.equal(JSON.stringify(a),kept)
 assert.deepEqual(JSON.parse(kept),a)
})
test('a kick drives him back at three sizes, and he is back before long',()=>{
 const top=(level,power)=>Math.max(...Array.from({length:100},(_,i)=>shove(i*10,level,power).back))
 const touch=top('touch',.1),solid=top('solid',.65),huge=top('huge',1)
 assert(touch>.05&&touch<.6*solid);assert(solid<.7*huge);assert(huge<=1)
 for(const [level,by] of [['touch',330],['solid',520],['huge',820]]){assert.deepEqual(shove(by,level,.7),{back:0,fold:0});assert(shove(60,level,.7).fold>.7*top(level,.7))}
 assert.deepEqual(shove(-1,'huge',1),{back:0,fold:0});assert.deepEqual(shove(NaN,'huge',1),{back:0,fold:0})
})
