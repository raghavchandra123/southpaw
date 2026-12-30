// Video-only capture on this device. Timestamps are on the game clock.
// Nothing requests media permission until start() is called by the user.
function cameraError(error, hosted) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      if (hosted) return 'Camera access is blocked. Allow this site to use the camera in your browser and check your device’s privacy settings.'
      return 'Camera access is blocked. Allow the camera for this site and your browser in Mac System Settings > Privacy & Security > Camera.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      if (hosted) return 'No camera found. Connect a camera or play with keys.'
      return 'No Mac camera found. Open the laptop lid or connect a camera, then try again.'
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'The camera could not start. Close other apps using it and try again.'
    case 'OverconstrainedError':
      return 'The camera does not support this video mode. Choose another camera in the browser.'
    default:
      return String(error?.message || 'Could not start the camera.').slice(0, 200)
  }
}

function release(stream) {
  for (const track of stream?.getTracks() || []) track.stop()
}
const rounded = x => Math.round(x * 10000) / 10000
const noop = () => {}
// Both local timestamps are in this page's performance clock. The worker
// can finish promptly on an already old image, especially after a pause.
function tooOld(r,callbackMs,captureMs) {
  const now = performance.now()
  const capture = Number.isFinite(captureMs) && captureMs>0 && captureMs<=callbackMs
  if (now-(capture?captureMs:callbackMs)<=270) return false
  r.stale = (r.stale || 0)+1
  return true
}

export class MacCamera {
  constructor() {
    this.run = null
    this.operation = 0
    this.finishing = Promise.resolve()
  }
  get video() { return this.run?.video || null }
  get streamId() { return this.run?.streamId || null }
  get active() { return !!this.run?.stream }
  get recording() { return this.run?.recorder?.status || 'Off' }

  async start({hosted = true, roundId, onFrame, onStatus = noop, onStop = noop}) {
    // A second stop or a newer start during recorder flush cancels this
    // request before it can reacquire the camera.
    const flush = this.run ? this.stop() : null
    const operation = ++this.operation
    if (flush) await flush
    if (operation !== this.operation) return false
    if (typeof onFrame !== 'function') throw new Error('Camera requires a frame handler.')
    const r = this.run = {onFrame, onStatus, onStop, hosted, seq:0, last:null, failures:0, active:false}
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
        throw new Error(hosted?'Open Southpaw over HTTPS in a browser that supports camera access.':'Open the local Southpaw link in a browser that supports camera access.')
      const video = r.video = document.createElement('video')
      video.autoplay = video.muted = video.playsInline = true
      onStatus(hosted?'Allow camera access on this device':'Allow camera access on this Mac')
      const constraints = {width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:60}, facingMode:{ideal:'user'}}
      // Browsers can withhold device names before first permission. Honor the
      // selected camera in that case, otherwise prefer a built-in Mac camera.
      try {
        const known = await navigator.mediaDevices.enumerateDevices()
        const builtIn = known.find(x => x.kind==='videoinput' &&
          /facetime|macbook|built[- ]?in|imac/i.test(x.label) && !/iphone|continuity/i.test(x.label))
        if (builtIn?.deviceId) constraints.deviceId = {ideal:builtIn.deviceId}
      } catch {}
      if (this.run !== r) return false
      const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:constraints})
      if (this.run !== r) { release(stream); return false }
      r.stream = stream
      r.streamId = Date.now()
      const track = r.track = stream.getVideoTracks()[0]
      if (!track || track.readyState==='ended') throw new Error('No active camera was found.')
      track.onended = () => this.interrupted(r,'The camera disconnected. Reconnect it and start again.')
      r.pagehide = () => { if (this.run === r) void this.stop() }
      window.addEventListener('pagehide', r.pagehide)
      video.srcObject = stream
      const {SessionRecorder} = await import('./browser-record.js?v=49')
      if (this.run !== r) return false
      r.Recorder = SessionRecorder
      this.nextClip(roundId)
      await video.play()
      if (this.run !== r) return false
      onStatus('Camera on. Loading pose tracking…')
      if (typeof Worker==='function') {
        try { return await this.worker(r) }
        catch {
          this.closeWorker(r)
          if (this.run !== r) return false
          onStatus('Switching tracking to compatibility mode…')
        }
      }
      return await this.inline(r)
    } catch (error) {
      if (this.run !== r) return false
      const message = cameraError(error, hosted)
      await this.stop()
      if (!this.run) onStatus(message)
      throw new Error(message, {cause:error})
    }
  }

  // The camera, frame source and pose worker live across consecutive
  // workout intervals. Only the file and its matching round ID change.
  nextClip(roundId) {
    const r = this.run
    if (!r?.Recorder || !r.stream || r.recorder?.roundId === roundId) return false
    const prior = r.recorder
    if (prior) void prior.stop().catch(() => r.onStatus('Video save failed.'))
    const clip = r.recorder = new r.Recorder({
      roundId, source:'mac', streamId:r.streamId,
      onStatus:(s,error)=>{
        if (this.run === r && s==='Error') r.onStatus(error || 'Could not save camera recording.')
      }
    })
    clip.start(r.stream)
    return true
  }

  // Keep the camera and its recorder alive across worker delegate changes
  // and, if necessary, the final fallback to the in-page model.
  async worker(r) {
    const [{PoseEngine},{FrameSource}] = await Promise.all([
      import('./pose-engine.js'), import('./frame-source.js')
    ])
    if (this.run !== r) return false
    const pipe = r.pipe = {}
    const current = () => this.run === r && r.pipe === pipe
    const failed = error => {
      // Startup errors also reject start(). Only a running source needs
      // to initiate the asynchronous handoff here.
      if (!current()) return
      if (!pipe.running) { pipe.error = error || Error('Frame source unavailable'); return }
      this.closeWorker(r)
      r.onStatus('Switching tracking to compatibility mode…')
      void this.inline(r).catch(() => this.interrupted(r, 'Pose tracking stopped. Restart the camera.'))
    }
    const engine = pipe.engine = new PoseEngine({
      onError:failed,
      onReady:delegate => {
        if (current()) r.onStatus(r.recorder.error || 'Tracking ready · '+delegate)
      },
      onResult:result => {
        if (current()) this.publish(r, result.meta, result, 'mac-worker')
      }
    })
    await engine.start()
    if (!current()) return false
    const frames = pipe.frames = new FrameSource({
      track:r.track, video:r.video, preferProcessor:false,
      onFrame:(image,meta) => {
        if (!current() || tooOld(r,meta.callbackMs,meta.captureMs)) { image.close(); return }
        engine.submit(image,meta)
      },
      onError:failed
    })
    frames.start()
    if (pipe.error) throw pipe.error
    pipe.running = true
    return current()
  }

  closeWorker(r) {
    const pipe = r.pipe
    r.pipe = null
    if (!pipe) return
    pipe.frames?.close()
    pipe.engine?.close()
  }

  async inline(r) {
    const {FilesetResolver,PoseLandmarker} = await import('./vendor/vision_bundle.js')
    if (this.run !== r) return false
    const wasm = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',import.meta.url).href)
    if (this.run !== r) return false
    r.create = delegate => PoseLandmarker.createFromOptions(wasm, {
      baseOptions:{modelAssetPath:new URL('./vendor/pose.task',import.meta.url).href, delegate},
      runningMode:'VIDEO', numPoses:1, minPoseDetectionConfidence:.55,
      minTrackingConfidence:.55, minPosePresenceConfidence:.55
    })
    try { await this.load(r,'GPU') }
    catch { if (this.run === r) await this.load(r,'CPU') }
    if (this.run !== r) return false
    r.active = true
    r.onStatus(r.recorder.error || 'Camera ready · compatibility mode')
    this.schedule(r)
    return true
  }

  async load(r, delegate) {
    const model = await r.create(delegate)
    if (this.run !== r) { model.close(); return }
    r.model = model
    r.delegate = delegate
    r.failures = 0
  }

  schedule(r) {
    if (this.run !== r || !r.active) return
    const v = r.video
    if (v.requestVideoFrameCallback && !r.animation) {
      r.callback = v.requestVideoFrameCallback((_,meta) => {
        clearTimeout(r.watch)
        if (!r.animation) this.frame(r,meta,'rvfc')
      })
      // A detached or offscreen video element may stop receiving compositor
      // callbacks. Keep reading unique camera frames on the display clock.
      r.watch = setTimeout(() => {
        if (this.run !== r || !r.active) return
        v.cancelVideoFrameCallback?.(r.callback)
        r.animation = true
        this.schedule(r)
      }, 850)
    } else {
      r.tick = requestAnimationFrame(() => this.frame(r,{mediaTime:v.currentTime},'raf'))
    }
  }

  frame(r,meta,source) {
    if (this.run !== r || !r.active) return
    const t = performance.now(), v = r.video, w = v.videoWidth, h = v.videoHeight
    const seconds = Number.isFinite(meta.mediaTime) ? meta.mediaTime : v.currentTime
    let mediaMs = seconds*1000 + (r.shift || 0)
    if (v.readyState<2 || !w || !h || !Number.isFinite(mediaMs) || tooOld(r,t,meta.captureTime)) {
      this.schedule(r)
      return
    }
    // An RAF timestamp can advance while the same image is still visible.
    if (source==='raf') {
      let decoded
      try { decoded = v.getVideoPlaybackQuality?.()?.totalVideoFrames } catch {}
      if (decoded>0 && decoded===r.decoded) { this.schedule(r); return }
      r.decoded = decoded
    }
    // A detached video can switch clocks between compositor and RAF.
    // Bridge only a true timebase change, never an ordinary duplicate.
    if (r.last!=null && r.frameSource!==source && Math.abs(mediaMs-r.last-(t-r.lastAt))>250) {
      mediaMs = r.last + Math.max(1,t-r.lastAt)
      r.shift = mediaMs - seconds*1000
    }
    if (r.last!=null && mediaMs<=r.last) {
      this.schedule(r)
      return
    }
    let pose
    try {
      pose = r.model.detectForVideo(v,mediaMs)
      r.failures = 0
    } catch {
      if (++r.failures >= 3) {
        if (r.delegate === 'GPU') void this.recover(r)
        else this.interrupted(r, 'Pose tracking stopped. Restart the camera.')
        return
      }
    }
    const ms = performance.now()-t
    const p = pose?.landmarks?.[0]?.map(q => [q.x,q.y,q.z,q.visibility ?? 1].map(rounded)) || null
    const world = pose?.worldLandmarks?.[0]?.map(q => [q.x,q.y,q.z].map(rounded)) || null
    this.schedule(r)
    this.publish(r, {
      w,h,callbackMs:t,mediaMs,captureMs:meta.captureTime,mediaShiftMs:r.shift,
      presented:meta.presentedFrames,source
    }, {p,world,ms,delegate:r.delegate}, 'mac-inline')
  }

  publish(r,meta,result,pipeline) {
    const {mediaMs,callbackMs:t,w,h} = meta
    if (!Number.isFinite(mediaMs) || (r.last!=null && mediaMs<=r.last) || tooOld(r,t,meta.captureMs)) return
    r.last = mediaMs
    r.lastAt = t
    r.frameSource = meta.source
    r.shift = meta.mediaShiftMs || 0
    const {p,world,ms,delegate} = result
    const rec = r.recorder
    if (r.settingsAt==null || t-r.settingsAt>=1000) {
      r.rate = r.track.getSettings?.().frameRate || 0
      r.settingsAt = t
    }
    r.onFrame({
      type:'frame',seq:r.seq++,version:2,streamId:r.streamId,mediaMs,
      presented:meta.presented,captureMs:meta.captureMs ?? null,
      mediaShiftMs:r.shift,decodeMs:meta.decodeMs ?? null,sourceDropped:r.pipe?.frames?.dropped ?? null,
      pipeline,frameSource:meta.source,workerMs:result.turnaroundMs ?? null,
      queueMs:result.queueMs ?? null,dropped:result.dropped ?? 0,staleDropped:r.stale || 0,
      world,t,aspect:w/h,ms,light:0,p,rate:r.rate,w,h,
      delegate,lens:r.hosted?'Device':'Mac',source:'mac',recording:rec.status,
      clipId:rec.clipId,recordStartMs:rec.startedMs,recordError:rec.error || '',sent:performance.now()
    })
  }

  async recover(r) {
    r.active = false
    r.onStatus('Restarting tracking on the CPU…')
    try {
      r.model.close()
      r.model = null
      await this.load(r,'CPU')
      if (this.run !== r) return
      r.active = true
      r.onStatus('Camera ready')
      this.schedule(r)
    } catch { this.interrupted(r, 'Pose tracking stopped. Restart the camera.') }
  }

  interrupted(r, reason) {
    if (this.run !== r) return
    void this.stop()
    r.onStatus(reason)
    r.onStop(reason)
  }

  async stop() {
    ++this.operation
    const r = this.run
    if (!r) return this.finishing
    this.run = null
    r.active = false
    this.closeWorker(r)
    clearTimeout(r.watch)
    if (r.callback != null) r.video.cancelVideoFrameCallback?.(r.callback)
    if (r.tick != null) cancelAnimationFrame(r.tick)
    if (r.pagehide) window.removeEventListener('pagehide',r.pagehide)
    if (r.track) r.track.onended = null
    // Signal the recorder first, but release the camera without waiting for upload.
    const flush = this.finishing = (async () => {
      try { await r.recorder?.stop() }
      catch { if (!this.run) r.onStatus('Could not finish saving the camera recording.') }
      if (!this.run && r.recorder?.error) r.onStatus(r.recorder.error)
    })()
    release(r.stream)
    if (r.video) {
      r.video.pause()
      r.video.srcObject = null
    }
    try { r.model?.close() } catch {}
    return flush
  }
}
