import {places} from './script/page.js?v=47'
import {card} from './calendar.js?v=47'

// Coordinates in the script are session number and the last completed
// round. The main location remains visible when we cut back to dialogue.
const details={
 lift:['a',0],bag:['a',1],boots:['a',2],van:['a',3],
 ropes:['b',0],bell:['b',1],walk:['b',2],wraps:['b',3],
 bus:['c',0],papers:['c',1],studio:['c',2],garden:['c',3]
}
const shots={
 lift:'1.0 20.10 21.0 34.7',
 bag:'1.1 10.1 26.3',
 boots:'2.5 28.9 35.3 36.8 37.5',
 van:'6.8 7.0 12.3 26.10 32.7',
 ropes:'3.8 5.8 7.8 12.7 14.8 15.9 17.6 18.4 20.5 21.6 22.7 24.4 26.7 27.7 29.8 31.6 32.3 34.3 35.9 36.1 38.5 40.4 40.9',
 bell:'3.9 5.9 7.9 8.9 9.9 12.8 14.9 17.9 20.8 22.9 24.9 26.9 27.9 29.9 31.9 32.9 34.9 36.9 38.9 40.12',
 walk:'5.7 14.6 17.4 20.4 26.4 27.2 29.4 32.2 34.2 35.2 38.0',
 wraps:'1.5 3.6 7.6 11.6 14.7 18.7 21.10 23.2 32.8 34.5 39.7 40.2',
 bus:'11.4 15.10 30.4 33.4',
 papers:'4.10 6.7 9.6 10.5 14.1 16.3 18.2 22.0 23.9 24.0 24.10 25.4 26.2 28.2 31.0 33.8 36.4 37.4 39.5',
 garden:'19.0 23.6 28.0 37.2 39.10'
}
const insert=new Map()
for(const [key,ids] of Object.entries(shots))for(const id of ids.split(' '))insert.set(id,key)

export function setting(s,where,ending=false){
 const [sheet,k,title]=places[where]
 const n=card(s)?.n
 if(where==='gym'&&(ending||n>28||n===28&&s.round>=4))return ['stills-c',2,'Training room']
 if(where==='gym'&&n===9&&[2,3].includes(s.round))return ['places-'+sheet,k,'The Anchor']
 if(where==='gym'&&n===16&&s.flags.lease==='move'&&s.round>=4)return ['stills-c',2,'Church hall']
 if(where==='hall'&&n===18&&s.flags.corner==='away')return ['places-'+sheet,k,'Manchester']
 if(where==='hall'&&card(s)?.place==='show')return ['places-'+sheet,k,'Empire Rooms']
 if(where==='street'&&n===18&&s.round===0&&s.flags.corner==='away')return ['stills-c',0,'Manchester']
 return ['places-'+sheet,k,title]
}
export function cutaway(s,where,ending=false){
 let key
 if(ending){
  if(where==='street')key='garden'
  if(where==='paper')key='papers'
 }else{
  const id=card(s).n+'.'+s.round
  key=insert.get(id)
  if(id==='1.8'&&s.flags.van==='call')key='van'
  if(key==='ropes'&&where==='cellar')key=null
 }
 const plate=details[key]
 return plate?['stills-'+plate[0],plate[1]]:null
}
