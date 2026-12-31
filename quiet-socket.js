// A page tells every server which site it is on, in the Origin header. A worker
// started from a data: address belongs to no site, so its header says "null".
const inside=`let s
onmessage=({data})=>{
 if(s)return s.send(data)
 s=new WebSocket(...data)
 s.binaryType='arraybuffer'
 s.onopen=()=>postMessage('open')
 s.onmessage=e=>postMessage(e.data,[e.data])
 s.onclose=()=>postMessage('close')
}`
export class QuietSocket{
 constructor(url,protocol){
  this.worker=new Worker('data:text/javascript,'+encodeURIComponent(inside))
  this.worker.onmessage=({data})=>{
   if(data==='open')this.onopen?.()
   else if(data==='close')this.onclose?.()
   else this.onmessage?.({data})
  }
  this.worker.onerror=()=>this.onclose?.()
  this.worker.postMessage([url,protocol])
 }
 send(bytes){this.worker.postMessage(bytes)}
 close(){this.worker.terminate()}
}
