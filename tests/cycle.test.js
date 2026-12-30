import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Policy} from '../combo-policy.js'
import {withCycles} from '../cycle.js'
const rest={v:.8,height:.1,reach:.52,q:.025,x:-.05,speed:1,elbow:.04,y:.1,yHead:.52,shift:.06,dominance:1.2}
const launch={...rest,v:.04,height:-.3,reach:.86,q:.87,speed:8,elbow:.62,y:-.3,x:-.45}
const stretch={...launch,v:-.42,height:-1.1,reach:.95,q:.89}
const through={...stretch,v:-.92,height:-1.65,reach:.98,q:.87}
const Cycle=withCycles(Policy)
function replay(pairs,Detector=Cycle){
 const policy=new Detector()
 const result=[]
 for(const [t,left=rest,right=rest] of pairs){
  const i=policy.update({t,arms:[left,right]},[])
  if(i>=0)result.push([t,i])
 }
 return result
}
test('same high classifier pulse over five frames counts once',()=>{
 const frames=[[0,{...launch,q:.71}],[67,stretch],[134,stretch],[201,through],[269,through]]
 assert.equal(replay(frames,Policy).length,2)
 assert.deepEqual(replay(frames),[[0,0]])
})
test('a confidence fluctuation while held out is not a new launch',()=>{
 const out=[[0,launch],[67,through]]
 for(let i=2;i<=24;i++)out.push([i*67,{...through,q:i%5===0?.89:.04}])
 assert.deepEqual(replay(out),[[0,0]])
})
test('repeating jabs can start after a partial return',()=>{
 const part={...launch,v:.22,height:-.15,reach:.69,q:.12}
 assert.deepEqual(replay([[0,launch],[67,launch],[134,part],[201,part],[269,launch],[338,stretch],[406,part],[470,part],[542,launch]]),[[0,0],[269,0],[542,0]])
})
test('another hand is independent while the first remains extended',()=>{
 assert.deepEqual(replay([[0,launch],[70,stretch],[146,{...through,q:.16},launch],[216,through,stretch],[284,through,{...stretch,q:.3}]]),[[0,0],[146,1]])
})
