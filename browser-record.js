// The host records only the video track. Never pass the microphone, signaling
// details or the original stream to the encoder or the storage layer.
import {saveClip, reportClip} from './browser-fights.js?v=60'

const formats = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1.42E01E', 'video/mp4']
const maxBacklog = 16 * 1024 * 1024

export class SessionRecorder {
  constructor({source, streamId, roundId, onStatus = () => {}}) {
    this.source = source
    this.streamId = streamId
    this.roundId = roundId
    this.clipId = crypto.randomUUID()
    this.onStatus = onStatus
    this.status = 'Off'
    this.error = ''
    this.startedMs = null
    this.chain = Promise.resolve()
    this.size = this.chunks = 0
  }

  change(status) {
    this.status = status
    reportClip(this.roundId, this.clipId, status, this.saved)
    try { this.onStatus(status, this.error) } catch {}
  }

  fail(reason) {
    if (this.status === 'Error' || this.status === 'Saved') return
    this.error = 'Video save failed. ' + reason
    this.change('Error')
    try { if (this.recorder?.state === 'recording') this.recorder.stop() } catch {}
    clearTimeout(this.timer)
    this.resolve?.()
  }

  enqueue(blob) {
    const bytes = blob?.size || 0
    if (this.size + bytes > maxBacklog) return this.fail('Storage is too slow.')
    this.size += bytes
    const meta = {...this.meta}
    this.chain = this.chain.then(async () => {
      if (this.status === 'Error') return
      // Metadata and the corresponding piece commit together, so any recovered
      // clip can only advertise bytes which actually made it into storage.
      await saveClip(meta, blob)
      this.saved = meta
      reportClip(this.roundId, this.clipId, this.status, meta)
    }).catch(e => {
      this.cause = e
      this.fail(e?.name === 'QuotaExceededError' ? 'The disk is full.' : 'Check browser storage.')
    }).finally(() => { this.size -= bytes })
  }

  start(stream) {
    if (this.done) return
    this.done = new Promise(resolve => { this.resolve = resolve })
    try {
      const track = stream.getVideoTracks().find(track => track.readyState !== 'ended')
      if (!track || !this.roundId) throw Error()
      const video = new MediaStream([track])
      const {width, height, frameRate, facingMode} = track.getSettings?.() || {}
      for (const mimeType of formats) {
        try {
          if (MediaRecorder.isTypeSupported && !MediaRecorder.isTypeSupported(mimeType)) continue
          const recorder = new MediaRecorder(video, {mimeType, videoBitsPerSecond: 2200000})
          const startedMs = performance.now()
          recorder.start(500)
          this.recorder = recorder
          this.startedMs = startedMs
          this.meta = {
            clipId: this.clipId, roundId: this.roundId, streamId: this.streamId, source: this.source,
            mimeType: recorder.mimeType || mimeType, width, height, frameRate, facingMode,
            startedAt: new Date().toISOString(), startedMs, audio: false,
            chunks: 0, bytes: 0, complete: false
          }
          break
        } catch {}
      }
      const rec = this.recorder
      if (!rec) throw Error()
      rec.onerror = () => this.fail('The video encoder stopped.')
      rec.ondataavailable = event => {
        if (this.status === 'Error' || !event.data?.size) return
        this.meta.chunks = ++this.chunks
        this.meta.bytes += event.data.size
        this.enqueue(event.data)
      }
      rec.onstop = async () => {
        if (this.status === 'Error') return
        if (!this.chunks) return this.fail('No video arrived.')
        this.change('Saving')
        this.meta.stoppedMs = this.stoppedMs ?? performance.now()
        this.meta.stoppedAt = new Date().toISOString()
        this.meta.complete = true
        this.enqueue()
        await this.chain
        if (this.status !== 'Error') this.change('Saved')
        clearTimeout(this.timer)
        this.resolve()
      }
      this.change('REC')
      this.enqueue()
    } catch { this.fail('Video recording is unavailable.') }
  }

  stop() {
    if (this.status === 'REC') {
      this.stoppedMs = performance.now()
      this.change('Saving')
      // A failed encoder must not prevent a rematch or releasing the camera.
      this.timer = setTimeout(() => this.fail('The encoder did not finish.'), 15000)
      try { if (this.recorder.state !== 'inactive') this.recorder.stop() }
      catch { this.fail('The video encoder could not stop.') }
    }
    return this.done || Promise.resolve()
  }
}
