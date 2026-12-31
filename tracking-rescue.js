// A checkpoint can fail (quota, permission or browser storage) after
// the next workout round has already begun. Keep a temporary, local
// copy of finished tracking in this tab. No retries to external storage.
import {jsonWriter} from './tracking-pages.js?v=60'
import {fullJournal} from './remote-journal.js?v=60'
import {openPage} from './page-pack.js?v=60'

const breathe = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0))
const maxRounds = 18

async function pack(meta, pages, clips) {
  const writer = jsonWriter(meta, clips, fullJournal)
  let last = performance.now()
  for (const page of pages) {
    writer.add(await openPage(page))
    if (performance.now() - last > 4) {
      await breathe()
      last = performance.now()
    }
  }
  const blob = writer.finish()
  // Release the source pages immediately after this pass. Compression
  // is optional, including on browsers without a local decompressor.
  if (globalThis.CompressionStream && globalThis.DecompressionStream) {
    try {
      const data = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob()
      if (data.size < blob.size) return {data, gzip: true}
    } catch {}
  }
  return {data: blob, gzip: false}
}

export class TrackingRescue {
  constructor() {
    this.entries = new Map()
    this.limit = maxRounds
  }
  get size() { return this.entries.size }
  keep(meta, pages, clips) {
    if (!meta.finishedAt || !pages.length || this.entries.has(meta.id)) return
    // Keep more than a complete workout without allowing a full disk to
    // turn into an unbounded memory leak over many consecutive sessions.
    if (this.size >= this.limit) this.entries.delete(this.entries.keys().next().value)
    const slot = {meta, ready: pack(meta, pages, clips).catch(() => null)}
    this.entries.set(meta.id, slot)
    this.onChange?.()
  }
  forget(id) {
    if (this.entries.delete(id)) this.onChange?.()
  }
  async blob(id) {
    const entry = this.entries.get(id)
    const item = await entry?.ready
    if (!item || entry !== this.entries.get(id)) throw Error('Round unavailable')
    if (!item.gzip) return item.data
    const body = item.data.stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(body, {headers:{'content-type':'application/json'}}).blob()
  }
}
