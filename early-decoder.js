// Decode the Pixel's video as soon as each frame is complete, ahead of Chrome's
// receive buffer. Frames get here before Chrome sorts them, so a frame waiting
// for a resent packet can arrive after the ones that refer to it.
const newer=(a,b)=>((a-b)|0)>0
const rests={first:30000,longest:240000,well:60000}
const tall=new Set([100,110,122,244,44,83,86,118,128,138,139,134,135])

function reader(data,from,count){
 // Skip the 03 bytes that keep start codes out of the payload.
 const out=[]
 for(let i=from,zeros=0;i<data.length&&out.length<count;i++){
  if(zeros>=2&&data[i]===3){zeros=0;continue}
  out.push(data[i]);zeros=data[i]?0:zeros+1
 }
 let p=0
 const u=n=>{let v=0;while(n--){v=v*2+((out[p>>3]??0)>>(7-(p&7))&1);p++}return v}
 const ue=()=>{let zeros=0;while(zeros<32&&!u(1))zeros++;return 2**zeros-1+u(zeros)}
 return {u,ue,se(){const v=ue();return v&1?(v+1)/2:-v/2}}
}

// Chrome gives the frames no ids. H.264 numbers them itself: frame_num goes up
// by one after every frame that others refer to, and restarts at a key frame.
export class H264Order{
 read(data){
  for(let i=0;i+3<data.length;i++){
   if(data[i]||data[i+1]||data[i+2]!==1)continue
   const type=data[i+3]&31,at=i+4
   if(type===7)this.sequence(data,at)
   else if(type===1||type===5){
    if(!this.codec)return null
    const r=reader(data,at,24)
    r.ue();r.ue();r.ue()
    if(this.planes)r.u(2)
    return {codec:this.codec,num:r.u(this.size),span:2**this.size,ref:(data[i+3]&96)>0}
   }
   i+=3
  }
  return null
 }
 sequence(data,at){
  const profile=data[at],r=reader(data,at+3,400)
  r.ue()
  this.planes=0
  if(tall.has(profile)){
   const chroma=r.ue()
   if(chroma===3)this.planes=r.u(1)
   r.ue();r.ue();r.u(1)
   if(r.u(1))for(let i=0;i<(chroma===3?12:8);i++)if(r.u(1)){
    for(let j=0,last=8,next=8;j<(i<6?16:64);j++){
     if(next)next=(last+r.se()+256)%256
     last=next||last
    }
   }
  }
  this.size=r.ue()+4
  this.codec='avc1.'+[0,1,2].map(k=>data[at+k].toString(16).padStart(2,'0')).join('')
 }
}

export class EarlyDecoder{
 constructor({onFrame,onReport,requestKey,now=()=>performance.now(),patience=1000,
              Decoder=globalThis.VideoDecoder,Chunk=globalThis.EncodedVideoChunk}){
  Object.assign(this,{onFrame,onReport,requestKey,now,patience,Decoder,Chunk})
  this.order=new H264Order()
  this.held=[]
  this.last=null
  this.sent=0;this.waiting=new Map();this.met=new Set()
  this.good=this.faults=0
  this.asked=this.until=-Infinity
  this.tries=0;this.since=now()
  this.counts={decoded:0,reordered:0,repeated:0,skipped:0,errors:0,keyframesAsked:0,rests:0}
 }
 take(frame){
  if(this.off||this.now()<this.until)return
  const m=frame.getMetadata(),name=(m.mimeType||'').split('/').pop().toUpperCase()
  if(!this.Decoder)return this.stop('No video decoder')
  if(name!=='H264'&&name!=='VP8')return this.stop('Codec '+(name||'unknown'))
  const data=new Uint8Array(frame.data)
  if(!data.length)return
  const key=frame.type==='key',rtp=m.rtpTimestamp>>>0
  // Packets sent twice make Chrome deliver the whole frame twice.
  if(this.met.has(rtp)){this.counts.repeated++;return}
  this.met.add(rtp)
  if(this.met.size>240)this.met.delete(this.met.values().next().value)
  const place=name==='H264'?this.order.read(data):{codec:'vp8'}
  const item={...place,rtp,key,size:m.width+'x'+m.height,receiveMs:m.receiveTime,
   chunk:{type:key?'key':'delta',data:data.slice()}}
  if(this.last&&!newer(rtp,this.last.rtp)){
   // Without numbers, or with a key frame, pictures after it were already
   // decoded from the wrong one.
   if(key||place&&place.num===undefined)this.restart('Missing frame')
   else this.counts.skipped++
   return
  }
  if(key){
   if(!place)return this.restart('Unreadable key frame')
   const after=this.held.filter(h=>newer(h.rtp,rtp))
   this.counts.skipped+=this.held.length-after.length
   this.held=after
   this.decode(item)
  }else if(!this.last){
   this.counts.skipped++
   this.restart(this.trouble||'No key frame')
   return
  }else if(place&&this.follows(place))this.decode(item)
  else{
   this.held.push(item)
   this.counts.reordered++
   this.timer??=setTimeout(()=>this.restart('Missing frame'),this.patience)
  }
  this.release()
 }
 follows(p){
  if(p.num===undefined)return true
  return p.num===(this.last.ref?(this.last.num+1)%p.span:this.last.num)
 }
 release(){
  while(this.last){
   this.held.sort((a,b)=>newer(a.rtp,b.rtp)?1:-1)
   const next=this.held.findIndex(h=>newer(h.rtp,this.last.rtp)&&this.follows(h))
   if(next<0)break
   this.decode(this.held.splice(next,1)[0])
  }
  if(!this.held.length){clearTimeout(this.timer);this.timer=null}
 }
 decode(item){
  try{
   if(item.key){
    const setup=item.codec+' '+item.size
    if(this.decoder?.state!=='configured'){
     const decoder=this.decoder=new this.Decoder({output:f=>this.output(f),
      error:()=>{if(this.decoder===decoder)this.fault()}})
     this.setup=null
    }
    if(setup!==this.setup)this.decoder.configure({codec:item.codec,optimizeForLatency:true})
    this.setup=setup
   }
   const timestamp=++this.sent*1000
   this.waiting.set(timestamp,{rtpTimestamp:item.rtp,receiveMs:item.receiveMs,startMs:this.now()})
   this.last=item
   this.decoder.decode(new this.Chunk({...item.chunk,timestamp}))
  }catch{this.fault()}
 }
 output(frame){
  const m=this.waiting.get(frame.timestamp)
  for(const k of this.waiting.keys())if(k<=frame.timestamp)this.waiting.delete(k)
  if(!m||this.off){frame.close();return}
  this.trouble=''
  this.counts.decoded++
  if(++this.good>240)this.faults=0
  if(this.now()-this.since>rests.well)this.tries=0
  this.onFrame(frame,m)
 }
 fault(){
  this.counts.errors++
  try{this.decoder?.close()}catch{}
  this.decoder=null
  this.restart('Decoder error')
 }
 // Nothing after a gap can be shown correctly before the next key frame.
 restart(reason){
  clearTimeout(this.timer);this.timer=null
  this.counts.skipped+=this.held.length
  this.held=[];this.last=null
  this.good=0;this.since=this.now()
  if(reason!==this.trouble)this.onReport({reason})
  this.trouble=reason
  if(this.now()-this.asked<1000)return
  // A key frame is large and slows the normal path as well.
  if(++this.faults>=5)return this.rest(reason)
  this.asked=this.now()
  this.counts.keyframesAsked++
  this.requestKey()
 }
 // Leave a poor link alone for a while, longer each time, then try again with
 // at most two key frames. A good minute makes the next wait short again.
 rest(reason){
  const restMs=Math.min(rests.longest,rests.first*2**this.tries++)
  this.until=this.since=this.now()+restMs
  this.faults=2
  this.counts.rests++
  this.close()
  this.onReport({reason,restMs})
 }
 stop(reason){
  this.off=true
  this.close()
  this.onReport({reason,off:true})
 }
 close(){
  clearTimeout(this.timer);this.timer=null
  this.held=[];this.waiting.clear()
  try{this.decoder?.close()}catch{}
  this.decoder=null
 }
}
