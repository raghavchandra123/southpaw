import {nights} from './calendar.js?v=47'

// A good session gets one stamp for a skill regardless of round length,
// result or difficulty. Count completed sessions only. One night on the bag
// should never finish a challenge for an entire training camp.
export const skills=[
 ['Accuracy','At least 70% clean over 12 or more punches',r=>r.thrown>=12&&r.clean/r.thrown>=.7],
 ['Movement','Evade 4 shots',r=>r.evades>=4],
 ['Counters','Land 3 clean counters',r=>r.counters>=3],
 ['Both hands','Land 6 clean shots with each hand',r=>Math.min(r.left,r.right)>=6],
 ['Three levels','Land 2 clean shots each to head, chest and body',r=>Math.min(r.head,r.chest,r.body)>=2],
 ['Defence','Defend 85% of at least 6 attacks',r=>r.attacks>=6&&r.guarded/r.attacks>=.85],
 ['Combinations','Build a five-hit combo',r=>r.combo>=5]
]
export const skillMarks=r=>skills.filter(t=>t[2](r)).map(t=>t[0])
export const awards=[
 ['switch','Switch',4,'Both hands',set=>set.has('Both hands')],
 ['arctic','Arctic',8,'Movement and Counters',set=>set.has('Movement')&&set.has('Counters')],
 ['cardinal','Cardinal',12,'Three levels',set=>set.has('Three levels')],
 ['crown','Crown',18,'4 different skills',set=>set.size>=4],
 ['pearl','Pearl',40,'Finish the session',()=>true]
]
export function progress(s){
 const count=Object.fromEntries(skills.map(([skill])=>[skill,0]))
 const totals=awards.map(()=>0),earned=[]
 let start=0,last=new Set()
 for(const night of nights.slice(0,s.episode)){
  last=new Set(s.reports.slice(start,start+night.total).flatMap(skillMarks))
  for(const skill of last)count[skill]++
  awards.forEach(([id,label,goal,desc,pass],i)=>{
   if(pass(last)&&++totals[i]===goal&&night.n===s.episode)earned.push({id,label})
  })
  start+=night.total
 }
 const gear=awards.map(([id,label,goal,rule],i)=>({id,label,goal,rule,value:totals[i],ready:totals[i]>=goal}))
 return {count,gear,earned,last}
}
