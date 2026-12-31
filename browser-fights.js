// IndexedDB is scoped to this browser profile and origin. Opening the game
// alone does not create a database or request any storage permissions.
import {eventPages, jsonWriter} from './tracking-pages.js?v=60'
import {shareRemote, fullJournal} from './remote-journal.js?v=60'
import {TrackingRescue} from './tracking-rescue.js?v=60'
import {openPage} from './page-pack.js?v=60'
import {packPage} from './page-packer.js?v=60'
import {listNote, patiently} from './storage-note.js?v=60'
import {sessionOf, videoBytes, videoPlan, unchanged} from './recording-plan.js?v=60'
export {videoBytes}
export const rescues = new TrackingRescue()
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
async function trackingBlob(meta, pages, videos) {
  const writer = jsonWriter(meta, videos, fullJournal)
  for await (const page of pages) writer.add(await openPage(page))
  return writer.finish()
}
async function* storedPages(id) {
  const keys = await transact(['pages'], 'readonly', pages => {
    const found = pages.getAllKeys(range(id))
    return () => found.result
  })
  for (const key of keys) {
    const page = await transact(['pages'], 'readonly', pages => {
      const row = pages.get(key)
      return () => row.result
    })
    if (!page) throw Error('Round changed')
    yield page
  }
}
export function loadEvents(id) {
  return transact(['pages'], 'readonly', pages=>eventPages(pages,range(id)))
}
export async function trackingSaved(round) {
  const {clips,...meta}=round
  return trackingBlob(meta, storedPages(meta.id), clips)
}
async function exportJSON(meta, pages, videos) {
  try { return download(await trackingBlob(meta, pages, videos), basename(meta) + '.json') }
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
    shareRemote(this.page)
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
    const meta = {...this.meta}, pages = this.pages, part = pages.length
    pages.push(page)
    this.page = {frames: [], events: [], journal: []}
    this.lastFlush = performance.now()
    pending = pending.then(async () => {
      if (save.deleted) return
      if (!save.failed) {
        try {
          const stored = pages[part] = await packPage(page)
          try { await checkpoint(meta, part, stored) }
          catch (e) {
            // Retry one interrupted write. An aborted transaction has
            // committed neither the metadata nor the page.
            if (!['QuotaExceededError','UnknownError','AbortError'].includes(e?.name)) throw e
            await checkpoint(meta, part, stored)
          }
          if (meta.finishedAt) save.done = true
        } catch (e) {
          save.failed = true
          try { this.onFailure?.(meta.id, e) } catch {}
        }
      }
      if (save.failed && meta.finishedAt) {
        const videos = roundClips(meta.id).map(c => c.meta).filter(Boolean)
        rescues.keep(meta, pages, videos)
      }
    }).catch(() => { save.failed = true })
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
    const video = !states.length ? this.meta.videoRemoved ? 'Video removed' : 'No video' : busy(this.meta.id) ? 'Saving video' :
      states.some(c => c.status === 'Error') ? 'Video save failed' : 'Silent video saved'
    return (this.save.done ? 'Tracking saved' : 'Saving tracking') + ' · ' + video
  }

  async download() {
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
  const pages = []
  for await (const page of storedPages(id)) {
    const {remote, ...rest} = await openPage(page)
    pages.push({...rest, journal: fullJournal({...rest, remote})})
  }
  return pages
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
  rescues.forget(id)
  for (const [key, value] of clips) if (value.roundId === id) clips.delete(key)
  if (latest?.meta.id === id) {
    latest.save.deleted = true
    latest.pages = []
    latest.lastFrame = null
  }
}

// Re-read the selection in the same transaction as the removals. If a
// different tab changes even one clip, abort the whole operation. Never
// touch the tracking pages, story save or the scores held by the round.
export async function removeSessionVideo(rows) {
  const {eligible, count} = videoPlan(rows)
  await pending
  if (!count || eligible.some(r => busy(r.id) || latest?.active && latest.meta.id === r.id)) {
    throw Error('No finished videos selected')
  }
  await transact(['rounds', 'clips', 'segments'], 'readwrite', (rounds, videos, segments) => {
    for (const row of eligible) {
      const record = rounds.get(row.id)
      const clips = videos.getAll(range(row.id))
      clips.onsuccess = () => {
        const saved = record.result
        if (!unchanged(row, saved, clips.result)) {
          videos.transaction.abort()
          return
        }
        for (const clip of clips.result) {
          videos.delete([row.id, clip.clipId])
          segments.delete(range(row.id, clip.clipId))
        }
        rounds.put({...saved, videoRemoved: true}, row.id)
      }
    }
  })
  for (const row of eligible) {
    for (const c of row.clips) clips.delete(c.clipId)
    if (latest?.meta.id === row.id) latest.meta.videoRemoved = true
  }
  return count
}

async function exportSaved(round) {
  const blob = await trackingSaved(round)
  return !!blob && download(blob, basename(round)+'.json')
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
  const {sessionZip} = await import('./browser-archive.js?v=60')
  const tracking = async round => {
    const blob = await trackingSaved(round)
    if (!blob) throw Error('Tracking unavailable')
    return blob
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
  const recovery = element('section', null, 'recovery')
  dialog.append(head, info, recovery, space, filters, backups, status, list)
  document.body.append(dialog)
  let preview, url, panelPlaying, revision = 0, timer
  function showRescues() {
    const n = rescues.size
    for (const id of ['recordings', 'recapLibrary', 'pauseLibrary']) {
      const link = get(id)
      if (!link) continue
      if (id === 'pauseLibrary') link.hidden = !n
      link.textContent = n ? 'Save tracking (' + n + ')' : 'Recordings'
      link.classList?.toggle('hasRescue', !!n)
    }
    recovery.hidden = !n
    recovery.replaceChildren()
    if (!n || !dialog.open) return
    recovery.append(element('strong', 'Tracking could not be saved'),
      element('p', 'Download these JSON files before closing or refreshing this tab. Only the latest ' +
        rescues.limit + ' failed rounds are held here. These copies have no video and are separate from the ZIPs below.'))
    for (const {meta} of [...rescues.entries.values()].reverse()) {
      const s = meta.settings
      const label = s.format === 'career' ? 'Story '+s.session+' / R'+s.round+' · ' : ''
      const row = element('div', null, 'libraryActions')
      const save = button('Save tracking', async () => {
        const token = revision
        save.disabled = true
        save.textContent = 'Preparing…'
        try {
          const data = await rescues.blob(meta.id)
          if (token !== revision || !dialog.open) return
          download(data, basename(meta)+'-recovery.json')
          save.textContent = 'Download again'
          status.textContent = 'Recovery JSON prepared. Check your downloads.'
        } catch {
          save.textContent = 'Try again'
          status.textContent = 'Could not prepare this copy. Check for the partial round below.'
        } finally {
          if (save.textContent === 'Preparing…') save.textContent = 'Save tracking'
          save.disabled = false
        }
      })
      row.append(element('small', label + new Date(meta.startedAt).toLocaleString() +
        ' · '+meta.frameCount+' frames'), save)
      recovery.append(row)
    }
  }
  rescues.onChange = showRescues
  showRescues()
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
      if (summary.kicks?.thrown) data.push(summary.kicks.thrown + ' kicks')
      if (summary.bracedHits) data.push(summary.bracedHits + ' braced')
      if (perf?.shotTiming?.timed) data.push(perf.shotTiming.timed + ' timed', '~' + Math.round(perf.shotTiming.medianOutMs / 10) * 10 + ' ms extension')
      if (perf?.trackedFps) data.push(perf.trackedFps + ' tracked fps')
      if (perf?.medianCaptureToDrawMs != null) data.push('~' + Math.round(perf.medianCaptureToDrawMs) + ' ms to draw')
      row.append(element('small', data.join(' · ')))
    }
    if (!round.videoOnly && (summary?.thrown || summary?.kicks?.thrown || !round.finishedAt)) {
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
          const [{shotsIn,mountReview}, pages] = await Promise.all([import('./review-round.js?v=60'), loadEvents(round.id)])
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
    if (!round.clips.length) row.append(element('small', round.videoRemoved ? 'Video removed' : 'No video saved'))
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
      const cancel = button('Cancel export', () => { reset(); status.textContent = 'Export cancelled.'; lock(false); cancel.remove() })
      backups.append(cancel)
      lock(true)
      try {
        const blob = await archiveRows(rows, video, check, progress)
        check()
        const stamp = rows.at(-1).startedAt.slice(0,10)
        download(blob,'Southpaw-'+stamp+'-session-'+rows[0].settings.session+(video?'-camera':'-tracking')+'.zip')
        status.textContent = 'ZIP prepared  ·  '+size(blob.size)+'. Check your downloads. Kept the originals here.'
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
    function lock(v) {
      list.inert = v
      filter.disabled = tracking.disabled = bundle.disabled = v
      if (plan.count) manage.disabled = v
    }
    const plan = videoPlan(rows)
    if (!plan.count) return
    const prompt = element('div', null, 'libraryConfirm videoRemoval')
    const manage = button('Remove videos…', () => {
      reset()
      lock(true)
      prompt.hidden = false
      agree.checked = false
      remove.disabled = true
      cancel.focus()
    })
    manage.className = 'libraryDelete'
    backups.append(manage, prompt)
    prompt.hidden = true
    const n = plan.count + (plan.count === 1 ? ' video' : ' videos')
    const warning = 'Permanently remove ' + n + ' (' + size(plan.bytes) + ') from Story ' +
      rows[0].settings.session + ' in this browser? Tracking, punch reviews and career progress stay.' +
      (plan.kept ? ' Clips from unfinished recordings stay too.' : '')
    const label = element('label')
    const agree = element('input')
    agree.type = 'checkbox'
    label.append(agree, element('span', 'I have saved any videos I want to keep.'))
    const cancel = button('Cancel', () => {
      prompt.hidden = true
      lock(false)
      manage.focus()
    })
    const remove = button('Delete ' + n, async () => {
      if (prompt.hidden || !agree.checked || remove.disabled || !dialog.open) return
      const token = revision
      cancel.disabled = remove.disabled = agree.disabled = true
      status.textContent = 'Removing saved videos…'
      try {
        await removeSessionVideo(rows)
        if (token !== revision || !dialog.open) return
        await render(false, current)
        if (token + 1 === revision && dialog.open) status.textContent = 'Video removed. Tracking, punch reviews and career progress kept.'
      } catch {
        if (token !== revision || !dialog.open) return
        cancel.disabled = agree.disabled = false
        cancel.onclick()
        status.textContent = 'No videos removed. Reopen Recordings to check for changes.'
      }
    })
    remove.className = 'libraryDelete'
    agree.onchange = () => { remove.disabled = !agree.checked }
    prompt.append(element('span', warning), label, cancel, remove)
  }

  async function render(review, current = '') {
    reset()
    const token = revision
    list.inert = false
    list.replaceChildren()
    filters.replaceChildren()
    backups.replaceChildren()
    showRescues()
    status.textContent = 'Checking this browser…'
    try {
      const rounds = await patiently(listRounds(), () => {
        if (token === revision) status.textContent = listNote('slow')
      })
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
    } catch (e) {
      if (token === revision) status.textContent = listNote(e)
    }
  }
  function open(review, current) {
    dialog.showModal()
    dialog.scrollTop = 0
    void render(review, current)
  }
  get('recordings').onclick = () => open(false)
  if (get('pauseLibrary')) get('pauseLibrary').onclick = () => open(false)
  get('review').onclick = () => open(true)
  return (id,session) => open(false, id + ':' + session)
}
