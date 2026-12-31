import test from 'node:test'
import assert from 'node:assert/strict'
import {lowFollow} from '../straight.js'
// The second hand of a pair opens to the body while the first comes back.
// Pictures are 53 ms apart. Reach is the arm's opening, y the drop of the fist.
const punch={vis:.95,ev:.95,q:.3,reach:.89,height:.8,shift:.05,fore:.4,v:.5,xHead:.3,speed:6.2,burst:1,zf:.5}
const back={vis:.95,ev:.95,q:.05,reach:.55,height:.1}
const w=.14
const frames=reach=>reach.map((r,k)=>{
 const part=(r-reach[0])/(reach.at(-1)-reach[0]),last=k===reach.length-1
 return {t:k*53,w,arms:[{vis:.95,ev:.95,reach:.95-.40*part,deep:.80-.35*part},
  {vis:.95,ev:.95,reach:r,deep:.35+.40*part,ez3:.3,y:(.1+.75*part)*w,forearm:(.9-.4*part)*w}]}
})
const quick=frames([.50,.50,.58,.72,.89]),slow=frames([.62,.66,.72,.80,.89])
test('the second punch of a pair counts when few pictures show it opening',()=>{
 assert(lowFollow(quick,1,punch,back,320))
 assert(lowFollow(quick,1,punch,back,470))
})
test('a slower arm, a slow reach and a late one still do not count',()=>{
 assert(!lowFollow(quick,1,{...punch,speed:5.9},back,320))
 assert(!lowFollow(slow,1,punch,back,320))
 assert(!lowFollow(quick,1,punch,back,520))
 assert(!lowFollow(quick,1,punch,back,120))
})
test('the first hand must be returning',()=>{
 const held=quick.map(r=>({...r,arms:[{...r.arms[0],reach:.60,deep:.45},r.arms[1]]}))
 assert(!lowFollow(held,1,punch,back,320))
})
