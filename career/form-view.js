import {levelNames} from './calendar.js?v=50'
import {formGroups,sourceNames} from './form.js?v=50'

const $=id=>document.getElementById(id)
function text(tag,message){
 const child=document.createElement(tag)
 child.textContent=message
 return child
}
const rate=(n,total)=>total?[Math.round(n*100/total)+'%',n+' of '+total]:['n/a','']
const pace=(n,ms)=>ms?[(n*120000/ms).toFixed(1),n+' in '+(ms/60000).toFixed(1)+' min']:['n/a','']
const reading=({value,count},time)=>[
 value===null?'n/a':time?'~'+value*10+' ms':'~'+(value/10).toFixed(1),
 count===1?'1 shot':count+' shots'
]
function comparison(group){
 const {latest,previous,input,needed}=group
 const rows=previous?[latest,previous]:[latest]
 function makeTable(title){
  const table=document.createElement('table')
  const heads=table.createTHead().insertRow()
  for(const name of [title,'Latest '+latest.rounds,...(previous?['Previous 5']:[])]){
   const th=text('th',name);th.scope='col';heads.append(th)
  }
  table.createTBody()
  return table
 }
 const table=makeTable('Rounds')
 const addRow=table=>(label,read)=>{
  const body=table.tBodies[0]
  const tr=body.insertRow()
  const th=text('th',label);th.scope='row';tr.append(th)
  for(const stat of rows){
   const [value,count]=read(stat)
   const cell=tr.insertCell()
   cell.append(text('b',value),text('span',count))
  }
 }
 const row=addRow(table)
 row('Clean hits / thrown',s=>rate(s.clean,s.thrown))
 row('Attacks defended',s=>rate(s.guarded,s.attacks))
 row('Braced / landed',s=>rate(s.braced,s.landed))
 row('Clean counters / 2 min',s=>pace(s.counters,s.ms))
 const items=[table]
 if(latest.tip)items.push(text('p',latest.tip))
 const detail=document.createElement('details'),camera=input!=='keys'
 detail.append(text('summary',camera?'Placement and straight punches':'Clean hits by height'))
 const more=makeTable('Rounds')
 detail.append(more)
 const extra=addRow(more)
 extra('Head / 2 min',s=>pace(s.head,s.ms))
 extra('Chest / 2 min',s=>pace(s.chest,s.ms))
 extra('Body / 2 min',s=>pace(s.body,s.ms))
 if(camera){
  extra('All punches timed',s=>rate(s.timed,s.thrown))
  for(const hand of ['left','right']){
   const label=hand==='left'?'Left':'Right'
   extra(label+' extension',s=>reading(s[hand].time,true))
   extra(label+' screen speed',s=>reading(s[hand].pace,false))
  }
  detail.append(text('p','Height counts clean hits. Extension and screen speed show medians for at least three clearly tracked straights per hand. Screen speed uses shoulder widths per second with both endpoints visible. A punch straight at the camera can look slow.'))
 }
 items.push(detail,text('p','Fights and open sparring at this level with this input. Opponents can vary.'+
  (needed?' Compare two sets of five after '+needed+' more scored round'+(needed===1?'':'s')+'.':'')))
 return items
}
export function showForm(reports){
 const list=formGroups(reports)
 const holder=$('form'),select=$('formSelect'),stats=$('formStats')
 holder.hidden=!list.length
 holder.open=false
 stats.replaceChildren()
 select.replaceChildren(...list.map(({input,level},i)=>{
  const option=text('option',levelNames[level]+' · '+sourceNames[input])
  option.value=String(i)
  return option
 }))
 if(!list.length){select.onchange=null;return}
 select.value='0'
 const draw=()=>{
  const group=list[Number(select.value)]
  const {latest,previous}=group
  const rateLabel=latest.thrown?rate(latest.clean,latest.thrown)[0]+' clean':'No shots'
  $('formHint').textContent=rateLabel+' · '+(previous?'Last 5 vs previous 5':'Last '+latest.rounds)
  stats.replaceChildren(...comparison(group))
 }
 select.onchange=draw
 draw()
}
