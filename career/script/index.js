import {nights} from '../calendar.js?v=48'
import {context,read} from './page.js?v=48'
import {one} from './one.js?v=48'
import {two} from './two.js?v=48'
import {three} from './three.js?v=48'
import {four} from './four.js?v=48'
import {five} from './five.js?v=48'
import {six} from './six.js?v=48'
import {seven} from './seven.js?v=48'
import {eight} from './eight.js?v=48'
import {nine} from './nine.js?v=48'

export const scripts=[...one,...two,...three,...four,...five,...six,...seven,...eight,...nine]

// Only when reading a slot from disk. Verify the actual branch at each
// decision so a damaged backup can't leave an unanswered choice locked.
export function validRoute(s){
 try{
  let seen=0,offset=0
  for(let n=0;n<=s.episode&&n<scripts.length;n++){
   const round=n===s.episode?s.round:nights[n].total
   const past={...s,episode:n,round,history:s.history.slice(0,n),reports:s.reports.slice(0,offset+round)}
   const pages=scripts[n](context(past))
   for(let j=0;j<=round;j++){
    const q=pages[j]?.choice
    if(!q)continue
    const answer=s.choices[seen]
    const required=n<s.episode||j<round||s.phase==='round'
    if(!answer&&!required)continue
    if(!answer||answer.id!==q.id||answer.episode!==n||answer.round!==j||
       q.options[answer.side]?.value!==answer.value)return false
    seen++
   }
   offset+=round
  }
  return seen===s.choices.length
 }catch{return false}
}
export function scene(s){
 const script=scripts[s.episode]
 if(!script)return null
 const at=script(context(s))[s.round]
 if(!at)throw Error('Missing page '+s.episode+' / '+s.round)
 const {where,raw,choice}=at
 const past=choice?.options.find(opt=>opt.value===s.flags[choice.id])
 return {where,lines:read(past?past.reply:raw),choice:past?null:choice,answered:!!past}
}
