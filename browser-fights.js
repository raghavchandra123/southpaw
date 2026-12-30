// IndexedDB is scoped to this browser profile and origin. Opening the game
// alone does not create a database or request any storage permissions.
const stores = ['rounds', 'pages', 'clips', 'segments']
const range = (...key) => IDBKeyRange.bound(key, [...key, []])
let opening, lastStart = 0, pending = Promise.resolve(), latest
const clips = new Map()

function openDB() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const req = indexedDB.open('southpaw-camera-rounds', 1)
    let blocked = false
    req.onupgradeneeded = () => {
      for (const name of stores) req.result.createObjectStore(name)
    }
    req.onerror = () => reject(req.error)
    req.onblocked = () => { blocked = true; reject(Error('Storage blocked')) }
    req.onsuccess = () => {
      const db = req.result
      if (blocked) return db.close()
      db.onversionchange = () => { db.close(); opening = null }
      db.onclose = () => { opening = null }
      resolve(db)
    }
  }).catch(e => { opening = null; throw e })
  return opening
}

// All stores are modified synchronously within the transaction. Wait for its
// commit, including quota checks, before reporting a successful save.
async function transact(names, mode, action) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode)
    let result
    tx.oncomplete = () => resolve(result?.())
    tx.onabort = () => reject(tx.error || Error('Storage transaction aborted'))
    try { result = action(...names.map(name => tx.objectStore(name))) }
    catch (e) { tx.abort(); reject(e) }
  })
}

export function reportClip(roundId, clipId, status, meta) {
  clips.set(clipId, {roundId, status, meta})
}

export function saveClip(meta, blob) {
  return transact(['clips', 'segments'], 'readwrite', (index, segments) => {
    const key = [meta.roundId, meta.clipId]
    if (!meta.chunks) { index.add(meta, key); return }
    // Deleting an unfinished clip in a second tab must not resurrect it.
    const row = index.getKey(key)
    row.onsuccess = () => {
      if (!row.result) { index.transaction.abort(); return }
      if (blob) segments.add(blob, [...key, meta.chunks - 1])
      index.put(meta, key)
    }
  })
}

function checkpoint(meta, part, page) {
  return transact(['rounds', 'pages'], 'readwrite', (rounds, pages) => {
    if (!part) rounds.add(meta, meta.id)
    else {
      const row = rounds.getKey(meta.id)
      row.onsuccess = () => {
        if (!row.result) { rounds.transaction.abort(); return }
        rounds.put(meta, meta.id)
      }
    }
    pages.add(page, [meta.id, part])
  })
}

const restricted = /^(?:auth|authorization|cookie|credentials?|password|secret|link|qr|url|pairing|pair|.*token|.*key|video|videoFrame|image|pixels|srcObject|dataURL|sdp|candidate|ice|offer|answer|rtc|signal(?:ing)?|__proto__)$/i
function snapshot(value, depth = 0) {
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'string') return /^(?:data:|blob:|https?:|wss?:|candidate:|bearer )/i.test(value) ? undefined : value
  if (depth > 14 || typeof value !== 'object') return undefined
  if (Array.isArray(value)) return value.map(item => snapshot(item, depth + 1))
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return undefined
  const copy = {}
  for (const key of Object.keys(value)) {
    if (restricted.test(key)) continue
    const item = snapshot(value[key], depth + 1)
    if (item !== undefined) copy[key] = item
  }
  return copy
}

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = name
  link.href = url
  document.body.append(link)
  try { link.click() } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  return true
}

const basename = meta => 'Southpaw-fight-' + meta.startedAt.replace(/[:.]/g, '-')
const roundClips = id => [...clips.values()].filter(clip => clip.roundId === id)
const busy = id => roundClips(id).some(c => c.status === 'REC' || c.status === 'Saving')

// Keep the existing Fight JSON layout for offline detector replay. Construct
// large arrays in small pieces so long rounds never need one giant JSON string.
function trackingBlob(meta, pages, videos) {
    const clean = pages.at(-1)?.landed
    const summary = clean ? {...meta.summary,clean} : meta.summary
    const parts = [JSON.stringify({...meta, summary, clips: videos}).slice(0, -1)]
    for (const key of ['frames', 'events', 'journal']) {
      parts.push(',"' + key + '":[')
      let separator = ''
      for (const page of pages) {
        const rows = page[key]
        if (!rows.length) continue
        parts.push(separator, JSON.stringify(rows).slice(1, -1))
        separator = ','
      }
      parts.push(']')
    }
    parts.push('}')
    return new Blob(parts, {type: 'application/json'})
}
function exportJSON(meta, pages, videos) {
  try { return download(trackingBlob(meta, pages, videos), basename(meta) + '.json') }
  catch { return false }
}

export class FightLog {
  start(settings = {}) {
    if (this.active) this.finish({interrupted: true})
    lastStart = Math.max(Date.now(), lastStart + 1)
    this.meta = {
      format: 'Southpaw Fight', version: 3, id: settings.roundId || crypto.randomUUID(),
      startedAt: new Date(lastStart).toISOString(), finishedAt: null,
      settings: snapshot(settings), summary: null
    }
    latest = this
    this.active = true
    this.pages = []
    this.page = {frames: [], events: [], journal: []}
    this.frameCount = 0
    this.lastFrame = null
    this.begin = this.lastFlush = performance.now()
    this.save = {failed: false, done: false, deleted: false}
    this.flushOnHide = () => this.flush()
    globalThis.addEventListener?.('pagehide', this.flushOnHide)
    globalThis.document?.addEventListener?.('visibilitychange', this.flushOnHide)
    this.flush(true)
  }

  updateSettings(settings) {
    if (!this.active || this.meta.id !== settings.roundId) return false
    this.meta.settings = snapshot(settings)
    return true
  }

  frame(frame, detector) {
    if (!this.active) return
    this.lastFrame = {...snapshot(frame), detector: snapshot(detector), loggedAtMs: performance.now() - this.begin}
    this.page.frames.push(this.lastFrame)
    this.frameCount++
    this.maybeFlush()
  }

  event(event) {
    if (!this.active) return
    this.page.events.push({...snapshot(event), loggedAtMs: performance.now() - this.begin})
    this.maybeFlush()
  }

  journal(message) {
    if (!this.active) return
    const frame = this.lastFrame
    if (message.kind === 'frame' && frame && message.packet && message.at === frame.at &&
        message.packet.seq === frame.seq && message.packet.streamId === frame.streamId) {
      // The game already logged this exact pose, movement, target and packet
      // in frames[]. Reference that immutable row, even across a page break.
      // Retain the original camera callback time (frame.t is media time).
      const {packet, pose, stats, movement, live, skipped, target, ...header} = message
      this.page.journal.push({...snapshot(header), frameIndex: this.frameCount - 1, packetT: packet.t})
    } else this.page.journal.push(snapshot(message))
    this.maybeFlush()
  }

  maybeFlush() {
    const {frames, events, journal} = this.page
    if (performance.now() - this.lastFlush >= 1000 || frames.length >= 48 ||
        events.length >= 48 || journal.length >= 128) this.flush()
  }

  flush(force = false) {
    const save = this.save, page = this.page
    if (!page || !force && !page.frames.length && !page.events.length && !page.journal.length) return
    const meta = {...this.meta}, part = this.pages.length
    this.pages.push(page)
    this.page = {frames: [], events: [], journal: []}
    this.lastFlush = performance.now()
    pending = pending.then(async () => {
      if (save.failed || save.deleted) return
      await checkpoint(meta, part, page)
      if (meta.finishedAt) save.done = true
    }).catch(() => { save.failed = true; this.onFailure?.(meta.id) })
  }

  finish(summary = {}) {
    if (!this.active) return
    this.active = false
    globalThis.removeEventListener?.('pagehide', this.flushOnHide)
    globalThis.document?.removeEventListener?.('visibilitychange', this.flushOnHide)
    this.meta.finishedAt = new Date().toISOString()
    // The library lists hundreds of rounds. Store the full per-hit
    // details with the final page rather than reloading all geometry
    // just to list a career. Restore them for tracking exports.
    const copy = snapshot(summary)
    if (Array.isArray(copy.clean)) {
      this.page.landed = copy.clean
      copy.cleanCount = copy.clean.length
      delete copy.clean
    }
    this.meta.frameCount = this.frameCount
    this.meta.summary = copy
    this.flush(true)
  }

  status() {
    if (this.save?.deleted) return 'Round deleted'
    if (this.save?.failed) return 'Tracking save failed · Export round now'
    if (!this.save) return 'This browser only'
    const states = roundClips(this.meta.id)
    const video = !states.length ? 'No video' : busy(this.meta.id) ? 'Saving video' :
      states.some(c => c.status === 'Error') ? 'Video save failed' : 'Silent video saved'
    return (this.save.done ? 'Tracking saved' : 'Saving tracking') + ' · ' + video
  }

  download() {
    if (!this.meta || this.save.deleted) return false
    const videos = roundClips(this.meta.id).map(c => c.meta).filter(Boolean)
    return exportJSON(this.meta, this.active ? [...this.pages, this.page] : this.pages, videos)
  }
}

export async function listRounds() {
  await pending
  const [rounds, videos] = await transact(['rounds', 'clips'], 'readonly', (rounds, clips) => {
    const a = rounds.getAll(), b = clips.getAll()
    return () => [a.result, b.result]
  })
  const index = new Map(rounds.map(meta => [meta.id, {...meta, clips: []}]))
  // Even video saved without a tracking checkpoint must be manageable.
  for (const clip of videos) {
    if (!index.has(clip.roundId)) index.set(clip.roundId, {
      id: clip.roundId, startedAt: clip.startedAt, videoOnly: true, clips: []
    })
    index.get(clip.roundId).clips.push(clip)
  }
  const items = [...index.values()]
  for (const item of items) item.clips.sort((a, b) => a.startedMs - b.startedMs)
  return items.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

export async function loadPages(id) {
  return transact(['pages'], 'readonly', pages => {
    const req = pages.getAll(range(id))
    return () => req.result
  })
}

export async function loadVideo(clip) {
  const blobs = await transact(['segments'], 'readonly', segments => {
    const parts = segments.getAll(range(clip.roundId, clip.clipId))
    return () => parts.result
  })
  const blob = new Blob(blobs, {type: clip.mimeType})
  if (!blob.size || blob.size !== clip.bytes || blobs.length !== clip.chunks) throw Error('Video unavailable')
  return blob
}

export async function deleteRound(id) {
  await pending
  if (busy(id) || latest?.meta.id === id && latest.active) throw Error('Recording in progress')
  await transact(stores, 'readwrite', (rounds, pages, clips, segments) => {
    rounds.delete(id)
    for (const store of [pages, clips, segments]) store.delete(range(id))
  })
  for (const [key, value] of clips) if (value.roundId === id) clips.delete(key)
  if (latest?.meta.id === id) {
    latest.save.deleted = true
    latest.pages = []
    latest.lastFrame = null
  }
}

async function exportSaved(round) {
  const {clips: videos, ...meta} = round
  const pages = await loadPages(meta.id)
  return !!pages.length && exportJSON(meta, pages, videos)
}

export async function downloadLast() {
  try {
    const round = (await listRounds()).find(item => !item.videoOnly)
    return !!round && await exportSaved(round)
  } catch { return false }
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (className) node.className = className
  return node
}
function button(label, action) {
  const control = element('button', label)
  control.type = 'button'
  control.onclick = action
  return control
}

const sessionOf = r => r.settings?.format === 'career' && r.settings.careerId
  ? r.settings.careerId + ':' + r.settings.session : ''
export const videoBytes = rows => rows.reduce((n,r) => n + r.clips.reduce((s,c) => s + (c.bytes || 0),0),0)
export const size = n => n < 1e9 ? (n/1e6).toFixed(1) + ' MB' : (n/1e9).toFixed(2) + ' GB'
export async function spaceLeft() {
  try {
    const {usage,quota} = await globalThis.navigator?.storage?.estimate?.() || {}
    if (Number.isFinite(usage) && quota > 0) return {usage, quota, free: Math.max(0, quota - usage)}
  } catch {}
}
export async function archiveRows(rows, video, check, progress) {
  const key = rows.length && sessionOf(rows[0])
  if (!key || !rows.every(r => sessionOf(r) === key)) throw Error('Choose one session')
  const {sessionZip} = await import('./browser-archive.js')
  const tracking = async ({clips, ...meta}) => {
    const pages = await loadPages(meta.id)
    if (!pages.length) throw Error('Tracking unavailable')
    return trackingBlob(meta, pages, clips)
  }
  return sessionZip(rows, {video, check, progress, tracking, loadVideo})
}

export function setupRecordings() {
  const get = id => document.getElementById(id)
  if (get('roundLibrary')) return
  const dialog = element('dialog')
  dialog.id = 'roundLibrary'
  dialog.setAttribute('aria-labelledby', 'libraryTitle')
  const head = element('div', null, 'libraryHead')
  const title = element('h2', 'Recordings')
  title.id = 'libraryTitle'
  head.append(title, button('Close', () => dialog.close()))
  const info = element('p', 'Silent video and tracking stay in this browser. Download a copy to keep it if site data is cleared or storage runs low.')
  const space = element('p')
  const list = element('div')
  const status = element('p')
  status.setAttribute('role', 'status')
  const filters = element('div', null, 'libraryActions filters')
  const backups = element('div', null, 'libraryActions')
  dialog.append(head, info, space, filters, backups, status, list)
  document.body.append(dialog)
  let preview, url, panelPlaying, revision = 0, timer
  function reset() {
    revision++
    panelPlaying = null
    clearTimeout(timer)
    if (preview) {
      preview.pause()
      preview.removeAttribute('src')
      preview.remove()
      preview = null
    }
    if (url) URL.revokeObjectURL(url)
    url = null
  }
  dialog.addEventListener('close', () => { reset(); list.replaceChildren() })

  async function videoAction(round, clip, index, panel, watch, spot = null) {
    if (watch) { reset(); panelPlaying = panel }
    const token = revision
    status.textContent = 'Loading video…'
    try {
      const blob = await loadVideo(clip)
      if (token !== revision) return
      status.textContent = ''
      if (watch) {
        const video = preview = element('video')
        video.controls = video.muted = video.playsInline = true
        video.onerror = () => {
          if (video === preview) status.textContent = 'Playback unavailable. Try downloading this clip.'
        }
        if (Number.isFinite(spot)) {
          video.defaultPlaybackRate = video.playbackRate = .5
          video.onloadedmetadata = () => {
            if (video !== preview) return
            video.playbackRate = .5
            try { video.currentTime = Math.max(0, spot - .6) } catch {}
          }
          video.ontimeupdate = () => {
            if (video !== preview || video.currentTime < spot + .74) return
            video.pause()
            video.ontimeupdate = null
          }
        }
        video.src = url = URL.createObjectURL(blob)
        panel.append(video)
        video.scrollIntoView?.({block: 'nearest'})
        // Leave playback under the user's control if autoplay is blocked.
        try { await video.play() } catch {}
      } else {
        const extension = clip.mimeType.includes('mp4') ? 'mp4' : 'webm'
        download(blob, basename(round) + '-clip-' + (index + 1) + '.' + extension)
      }
    } catch {
      if (token === revision) status.textContent = 'Could not read this video. It may be incomplete.'
    }
  }

  function buildRow(round) {
    const row = element('section', null, 'libraryRound')
    const head = element('div', null, 'libraryHead')
    const source = round.settings?.source?.input ?? round.clips[0]?.source
    const label = source === 'pixel' ? 'Pixel' : source === 'mac' ? 'Device' : 'Camera'
    const settings = round.settings || {}
    const session = settings.format === 'career'
      ? ' · Story ' + settings.session + ' / R' + settings.round + ' · ' + settings.kind
      : settings.format === 'tutorial' ? ' · Tutorial' : ''
    head.append(element('strong', label + session + ' · ' + new Date(round.startedAt).toLocaleString()))
    const erase = button('Delete', () => {
      erase.hidden = true
      confirm.hidden = false
      cancel.focus()
    })
    erase.className = 'libraryDelete'
    head.append(erase)
    const confirm = element('div', null, 'libraryConfirm')
    const cancel = button('Cancel', () => {
      confirm.hidden = true
      erase.hidden = false
      erase.focus()
    })
    const remove = button('Delete round', async () => {
      remove.disabled = true
      try {
        reset()
        await deleteRound(round.id)
        if (dialog.open) await render(false)
      } catch {
        remove.disabled = false
        status.textContent = 'Could not delete this recording.'
      }
    })
    remove.className = 'libraryDelete'
    confirm.append(element('span', 'Permanently delete video and tracking?'), cancel, remove)
    confirm.hidden = true
    row.append(head, confirm)
    const summary = round.summary
    const description = round.videoOnly ? 'Tracking unavailable' :
      !round.finishedAt ? 'Partial tracking' : summary?.interrupted ? round.frameCount === 0 ? 'Setup stopped before tracking' : 'Interrupted round' :
      Number.isFinite(summary?.score) ? summary.score.toLocaleString() + ' pts' : 'Tracking saved'
    const actions = element('div', null, 'libraryActions')
    actions.append(element('small', description))
    if (!round.videoOnly) actions.append(button('Download tracking', async () => {
      const token = revision
      status.textContent = 'Preparing JSON…'
      try {
        const ok = await exportSaved(round)
        if (token === revision) status.textContent = ok ? '' : 'Tracking export unavailable.'
      } catch {
        if (token === revision) status.textContent = 'Could not read this round.'
      }
    }))
    row.append(actions)
    const perf = summary?.performance
    if (summary?.thrown != null) {
      const data = [summary.thrown + ' thrown', summary.landed + ' landed']
      if (summary.bracedHits) data.push(summary.bracedHits + ' braced')
      if (perf?.shotTiming?.timed) data.push(perf.shotTiming.timed + ' timed', '~' + Math.round(perf.shotTiming.medianOutMs / 10) * 10 + ' ms extension')
      if (perf?.trackedFps) data.push(perf.trackedFps + ' tracked fps')
      if (perf?.medianCaptureToDrawMs != null) data.push('~' + Math.round(perf.medianCaptureToDrawMs) + ' ms to draw')
      row.append(element('small', data.join(' · ')))
    }
    if (!round.videoOnly && (summary?.thrown || !round.finishedAt)) {
      const pane = element('div', null, 'punchPane')
      pane.hidden = true
      let built = false
      const toggle = button('Review punches', async () => {
        pane.hidden = !pane.hidden
        toggle.textContent = pane.hidden ? 'Review punches' : 'Hide punches'
        if (pane.hidden) { reset(); return }
        if (built) return
        const token = revision
        toggle.disabled = true
        pane.textContent = 'Reading punches…'
        try {
          const [{shotsIn,mountReview}, pages] = await Promise.all([import('./review-round.js?v=47'), loadPages(round.id)])
          if (token !== revision) { pane.hidden = true; toggle.textContent = 'Review punches'; return }
          mountReview(pane, shotsIn(pages), round, (i,t,player) => videoAction(round,round.clips[i],i,player,true,t), player => {
            if (panelPlaying === player) { reset(); status.textContent = '' }
          })
          built = true
        } catch { pane.textContent = 'Could not read these punches.' }
        finally { toggle.disabled = false }
      })
      actions.append(toggle)
      row.append(pane)
    }
    if (!round.clips.length) row.append(element('small', 'No video saved'))
    round.clips.forEach((clip, i) => {
      const panel = element('div', null, 'libraryActions')
      const label = 'Clip ' + (i + 1) + ' · ' + (clip.bytes / 1e6).toFixed(1) + ' MB' + (clip.complete ? '' : ' · Incomplete')
      panel.append(element('small', label))
      if (clip.bytes) panel.append(
        button('Watch', () => videoAction(round, clip, i, panel, true)),
        button('Download video', () => videoAction(round, clip, i, panel, false))
      )
      row.append(panel)
    })
    return row
  }

  function groups(rounds, current, rows) {
    const sessions = new Map()
    for (const r of rounds) {
      const key = sessionOf(r)
      if (key && !sessions.has(key)) sessions.set(key, r)
    }
    if (!sessions.size) return
    const filter = element('select')
    filter.setAttribute('aria-label', 'Show recordings from')
    const option = (id, label) => {
      const item = element('option', label)
      item.value = id
      filter.append(item)
    }
    option('', 'All recordings')
    for (const [id,r] of sessions) option(id, 'Story '+r.settings.session+'  ·  '+new Date(r.startedAt).toLocaleString())
    filter.value = current
    filter.onchange = () => render(false, filter.value)
    filters.append(filter)
    if (!current || !rows.length) return
    const count = rows.length
    const bytes = videoBytes(rows)
    backups.append(element('small', count+' recordings  ·  '+size(bytes)+' video'))
    if (rows.some(r => busy(r.id) || latest?.active && latest.meta.id === r.id)) {
      backups.append(element('small', 'Finish recording before making a ZIP.'))
      return
    }
    async function zip(video) {
      reset()
      const token = revision
      const check = () => {
        if (token !== revision || !dialog.open) throw Error('Cancelled')
      }
      const progress = (i,n) => { status.textContent = 'Preparing ZIP  ·  '+i+' / '+n }
      const lock = v => { list.inert = v; filter.disabled = v; tracking.disabled = bundle.disabled = v }
      const cancel = button('Cancel export', () => { reset(); status.textContent = 'Export cancelled.'; lock(false); cancel.remove() })
      backups.append(cancel)
      lock(true)
      try {
        const blob = await archiveRows(rows, video, check, progress)
        check()
        const stamp = rows.at(-1).startedAt.slice(0,10)
        download(blob,'Southpaw-'+stamp+'-session-'+rows[0].settings.session+(video?'-camera':'-tracking')+'.zip')
        status.textContent = 'ZIP prepared  ·  '+size(blob)+'. Check your downloads. Kept the originals here.'
      } catch (e) {
        if (token === revision) status.textContent = e instanceof RangeError ? 'Session too large. Try tracking only or download individual rounds.' : 'Could not make this ZIP. Download individual rounds below.'
      } finally {
        if (token === revision) { lock(false); cancel.remove() }
      }
    }
    const tracking = button('Tracking ZIP', () => zip(false))
    const bundle = button('Video + tracking ZIP', () => zip(true))
    backups.append(tracking)
    if (bytes) backups.append(bundle)
  }

  async function render(review, current = '') {
    reset()
    const token = revision
    list.inert = false
    list.replaceChildren()
    filters.replaceChildren()
    backups.replaceChildren()
    status.textContent = 'Checking this browser…'
    try {
      const rounds = await listRounds()
      if (token !== revision) return
      const selected = review && latest?.meta.id
      if (current && !rounds.some(r => sessionOf(r) === current)) current = ''
      const rows = selected ? rounds.filter(item => item.id === selected) :
        current ? rounds.filter(r => sessionOf(r) === current) : rounds
      if (busy(selected || latest?.meta.id)) {
        status.textContent = 'Finishing the recording…'
        timer = setTimeout(() => render(review,current), 400)
        return
      }
      if (selected) list.append(button('All recordings', () => render(false)))
      else groups(rounds,current,rows)
      status.textContent = rows.length ? '' : selected ? 'This round is unavailable.' : 'No recordings in this browser yet.'
      let offset = 0
      const more = button('Older rounds', fill)
      function fill() {
        more.remove()
        const end = Math.min(rows.length, offset + 15)
        for (; offset < end; offset++) list.append(buildRow(rows[offset]))
        if (offset < rows.length) list.append(more)
      }
      fill()
      const stored = videoBytes(rounds)
      space.textContent = rounds.length ? rounds.length + ' rounds · ' + size(stored) + ' video' : ''
      try {
        const {usage,quota} = await spaceLeft() || {}
        if (token === revision && Number.isFinite(usage) && quota > 0) {
          space.textContent += (space.textContent ? ' · ' : '') + size(usage) + ' of ' + size(quota) + ' used across this site (estimate)'
        }
      } catch {}
    } catch {
      if (token === revision) status.textContent = 'Browser storage is unavailable. Check your site settings.'
    }
  }
  function open(review, current) {
    dialog.showModal()
    dialog.scrollTop = 0
    void render(review, current)
  }
  get('recordings').onclick = () => open(false)
  get('review').onclick = () => open(true)
  return (id,session) => open(false, id + ':' + session)
}
