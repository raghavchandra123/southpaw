// Accepted WebRTC packets are also present in frames[]. Only share data
// inside a single committed page. Dropouts, reordering, a page boundary or
// any unrecognised transformation keep the standalone raw packet intact.
function source(f,key) {
  if (key === 'seq') return f.sourceSeq ?? f.seq
  if (key === 'mediaMs') return f.sourceMediaMs ?? f.mediaMs
  if (key === 't') return f.callbackMs
  return f[key]
}

function same(a,b) {
  if (Object.is(a,b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (!same(a[i],b[i])) return false
    return true
  }
  if (Array.isArray(b)) return false
  const keys = Object.keys(a), others = Object.keys(b)
  return keys.length === others.length && keys.every((k,i) => k === others[i] && same(a[k],b[k]))
}

export function shareRemote(page) {
  const e = page.journal.at(-1), packet = e?.packet
  if (e?.kind !== 'remotePose' || packet?.pipeline !== 'webrtc-mac') return
  const f = page.frames.at(-1)
  if (!f || !Number.isFinite(e.at) || e.at !== f.at || !Number.isFinite(packet.seq) ||
      packet.streamId !== f.streamId || !packet.pathId || packet.pathId !== f.pathId ||
      packet.seq !== source(f,'seq') || !Number.isFinite(packet.t) ||
      !Number.isFinite(packet.mediaMs)) return
  const keys = Object.keys(packet)
  if (!keys.every(k => same(packet[k], source(f,k)))) return
  const meta = page.remote ??= {shapes:[], refs:[]}
  let shape = meta.shapes.findIndex(a => a.length === keys.length && a.every((k,i) => k === keys[i]))
  if (shape < 0) shape = meta.shapes.push(keys) - 1
  meta.refs.push([page.journal.length-1, page.frames.length-1, shape])
  e.packet = null
}

export function fullJournal(page) {
  if (!page.remote) return page.journal
  const list = page.journal.slice()
  for (const [j,i,k] of page.remote.refs) {
    const frame = page.frames[i]
    const packet = {}
    for (const key of page.remote.shapes[k]) packet[key] = source(frame,key)
    list[j] = {...list[j], packet}
  }
  return list
}
