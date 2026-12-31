// What a knockdown looks like over time. Rules live in round.js, drawing in
// count-art.js. Every value is a function of round time, so pausing holds it.
export const lengths={his:4700,mine:2700}
const ease=n=>{const u=Math.min(1,Math.max(0,n));return u*u*(3-2*u)}
const finger=(at,first,gap,most)=>at<first?0:Math.min(most,1+Math.floor((at-first)/gap))
const beat=(at,first,gap,most)=>at<first?0:Math.max(0,1-(at-first-(finger(at,first,gap,most)-1)*gap)/gap)

export function down(at,length,out=false){
 const first=850,gap=720,n=finger(at,first,gap,5),pop=beat(at,first,gap,5)
 const fall=ease(at/430)
 // One try at a knee, and back to the canvas, when he is not getting up.
 if(out)return {n,pop,out,fall:fall-.42*ease((at-1700)/600)*(1-ease((at-2700)/420))}
 return {n,pop,out,fall:fall-.48*ease((at-1750)/650)-.52*ease((at-length+950)/900)}
}

export function floored(at,length){
 const first=640,gap=520,n=finger(at,first,gap,3),pop=beat(at,first,gap,3)
 const up=1-ease((at-length+950)/900)
 const lids=Math.max(.9*ease(at/230)*(1-ease((at-430)/430)),.62*ease((at-1050)/140)*(1-ease((at-1240)/260)),.3*up*ease(at/230))
 return {n,pop,tilt:ease(at/300)*up,lids}
}

// He looks beaten for as long as he is unsteady, though his bar is full.
export function countState(game,hand=true){
 const {count,groggy=0}=game,hp=game.shownHealth??game.hp/game.maxhp
 const state={groggy,hp:groggy>.4?Math.min(hp,.3):hp}
 if(!count)return state
 const at=game.time-count.at
 if(!count.his){
  const floor=floored(at,count.length)
  return {...state,floor,fingers:hand?floor:null}
 }
 const {fall,...fingers}=down(at,count.length,count.out)
 return {...state,fall,fingers:hand?fingers:null}
}
