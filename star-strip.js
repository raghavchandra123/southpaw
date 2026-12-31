import {below} from './star-shape.js?v=60'
import {starsOf,totalStars} from './career/stars.js?v=60'
import {scored} from './career/judging.js?v=60'

const svg=(tag,attributes,...children)=>{
 const e=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v)
 e.append(...children)
 return e
}
const box=(cls,...children)=>{const e=document.createElement('span');e.className=cls;e.append(...children);return e}
const light=(part,cls)=>svg('polygon',{class:cls,points:below(part).map(p=>p.map(n=>n.toFixed(3)).join()).join(' ')})
const star=(...lights)=>svg('svg',{class:'star',viewBox:'-1.12 -1.12 2.24 2.08','aria-hidden':'true'},light(1,'dark'),...lights)
const tick=()=>svg('svg',{class:'tick',viewBox:'-16 -16 32 32','aria-hidden':'true'},svg('circle',{r:12}),svg('path',{d:'M-6 0L-1 5L7-6'}))

// The five stars of one finished round, or null when it has none.
export function strip(report,{drop=false,tick:job=false}={}){
 const s=starsOf(report)
 if(!s)return null
 const stars=Array.from({length:5},(_,i)=>{
  const lights=[]
  if(i<s.lit)lights.push(light(1,'amber'))
  if(i<s.white)lights.push(light(1,'white'))
  if(i===(s.lit<5?s.lit:s.white)&&s.part)lights.push(light(s.part/100,s.lit<5?'partial':'partial pale'))
  const e=star(...lights)
  if(drop)e.style.setProperty('--wait',i*.25+'s')
  return e
 })
 return box(drop?'stars drop':'stars',...stars,...(job&&report.won&&!scored(report)?[tick()]:[]))
}
const count=(cls,n)=>{const label=document.createElement('b');label.textContent=String(n);return box(cls,star(light(1,'amber')),label)}
// One session: a numbered chip for each round, tonight's total and every star so far.
export function nightStars(list,all){
 const chips=list.map((r,i)=>{
  const chip=box(r.won?'made':'missed'),number=document.createElement('b'),stars=strip(r)
  number.textContent=String(i+1);chip.append(number)
  if(stars)chip.append(stars)
  return chip
 })
 const tonight=totalStars(list),ever=totalStars(all)
 const totals=[...(list.some(starsOf)?[count('tonight',tonight)]:[]),...(ever>tonight?[count('ever',ever)]:[])]
 return {chips,total:totals.length?box('starTotal',...totals):null}
}
