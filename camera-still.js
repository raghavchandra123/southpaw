// A camera may need a while for its first picture, and closing it early means
// that a slow one never gets there.
export const FIRST=20000
// How long the camera itself has given nothing new. Any counter that moves
// proves that it is alive.
export class Still{
 constructor(){this.key=null;this.moved=this.at=null}
 see(t,...counts){
  if(!counts.some(Number.isFinite))return 0
  const key=counts.join()
  if(key!==this.key){this.key=key;this.moved=t}
  return t-this.moved
 }
 // For a regular look. A page that stood still itself says nothing.
 look(t,...counts){
  if(!(t-this.at<1000))this.key=null
  this.at=t
  return this.see(t,...counts)
 }
}
export function within(promise,ms,late=()=>{}){
 return new Promise((resolve,reject)=>{
  let over=false
  const timer=setTimeout(()=>{over=true;reject(Object.assign(Error('No answer'),{name:'TimeoutError'}))},ms)
  promise.then(value=>{clearTimeout(timer);if(over)late(value);else resolve(value)},error=>{clearTimeout(timer);reject(error)})
 })
}
