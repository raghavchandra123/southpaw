// A camera frame changes hands exactly once. The sender owns the waiting
// frames, the worker owns the running one. A network link delivers frames in
// bursts, so its owner may allow some to wait and be tracked in order. A worker
// with no idle moment for this long is behind, and only the latest frame waits.
// Half a second of held frames takes a healthy worker 100-300 ms.
const behindMs = 400
// With more than `backlog` waiting, a frame whose neighbours are this close
// gives way, so 60 a second catches up at 30. A full queue may leave gaps up to
// `widestMs`. Only then does the oldest frame go.
const backlog = 3, closeMs = 42, widestMs = 90
const noop = () => {}
const spawn = url => new Worker(url, {type:'classic', name:'Southpaw pose'})
// A cold Pages load fetches the model and one WASM binary (~15 MB). Allow
// time for that transfer before terminating the worker and downloading again.
// The local receiver serves its scripts from the origin root.
const workerURL = new URL('./pose-worker.js?v=60', import.meta.url)
const startupMs = workerURL.protocol==='https:' && workerURL.pathname!=='/pose-worker.js' ? 45000 : 8000
function release(image) {
  try { image?.close?.() } catch {}
}

export class PoseEngine {
  constructor({onResult=noop, onError=noop, onReady=noop, workerFactory=spawn,
               delegate='GPU', startTimeoutMs=startupMs, frameTimeoutMs=1800, waiting=1}={}) {
    this.onResult = onResult
    this.onError = onError
    this.onReady = onReady
    this.workerFactory = workerFactory
    this.delegate = delegate === 'CPU' ? 'CPU' : 'GPU'
    this.startTimeoutMs = startTimeoutMs
    this.frameTimeoutMs = frameTimeoutMs
    this.closed = this.ready = false
    this.waiting = waiting
    this.queue = []
    this.dropped = 0
    this.seq = 0
    this.last = -Infinity
  }

  start() {
    if (this.closed) return Promise.reject(new Error('Pose tracking has stopped.'))
    if (!this.starting) {
      this.starting = new Promise((resolve,reject) => {
        this.resolve = resolve
        this.reject = reject
      })
      this.launch()
    }
    return this.starting
  }

  launch() {
    try {
      // Fresh worker on a GPU failure. MediaPipe may leave the old WASM
      // module and GL context unusable even for a CPU graph.
      const w = this.worker = this.workerFactory(new URL(workerURL))
      w.onmessage = e => { if (w === this.worker) this.receive(e.data) }
      w.onmessageerror = () => { if (w === this.worker) this.fail('Invalid pose worker message.') }
      w.onerror = e => {
        e.preventDefault?.()
        if (w === this.worker) this.fail(e.message || 'Could not load the pose worker.')
      }
      this.watch(this.startTimeoutMs, 'Pose model startup timed out.')
      w.postMessage({type:'init',delegate:this.delegate})
    } catch (e) {
      this.fail(e)
    }
  }

  watch(ms, message) {
    clearTimeout(this.watchdog)
    const w = this.worker
    this.watchdog = setTimeout(() => {
      if (w === this.worker && !this.closed) this.fail(message)
    }, ms)
  }

  submit(image, meta) {
    if (this.closed || !this.starting || !image || !Number.isFinite(meta?.mediaMs) ||
        meta.mediaMs <= this.last) {
      release(image)
      this.dropped++
      return false
    }
    this.last = meta.mediaMs
    const queued = performance.now()
    const room = this.running && queued-this.busy <= behindMs ? this.waiting : 1
    this.queue.push({image,meta,queued})
    this.trim(room)
    this.pump()
    return !this.closed
  }

  trim(room) {
    while (this.queue.length > room) this.drop(room > 1 ? this.spare(widestMs) : 0)
    for (let i; room > 1 && this.queue.length > backlog && (i = this.spare(closeMs)) !== -1;) this.drop(i)
  }

  // The waiting frame that would leave the smallest gap, if it is small enough.
  // The newest one is never spare.
  spare(most) {
    const times = [this.running?.meta.mediaMs ?? -Infinity, ...this.queue.map(f => f.meta.mediaMs)]
    let best = -1
    for (let i = 0; i < this.queue.length-1; i++) {
      const gap = times[i+2]-times[i]
      if (gap <= most) { most = gap-.5; best = i }
    }
    return best
  }

  drop(i) {
    release(this.queue.splice(Math.max(0, i), 1)[0].image)
    this.dropped++
  }

  pump(from) {
    if (!this.ready || this.running || !this.queue.length) return
    const {image,meta,queued} = this.queue.shift()
    const id = ++this.seq, sent = performance.now()
    this.busy = from ?? sent
    this.running = {id,meta,queued,sent}
    try {
      this.watch(this.frameTimeoutMs, 'Pose inference timed out.')
      // Pass the actual source timestamp. Never feed processing or network
      // jitter back into the model's temporal smoothing.
      this.worker.postMessage({type:'frame',id,image,mediaMs:meta.mediaMs}, [image])
    } catch (e) {
      release(image) // transfer failed
      this.fail(e)
    }
  }

  receive(m) {
    if (m?.type === 'error') return this.fail(m.message)
    if (m?.type === 'ready' && !this.ready) {
      clearTimeout(this.watchdog)
      this.ready = true
      this.resolve?.(this.delegate)
      this.resolve = this.reject = null
      this.pump()
      this.onReady(this.delegate)
      return
    }
    if (m?.type !== 'result' || !this.running || m.id !== this.running.id) return
    clearTimeout(this.watchdog)
    const at = performance.now(), {meta,queued,sent} = this.running
    this.running = null
    const delegate = this.delegate
    // Dispatch the waiting image before invoking potentially expensive game logic.
    this.pump(this.busy)
    if (!this.closed) this.onResult({
      meta, p:m.p, world:m.world, ms:m.ms, search:m.search ?? null, delegate,
      queueMs:sent-queued, turnaroundMs:at-sent, dropped:this.dropped
    })
  }

  stopWorker() {
    clearTimeout(this.watchdog)
    const w = this.worker
    this.worker = null
    this.ready = false
    if (this.running) this.dropped++
    this.running = null
    if (w) {
      w.onmessage = w.onerror = w.onmessageerror = null
      w.terminate()
    }
  }

  fail(reason) {
    if (this.closed) return
    if (this.delegate === 'GPU') {
      this.stopWorker()
      this.delegate = 'CPU'
      this.launch()
      return
    }
    const error = reason instanceof Error ? reason : new Error(reason || 'Pose tracking failed.')
    this.close(error)
    this.onError(error)
  }

  close(reason = new Error('Pose tracking has stopped.')) {
    if (this.closed) return
    this.closed = true
    this.stopWorker()
    this.trim(0)
    this.reject?.(reason)
    this.resolve = this.reject = null
  }
}
