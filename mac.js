import {CameraReturn} from './camera-return.js?v=60'
import {FIRST,Still,within} from './camera-still.js?v=60'
import {SILENT} from './stop-card.js?v=60'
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
// Every counter of new pictures this browser offers. One that moves is enough.
const shown = r => r.video.getVideoPlaybackQuality?.().totalVideoFrames
const counts = r => [r.track?.stats?.deliveredFrames, shown(r)]
const glanceMs = 300, quietMs = 1500, blameMs = 1300
function player() {
  const video = document.createElement('video')
  video.autoplay = video.muted = video.playsInline = true
  return video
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

const parts = {
  tracker: async () => {
    const [{PoseEngine},{FrameSource}] = await Promise.all([import('./pose-engine.js?v=60'), import('./frame-source.js?v=60')])
    return {PoseEngine,FrameSource}
  },
  recorder: async () => (await import('./browser-record.js?v=60')).SessionRecorder
}

export class MacCamera {
  constructor({tracker,recorder} = parts) {
    this.parts = {tracker,recorder}
    this.run = null
    this.operation = 0
    this.finishing = Promise.resolve()
  }
  get video() { return this.run?.video || null }
  get streamId() { return this.run?.streamId || null }
  get active() { return !!this.run?.stream }
  get recording() { return this.run?.recorder?.status || 'Off' }
  // What stops the pictures or the poses, in a few words, or null.
  get trouble() {
    const r = this.run
    if (!r?.back) return null
    if (r.back.card || r.last == null) return r.back.card
    const t = performance.now()
    if (t-r.lastAt <= SILENT) return null
    if (r.still.see(t,...counts(r)) > SILENT) return {name:'Camera stopped',message:''}
    // A camera that dies is still counting pictures for most of a second.
    return t-r.lastAt < blameMs ? {name:'One moment',message:''} : {name:'Tracking stopped',message:'Restarting it…'}
  }

  async start({hosted = true, roundId, onFrame, onStatus = noop, onStop = noop}) {
    // A second stop or a newer start during recorder flush cancels this
    // request before it can reacquire the camera.
    const flush = this.run ? this.stop() : null
    const operation = ++this.operation
    if (flush) await flush
    if (operation !== this.operation) return false
    if (typeof onFrame !== 'function') throw new Error('Camera requires a frame handler.')
    const r = this.run = {onFrame, onStatus, onStop, hosted, seq:0, last:null, failures:0, active:false, opening:new Set()}
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
        throw new Error(hosted?'Open Southpaw over HTTPS in a browser that supports camera access.':'Open the local Southpaw link in a browser that supports camera access.')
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
      r.constraints = constraints
      const stream = await this.request(r)
      if (this.run !== r) { release(stream); return false }
      r.back = new CameraReturn({
        open:answered => this.reopen(r,answered),
        there:() => this.listed(r),
        use:got => this.returned(r,got),
        drop:got => release(got.stream)
      })
      r.streamId = Date.now()
      this.attach(r,stream)
      onStatus('Waiting for a picture…')
      r.pagehide = () => { if (this.run === r) void this.stop() }
      window.addEventListener('pagehide', r.pagehide)
      const Recorder = await this.parts.recorder()
      if (this.run !== r) return false
      r.Recorder = Recorder
      r.roundId = roundId
      const seen = await within(r.video.play(), FIRST).then(() => true, () => false)
      if (this.run !== r) return false
      if (seen) this.record(r)
      else this.quiet(r)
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

  request(r) {
    return navigator.mediaDevices.getUserMedia({audio:false, video:r.constraints})
  }

  async listed(r) {
    const known = await navigator.mediaDevices.enumerateDevices()
    return known.some(x => x.kind==='videoinput' && (!x.deviceId || !r.deviceId || x.deviceId===r.deviceId))
  }

  attach(r, stream, video = player()) {
    r.stream = stream
    r.video = video
    const track = r.track = stream.getVideoTracks()[0]
    if (!track || track.readyState==='ended') throw new Error('No active camera was found.')
    const {deviceId} = track.getSettings()
    // Another camera sees him from another place, so only this one may return.
    if (deviceId) r.constraints.deviceId = {exact:deviceId}
    r.deviceId = deviceId
    r.opened = (r.opened || 0)+1
    r.still = new Still()
    track.onended = () => this.quiet(r)
    if (video.srcObject !== stream) video.srcObject = stream
  }

  detach(r) {
    this.stopReading(r)
    void r.recorder?.stop().then(() => { if (!r.stream) r.onStatus('Camera stopped') }, () => r.onStatus('Video save failed.'))
    r.track.onended = null
    release(r.stream)
    r.video.pause()
    r.video.srcObject = null
    r.stream = r.track = null
  }

  // The pictures stopped. A hidden page gets none either, which says nothing
  // about the camera, so look again once it is seen.
  quiet(r) {
    if (this.run !== r) return
    this.stopReading(r)
    if (document.hidden) document.addEventListener('visibilitychange', () => this.feed(r), {once:true})
    else r.back.lost()
  }

  async reopen(r, answered) {
    if (r.stream) {
      // It may have come back by itself. That counts once, until a pose is out.
      if (!r.glanced && r.track.readyState !== 'ended') {
        r.glanced = true
        const before = counts(r)
        await new Promise(done => setTimeout(done, glanceMs))
        if (this.run !== r) throw Error('Stopped')
        if (counts(r).some((n,i) => n-before[i] > 1)) return null
      }
      // Another request for a camera that is still open would only join the
      // silent session.
      this.detach(r)
    }
    const stream = await this.request(r)
    answered()
    r.opening.add(stream)
    try {
      if (this.run !== r) throw Error('Stopped')
      const video = player(), [track] = stream.getVideoTracks()
      video.srcObject = stream
      const pulled = new Promise((_, no) => {
        track.onended = () => no(Object.assign(Error('Camera gone'),{name:'NotFoundError'}))
      })
      await within(Promise.race([video.play(),pulled]), FIRST)
      return {stream,video}
    } catch (error) { release(stream); throw error }
    finally { r.opening.delete(stream) }
  }

  returned(r, got) {
    if (got) {
      if (r.stream) this.detach(r)
      this.attach(r, got.stream, got.video)
      this.record(r)
      r.onStatus('Camera on')
    }
    this.feed(r)
  }

  // Connects the open camera to the tracker in use. Either can be replaced
  // while the other goes on.
  feed(r) {
    if (this.run !== r || !r.track) return
    this.stopReading(r)
    if (r.pipe?.running) r.pipe.read()
    else if (r.active) {
      r.animation = false
      r.frameSource = null
      r.decoded = r.last == null ? null : shown(r)
      this.schedule(r)
    }
  }

  stopReading(r) {
    r.pipe?.frames?.close()
    clearTimeout(r.watch)
    if (r.callback != null) r.video.cancelVideoFrameCallback?.(r.callback)
    if (r.tick != null) cancelAnimationFrame(r.tick)
    r.callback = r.tick = r.tickAt = null
  }

  // The camera, frame source and pose worker live across consecutive
  // workout intervals. Only the file and its matching round ID change.
  nextClip(roundId) {
    const r = this.run
    if (r) r.roundId = roundId
    if (!r?.Recorder || !r.stream || r.back.searching || r.recorder?.roundId === roundId) return false
    this.record(r)
    return true
  }

  record(r) {
    const prior = r.recorder
    if (prior) void prior.stop().catch(() => r.onStatus('Video save failed.'))
    const clip = r.recorder = new r.Recorder({
      roundId:r.roundId, source:'mac', streamId:r.streamId,
      onStatus:(s,error)=>{
        if (this.run === r && s==='Error') r.onStatus(error || 'Could not save camera recording.')
      }
    })
    clip.start(r.stream)
  }

  // Keep the camera and its recorder alive across worker delegate changes
  // and, if necessary, the final fallback to the in-page model.
  async worker(r) {
    const {PoseEngine,FrameSource} = await this.parts.tracker()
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
        if (current()) r.onStatus(r.recorder?.error || 'Tracking ready · '+delegate)
      },
      onResult:result => {
        if (current()) this.publish(r, result.meta, result, 'mac-worker')
      }
    })
    await engine.start()
    if (!current()) return false
    if (pipe.error) throw pipe.error
    pipe.read = () => {
      const frames = pipe.frames = new FrameSource({
        track:r.track, video:r.video, preferProcessor:false,
        onFrame:(image,meta) => {
          if (!current()) { image.close(); return }
          r.still.see(meta.callbackMs,...counts(r))
          if (tooOld(r,meta.callbackMs,meta.captureMs)) { image.close(); return }
          engine.submit(image,meta)
        },
        onError:error => error.camera ? this.quiet(r) : failed(error)
      })
      // A camera opened again counts from zero, but the round's clock goes on.
      if (r.last != null) {
        frames.last = {mediaMs:r.last,callbackMs:r.lastAt,source:'earlier'}
        frames.counted = frames.pictures()
      }
      frames.start()
    }
    pipe.running = true
    this.feed(r)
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
    r.onStatus(r.recorder?.error || 'Tracking ready · compatibility mode')
    this.feed(r)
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
    if (r.still.look(t,...counts(r)) > quietMs) { this.quiet(r); return }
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
    }, {p,world,ms,search:p ? null : {state:'off',reason:'inline'},delegate:r.delegate}, 'mac-inline')
  }

  publish(r,meta,result,pipeline) {
    const {mediaMs,callbackMs:t,w,h} = meta
    if (!Number.isFinite(mediaMs) || (r.last!=null && mediaMs<=r.last) || tooOld(r,t,meta.captureMs)) return
    r.back.works()
    r.glanced = false
    r.last = mediaMs
    r.lastAt = t
    r.frameSource = meta.source
    r.shift = meta.mediaShiftMs || 0
    const {p,world,ms,delegate} = result
    if (r.recorder?.roundId !== r.roundId) {
      this.record(r)
      r.onStatus('Camera on')
    }
    const rec = r.recorder
    if (r.settingsAt==null || t-r.settingsAt>=1000) {
      r.rate = r.track?.getSettings?.().frameRate || 0
      r.settingsAt = t
    }
    r.onFrame({
      type:'frame',seq:r.seq++,version:2,streamId:r.streamId,...(r.opened>1 ? {pathId:'opened-'+r.opened} : {}),mediaMs,
      presented:meta.presented,captureMs:meta.captureMs ?? null,
      mediaShiftMs:r.shift,decodeMs:meta.decodeMs ?? null,sourceDropped:r.pipe?.frames?.dropped ?? null,
      pipeline,frameSource:meta.source,workerMs:result.turnaroundMs ?? null,
      queueMs:result.queueMs ?? null,dropped:result.dropped ?? 0,staleDropped:r.stale || 0,
      world,t,aspect:w/h,ms,search:result.search ?? null,light:0,p,rate:r.rate,w,h,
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
      r.onStatus('Tracking ready · compatibility mode')
      this.feed(r)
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
    r.back?.stop()
    if (r.video) this.stopReading(r)
    this.closeWorker(r)
    if (r.pagehide) window.removeEventListener('pagehide',r.pagehide)
    if (r.track) r.track.onended = null
    // Signal the recorder first, but release the camera without waiting for upload.
    const flush = this.finishing = (async () => {
      try { await r.recorder?.stop() }
      catch { if (!this.run) r.onStatus('Could not finish saving the camera recording.') }
      if (!this.run && r.recorder?.error) r.onStatus(r.recorder.error)
    })()
    for (const stream of [r.stream, ...r.opening]) release(stream)
    if (r.video) {
      r.video.pause()
      r.video.srcObject = null
    }
    try { r.model?.close() } catch {}
    return flush
  }
}
