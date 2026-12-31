import test from 'node:test'
import assert from 'node:assert/strict'
import {fistsUp,READ} from '../step-in.js'
import {Ready} from '../ready.js'
import {Hands} from '../current.js'

const at=(mode,more={})=>fistsUp({mode,since:0,...more})
test('fists up count in the lobby, in a pause and on a summary that could be read, nowhere else',()=>{
 assert.ok(at('lobby'));assert.ok(at('pause'))
 for(const mode of ['over','recap']){assert.equal(at(mode,{since:READ-1}),null);assert.ok(at(mode,{since:READ}))}
 for(const mode of ['cal','countdown','play','lost','scene'])assert.equal(at(mode,{since:1e6}),null,mode)
 assert.ok(READ>=8000&&READ<=20000)
})
test('nothing moves on while the page is covered, a window is open, a video saves or keys are used',()=>{
 for(const mode of ['lobby','pause','over','recap'])for(const no of ['hidden','dialog','saving'])assert.equal(at(mode,{since:1e6,[no]:true}),null,mode+' '+no)
 for(const mode of ['pause','over','recap'])assert.equal(at(mode,{since:1e6,keys:true}),null)
 assert.equal(at('lobby',{mac:true}),null);assert.equal(at('lobby',{closed:true}),null)
 assert.ok(at('pause',{mac:true}),'the built-in camera can end its own pause')
})

const down={w:[[.17,1.35],[-.17,1.35]],e:[[.2,.85],[-.2,.85]]},guard={w:[[.08,.25],[-.14,.22]],e:[[.3,.72],[-.32,.74]]},high={w:[[.5,-.75],[-.5,-.75]],e:[[.45,-.15],[-.45,-.15]]}
function body(arms,{back=false,side=false}={}){
 const T=.135,k=side?.15:back?-1:1,p=Array.from({length:33},()=>[.5,.36,0,.99]),put=(i,dx,dy)=>{p[i]=[.5+k*dx*T/.5625,.36+dy*T,0,.97]}
 put(11,.29,.37);put(12,-.29,.37);put(23,.17,1.37);put(24,-.17,1.37);put(25,.17,2.29);put(26,-.17,2.29);put(27,.17,3.2);put(28,-.17,3.2)
 for(const i of [0,1]){put(13+i,...arms.e[i]);put(15+i,...arms.w[i])}
 return {p,world:null,aspect:.5625,streamId:7}
}
const ready=()=>new Ready({detector:new Hands(),node:{},page:{}})
// Returns the moment, from the start of these pieces, at which the game moves on.
function hold(r,open,pieces,from){
 let t=from,end=from
 for(const [ms,m] of pieces)for(end+=ms;t<end;t+=42)if(r.watch({...m,t},t,open))return t-from
 return null
}
// Both fists resting on the chin look much like a guard, and can stay there for over two seconds.
const chin={w:[[.06,.3],[-.07,.3]],e:[[.31,.95],[-.31,.95]]},LONGEST_REST=2440
test('fists resting on the chin never end a pause, whoever paused it',()=>{
 for(const covered of [false,true]){
  const r=ready();r.lower();if(covered)r.uncover()
  const rest=[[600,body(down)],[LONGEST_REST,body(chin)],[900,body(down)]]
  assert.equal(hold(r,at('pause'),[...rest,...rest,...rest],0),null,'covered '+covered)
 }
 for(const mode of ['over','recap'])assert.deepEqual(at(mode,{since:READ}),at('pause'))
})
test('a pause the player chose ends only on a new, long and still guard towards the camera',()=>{
 const open=at('pause'),fresh=()=>{const r=ready();r.lower();return r}
 assert.equal(hold(fresh(),open,[[8000,body(guard)]],0),null,'fists that never came down')
 const t=hold(fresh(),open,[[500,body(down)],[4000,body(guard)]],0)
 assert.ok(t>=2950&&t<=3200,String(t))
 assert.equal(hold(fresh(),open,[[500,body(down)],[1700,body(guard)],[500,body(down)],[1700,body(guard)],[500,body(down)]],0),null,'short guards')
 assert.equal(hold(fresh(),open,[[500,body(down)],[6000,body(high)]],0),null,'stretching both arms up')
 for(const how of [{back:true},{side:true}])assert.equal(hold(fresh(),open,[[500,body(down)],[9000,body(guard,how)]],0),null,JSON.stringify(how))
})
test('after the page was covered, fists that stayed up are enough',()=>{
 const r=ready();r.lower();r.uncover()
 const t=hold(r,at('pause'),[[4000,body(guard)]],0)
 assert.ok(t>=2450&&t<=2700,String(t))
})
test('on a result, fists that stayed up through the reading time are enough',()=>{
 for(const mode of ['over','recap']){
  const r=ready();r.lower();r.uncover()
  assert.equal(hold(r,at(mode,{since:0}),[[READ,body(guard)]],0),null)
  const t=hold(r,at(mode,{since:READ}),[[4000,body(guard)]],READ)
  assert.ok(t>=2450&&t<=2700,mode+' '+t)
 }
})
test('a key or a click at the Mac starts the hold again',()=>{
 const r=ready();r.lower();const open=at('pause')
 assert.equal(hold(r,open,[[500,body(down)],[1500,body(guard)]],0),null);r.touch()
 assert.equal(hold(r,open,[[1500,body(guard)]],2000),null)
})
