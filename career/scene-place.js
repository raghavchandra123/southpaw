// Where he left the talk between two rounds. The time away counts as rest.
export const HOUR=3600000,REST=15000
const NAME='southpaw.scene'
export class ScenePlace{
 constructor(store){this.given=store}
 // A browser that blocks site storage throws as soon as it is named.
 use(fn){
  try{return fn(this.given??globalThis.localStorage)}
  catch(e){if(!this.told)console.warn('The place in this scene is not saved',e.name);this.told=true;return null}
 }
 open(s,i,at){
  this.key=[s.id,s.episode,s.round,i.answered].join('/');this.saved=at
  const text=this.use(s=>s.getItem(NAME));let row=null
  try{row=JSON.parse(text)}catch{}
  if(row?.key!==this.key||!(at>=row.at&&at-row.at<=HOUR)||!(row.index>=0)||!(row.elapsed>=0))return false
  // A bare question makes no sense without the line before it.
  i.index=Math.min(row.index,i.lines.length-(i.choice?1:0))
  i.review.push(...i.lines.slice(0,i.index))
  i.elapsed=Math.min(Math.max(0,i.delay-REST),row.elapsed+at-row.at)
  return true
 }
 keep(i,at){
  if(at-this.saved<1000)return
  this.saved=at
  this.use(s=>s.setItem(NAME,JSON.stringify({key:this.key,at,index:i.index,elapsed:i.elapsed})))
 }
 clear(){this.use(s=>s.removeItem(NAME))}
}
