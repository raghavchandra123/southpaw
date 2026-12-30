// Both Pixel tracking paths share one recording. Preserve source clock
// deltas within a path. At a handover keep one ordered game timeline.
export class StreamTime{
 reset(){
  this.stream=null;this.seen=new Set();this.last=null
 }
 constructor(){this.reset()}
 // Guard the phone-inference fallback against a queue of old WebSocket
 // poses after a wireless stall. Phone media timestamps and the receiver's
 // monotonic clock have different origins. Use a recent two-way clock
 // exchange plus half its RTT as an uncertainty margin, or don't drop.
 stale(packet,now,clock){
  if(packet.pipeline==='webrtc-mac'||![packet.t,now,clock?.at,clock?.off,clock?.rtt].every(Number.isFinite))return null
  if(now<clock.at||now-clock.at>3500||clock.rtt<0||clock.rtt>100)return null
  const local=now+clock.off
  if(packet.t>local||packet.t<0)return null
  const limit=270+clock.rtt/2
  if(local-packet.t>limit)return 'network callback'
  if(packet.captureMs>0&&packet.captureMs<=packet.t&&local-packet.captureMs>limit)return 'network capture'
  return null
 }
 map(packet,now){
  const {streamId,seq,mediaMs}=packet
  if(!Number.isFinite(mediaMs)||!Number.isFinite(seq))return packet
  if(streamId!==this.stream){this.reset();this.stream=streamId}
  const id=packet.pathId??'original',last=this.last
  if(!last){
   this.path=id;this.shift=0;this.seqShift=0
  }else if(this.path!==id){
   if(this.seen.has(id))return null
   this.seen.add(this.path)
   const delta=Number.isFinite(packet.captureMs)&&Number.isFinite(last.captureMs)?
    packet.captureMs-last.captureMs:now-last.at
   this.shift=last.mediaMs+Math.max(1,delta)-mediaMs
   this.seqShift=last.seq+1-seq
   this.path=id
  }else if(mediaMs+this.shift<=last.mediaMs||seq+this.seqShift<=last.seq)return null
  const m={...packet,seq:seq+this.seqShift,mediaMs:mediaMs+this.shift,
   sourceSeq:seq,sourceMediaMs:mediaMs}
  this.last={at:now,captureMs:m.captureMs,mediaMs:m.mediaMs,seq:m.seq}
  return m
 }
}
