// Tendencies shared with each boxer's scouting notes. Frequency modifiers
// never change contact, damage, player stamina, or an attack already shown.
export const signatures={
 flint:{highHook:.2,doubles:.16,firstHook:.22,secondJab:.42},
 vex:{side:1,width:1.12,moveAfter:1},
 rook:{ambush:true,draw:.14},
 atlas:{lowJab:.3,lowDelay:3900},
 vale:{switch:1,third:.2},
 reece:{repeat:.8,doubles:.25,secondJab:.8,firstHook:.07,leadChance:.87},
 marcus:{draw:.19,switch:.6,jump:.18,width:1.21},
 gate:{showGap:true,draw:.16},
 albie:{secondJab:.6,walk:.88},
 dev:{side:-1,width:1.28,moveAfter:1},
 maurice:{lowJab:.3,highHook:.14},
 toby:{trap:true,draw:.09},
 pavel:{short:true,lowDelay:3500},
 harry:{firstHook:.72,walk:.88},
 nabil:{side:1,width:1.3},
 archie:{highHook:.12,jump:.19},
 teo:{moveAfter:2,width:1.18},
 sully:{walk:.79,doubles:.18},
 joss:{ambush:true,secondJab:.8,draw:.06},
 coast:{delay:.15,jump:.19,doubles:.22},
 lewis:{doubles:.14,jump:.17},
 grey:{draw:.28,trap:true},
 farid:{lowJab:.58,lowDelay:3600},
 owen:{side:-1,secondJab:.66,doubles:.27},
 tony:{walk:.66,doubles:.06},
 mace:{lowDelay:3650,highHook:.65,doubles:.22},
 lev:{ambush:true,highHook:.3,firstHook:.54},
 dari:{switch:.94,doubles:.17,third:.11,jump:.12,width:1.22,firstHook:.10,leadChance:.92},
 santi:{moveAfter:1,width:1.24},
 bird:{third:.23,walk:.87},
 north:{ambush:true,delay:.1,draw:.14},
 iyad:{lowJab:.32,lowDelay:3300,walk:.91},
 luke:{switch:.95,third:.16,repeat:.38}
}

// Record a plan at the bell. A boxer who needs the decision takes risks.
// Giving up the centre to defend a lead also gives the player time to work.
export function fightPlan(rounds,total){
 const last=rounds.filter(x=>x.kind==='fight')
 if(!last.length)return null
 const lead=last.reduce((n,x)=>n+(x.won?1:-1)*(x.dropsFor!==x.dropsAgainst?2:1),0)
 const now=last.length+1
 if(now===total&&lead>=0)return 'chase'
 if(now===total&&lead<0)return 'protect'
 if(lead>=2)return 'press'
 if(lead<=-2)return 'outside'
 return null
}
const tendencies={
 high:'He remembers your head shots. Look under the elbows.',
 left:'He’s watching your left. Try leading with the right.',
 right:'He’s watching your right. Try leading with the left.',
 shell:'Expect body work against your high guard.',
 counter:'He knows you like to reply. Watch for a feint.'
}
const plans={
 chase:'He needs this round. Keep the spare hand up through the burst.',
 protect:'He’s ahead. Expect him to move off and protect the lead.',
 press:'He’s behind and coming forward. Let him walk onto your jab.',
 outside:'He can afford to stay outside. Pick a spot and wait.'
}
const watching={
 flint:['Expect him to stay in range after the jab.','Get your guard back before the second shot.','A jab as he winds up can break his rhythm.'],
 vex:['Keep the jab short when he steps away.','The centre of his chest moves less than his head.','Let him finish the step before you commit.'],
 rook:['If he flinches, wait for the glove to come forward.','He wants you reaching. A single jab is enough.','Take the gap after his counter. Get your guard back.'],
 atlas:['Watch his level. A blue glove is coming in low.','Keep one elbow tucked when he steps in close.','Slip the low shot and look for the high return.'],
 vale:['Watch which glove comes forward as he changes stance.','His lead can change. Check it after each exchange.','Cover up after a pair. He can throw a third.']
}
const pressureNotes={
 press:['He needs the marks. Make him reach.','He’s chasing you. Look for a gap after the second shot.'],
 outside:['He has the lead. Catch him as he comes back in.','He can sit on that lead. Open with the jab.']
}
export function scouting(r,fighter){
 const n=r.fightRound||0,plan=plans[r.plan],memory=tendencies[r.rematch]
 if(!n)return plan||memory||fighter.tip
 // Introduce his habit before talking about how the card has changed.
 if(n===1)return fighter.tip
 if(r.plan==='chase'||r.plan==='protect')return plan
 if(n%4===2&&memory)return memory
 if(plan&&n%2===1)return n===3?plan:pressureNotes[r.plan]?.[Math.floor((n-5)/2)%2]||plan
 if(n===5||n===9)return fighter.tip
 const notes=watching[fighter.style]
 return notes?.[(n-2)%notes.length]||fighter.tip
}
