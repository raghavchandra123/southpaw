// Sees every encoded frame before Chrome's receive buffer. A copy goes to the
// early decoder and the original always continues to the normal path.
import {EarlyDecoder} from './early-decoder.js?v=60'

self.onrtctransform=async({transformer})=>{
 self.postMessage({type:'ready'})
 const decoder=new EarlyDecoder({
  onFrame:(frame,m)=>self.postMessage({type:'frame',frame,rtpTimestamp:m.rtpTimestamp,
   receiveMs:performance.timeOrigin+m.receiveMs,decodeMs:performance.now()-m.startMs,counts:decoder.counts},[frame]),
  onReport:m=>self.postMessage({type:'report',...m,counts:decoder.counts}),
  requestKey:()=>{transformer.sendKeyFrameRequest?.().catch(()=>{})}
 })
 const input=transformer.readable.getReader(),output=transformer.writable.getWriter()
 try{
  for(;;){
   const {done,value}=await input.read()
   if(done)break
   try{decoder.take(value)}catch{decoder.stop('Video reader failed')}
   output.write(value).catch(()=>{})
  }
 }finally{decoder.close()}
}
