// Video frames from an existing stream. The receiver owns every image handed
// to onFrame and must transfer it or close it. The camera owner keeps the
// track and video, including when the processor or compositor stalls.
const finite=Number.isFinite
const optional=n=>finite(n)?n:null
const dispose=image=>{try{image?.close()}catch{}}
const stallMs=500
// The camera is at fault, and no other tracker would get more out of it.
const quiet=message=>Object.assign(Error(message),{camera:true})

function rotated(frame,w,h){
  // A VideoFrame may carry its orientation as metadata. A WebGL upload can
  // ignore that transform, especially with a portrait phone in landscape
  // sensor coordinates. Read such images via the browser's video renderer.
  return !!(frame.rotation||frame.flip||
    (w&&h&&frame.displayWidth&&frame.displayHeight&&
      (frame.displayWidth>frame.displayHeight)!==(w>h)))
}

export class FrameSource {
  constructor({track,video,onFrame,onError=()=>{},preferProcessor=true,maxSide=0}){
    this.track=track
    this.video=video
    this.onFrame=onFrame
    this.onError=onError
    this.preferProcessor=preferProcessor
    this.maxSide=finite(maxSide)&&maxSide>0?Math.max(1,Math.floor(maxSide)):0
    this.source=null
    this.dropped=0
    this.errors=0
    this.shift=0
    this.last=null
    this.closed=false
    this.turned=false
  }

  start(){
    if(this.closed||this.source)return this
    if(this.track?.readyState==='ended'){
      this.fail(quiet('Camera track ended'))
      return this
    }
    // A picture that already stands there is not a new one.
    this.decoded=this.pictures()
    if(this.preferProcessor&&this.track&&typeof MediaStreamTrackProcessor==='function'){
      try{
        const processor=new MediaStreamTrackProcessor({track:this.track,maxBufferSize:1})
        this.reader=processor.readable.getReader()
        this.watch('processor')
        void this.read(this.reader)
        return this
      }catch{} // Processor can be absent on the window or limited to workers.
    }
    this.useVideo()
    return this
  }

  stopReading(){
    clearTimeout(this.timer)
    // createImageBitmap has no cancellation handle. Release its input now
    // and reject any eventual completion from the abandoned delivery path.
    this.converting?.()
    const reader=this.reader
    this.reader=null
    if(reader){
      try{Promise.resolve(reader.cancel()).catch(()=>{})}catch{}
      try{reader.releaseLock()}catch{}
    }
    if(this.request!=null){
      try{
        if(this.source==='rvfc')this.video.cancelVideoFrameCallback?.(this.request)
        else cancelAnimationFrame(this.request)
      }catch{}
      this.request=null
    }
  }

  close(){
    if(this.closed)return
    this.closed=true
    this.stopReading()
    this.canvas=this.context=null
  }

  fail(error){
    if(this.closed)return
    this.close()
    this.onError(error)
  }

  pictures(){
    const n=this.video?.getVideoPlaybackQuality?.().totalVideoFrames
    return n>0?n:null
  }

  // The browser decoded next to nothing since the last delivery, so the link
  // itself is quiet and no other path has more to offer.
  silent(){
    const n=this.pictures()
    return n!==null&&this.counted!=null&&n-this.counted<5
  }

  watch(source){
    this.source=source
    this.fresh=performance.now()
    // Do not allocate or cancel a timer for each video sample.
    const check=()=>{
      if(this.closed||this.source!==source)return
      const still=performance.now()-this.fresh,silent=source!=='raf'&&this.silent()
      if(still<stallMs)this.timer=setTimeout(check,stallMs-still)
      else if(this.track?.readyState==='ended')this.fail(quiet('Camera track ended'))
      else if(silent&&still<3*stallMs)this.timer=setTimeout(check,Math.min(stallMs,3*stallMs-still))
      else if(silent||source==='raf')this.fail(quiet('No new camera frames'))
      else this.useVideo(source==='rvfc')
    }
    this.timer=setTimeout(check,stallMs)
  }

  async read(reader){
    try{
      while(this.reader===reader){
        const {done,value:frame}=await reader.read()
        if(this.closed||this.reader!==reader){dispose(frame);return}
        if(done){
          if(this.track.readyState==='ended')this.fail(quiet('Camera track ended'))
          else this.useVideo()
          return
        }
        const w=frame.displayWidth,h=frame.displayHeight
        this.turned=rotated(frame,this.video?.videoWidth,this.video?.videoHeight)
        if(!w||!h||!finite(frame.timestamp)||this.turned){
          dispose(frame)
          this.useVideo()
          return
        }
        let rtpTimestamp=null
        try{rtpTimestamp=frame.metadata?.()?.rtpTimestamp}catch{}
        // A VideoFrame timestamp is media time in microseconds. It is not
        // a browser captureTime, even when the values happen to be close.
        this.offer(frame,w,h,frame.timestamp/1000,{rtpTimestamp})
      }
    }catch{
      if(!this.closed&&this.reader===reader)this.useVideo()
    }
  }

  useVideo(forceAnimation=false){
    this.stopReading()
    const v=this.video
    if(!v){this.fail(Error('A playing camera video is required'));return}
    const rvfc=!forceAnimation&&typeof v.requestVideoFrameCallback==='function'
    const path=rvfc?'rvfc':'raf'
    this.watch(path)
    const next=()=>{
      if(this.closed||this.source!==path)return
      try{
        this.request=rvfc?v.requestVideoFrameCallback(read):requestAnimationFrame(read)
      }catch(error){
        if(rvfc)this.useVideo(true)
        else this.fail(error)
      }
    }
    const read=(_,meta={})=>{
      if(this.closed||this.source!==path)return
      this.request=null
      if(v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0){
        // currentTime can advance between actual decoded frames. When
        // available, gate the animation fallback on the decoded frame count.
        if(!rvfc){
          let count
          try{count=v.getVideoPlaybackQuality?.()?.totalVideoFrames}catch{}
          if(count>0&&count===this.decoded){next();return}
          this.decoded=count
        }
        const seconds=finite(meta.mediaTime)?meta.mediaTime:v.currentTime
        if(finite(seconds))this.offer(null,v.videoWidth,v.videoHeight,seconds*1000,meta)
      }
      next()
    }
    next()
  }

  offer(frame,w,h,mediaMs,m){
    const callbackMs=performance.now(),previous=this.last
    // Fallbacks may change clock origins. Preserve deltas in each original
    // stream and record the bridge explicitly. Never queue an old frame.
    if(finite(mediaMs)&&previous&&previous.source!==this.source){
      const elapsed=callbackMs-previous.callbackMs
      const delta=mediaMs+this.shift-previous.mediaMs
      if(delta<=0||Math.abs(delta-elapsed)>250)
        this.shift=previous.mediaMs+Math.max(1,elapsed)-mediaMs
    }
    // The compositor can quantize two different video frames to the same
    // mediaTime. Use the advancing 90 kHz RTP clock for this sample, without
    // shifting subsequent accurate timestamps or accepting reordered frames.
    const rawMs=mediaMs
    mediaMs+=this.shift
    if(previous&&previous.source===this.source&&mediaMs<=previous.mediaMs&&
       finite(m.rtpTimestamp)&&finite(previous.rtpTimestamp)){
      const ticks=(m.rtpTimestamp-previous.rtpTimestamp)|0
      if(ticks>0&&ticks<900000)mediaMs=previous.mediaMs+ticks/90
    }
    if(!finite(mediaMs)||(previous&&mediaMs<=previous.mediaMs)||this.converting){
      this.dropped++
      dispose(frame)
      return
    }
    const scale=this.maxSide?Math.min(1,this.maxSide/Math.max(w,h)):1
    const meta={mediaMs,mediaShiftMs:mediaMs-rawMs,callbackMs,source:this.source,w,h,
      imageW:Math.max(1,Math.round(w*scale)),imageH:Math.max(1,Math.round(h*scale)),
      captureMs:optional(m.captureTime),presented:optional(m.presentedFrames),
      receiveMs:optional(m.receiveTime),rtpTimestamp:optional(m.rtpTimestamp),
      decodeMs:finite(m.processingDuration)?m.processingDuration*1000:null}
    if(frame&&scale===1){this.deliver(frame,meta);return}
    if(!frame&&scale===1&&!this.paint&&typeof VideoFrame==='function'){
      let sample
      try{sample=new VideoFrame(this.video,{timestamp:Math.round(mediaMs*1000)})}catch{}
      if(sample)this.turned=rotated(sample,w,h)
      if(sample&&!this.turned){this.deliver(sample,meta);return}
      dispose(sample)
      this.paint=true
    }
    this.copy(frame,meta)
  }

  copy(frame,meta){
    const {imageW:w,imageH:h}=meta
    const src=frame||this.video
    if(!this.noCanvas&&typeof OffscreenCanvas==='function'){
      try{
        if(!this.canvas||this.canvas.width!==w||this.canvas.height!==h){
          this.canvas=new OffscreenCanvas(w,h)
          this.context=this.canvas.getContext('2d',{alpha:false,desynchronized:true})
        }
        this.context.drawImage(src,0,0,w,h)
        const image=this.canvas.transferToImageBitmap()
        dispose(frame)
        this.deliver(image,meta)
        return
      }catch{this.noCanvas=true}
    }
    const finish=()=>{
      if(this.converting!==finish)return
      this.converting=null
      dispose(frame)
    }
    this.converting=finish
    const reject=error=>{
      finish()
      if(this.source===meta.source&&!this.closed&&++this.errors>=3)this.fail(error)
    }
    try{
      const options={resizeWidth:w,resizeHeight:h,resizeQuality:'low'}
      createImageBitmap(src,options).then(image=>{
        finish()
        this.deliver(image,meta)
      },reject)
    }catch(error){reject(error)}
  }

  deliver(image,meta){
    if(this.closed||meta.source!==this.source){dispose(image);return}
    this.last=meta
    this.fresh=performance.now()
    this.counted=this.pictures()
    this.errors=0
    try{this.onFrame(image,meta)}
    catch(error){dispose(image);this.fail(error)}
  }
}
