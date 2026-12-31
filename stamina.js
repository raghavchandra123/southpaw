const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const decimal=n=>Math.round(n*1000)/1000

// Under LOW the player's arms are heavy. They cost less to move as they
// tire, so a pace nobody can keep up settles at the power it can support.
// Two punches a second keeps full power to the bell. Flailing sits near the floor.
export const LOW=24
export const price=(stamina,cost)=>cost*Math.min(1,stamina/LOW)
export const force=stamina=>decimal(.2+.8*Math.min(1,stamina/LOW))
export const costs={punch:6,heavy:7.5,tap:4,rushed:6}

// His own punches never empty him. Body shots do, and so does a flurry.
export const spare=30
export const regain={stalk:.0165,busy:.0085}
const drains={head:3,chest:10,body:21,blocked:8}
// On easy, a player who boxes at 47 a minute with a few real bursts takes his
// wind about once a round.
const wear={amateur:{share:1.5,burst:8,from:4},club:{share:1,burst:5,from:6},pro:{share:1,burst:5,from:6}}
export const drain=(zone,inFiveSeconds,level)=>{
 const {share,burst,from}=wear[level]
 return share*(drains[zone]+burst*clamp((inFiveSeconds-from)/4,0,1))
}
export const rest={amateur:5600,club:4900,pro:4200}
export const opening=1500
export const refreshed=80
// Only the first punch of a combination has his full weight behind it, and
// he hits as hard as the breath he has. Together they keep a round of steady
// combinations no more dangerous than single punches were.
export const weight=series=>series>1?.4:1
export const heft=wind=>.7+.3*clamp((wind-spare)/(100-spare),0,1)
// Straight after getting his breath back he is hard to empty again.
export const strain=sinceRest=>clamp((sinceRest/30000)**2,.1,1)
