// Poses are most of a saved round. A packed page keeps its events readable for
// the punch review and holds everything else as gzip: the length of the JSON,
// the JSON, then the poses taken out of it. Poses arrive with four decimals and
// change little from frame to frame, so they are kept as 16-bit differences,
// one landmark coordinate after the other. A page without `packed` was stored
// as it is, by an older version or while the tab closed.
const widths = {p: 4, world: 3}, points = 33, scale = 1e4, taken = 1
const through = (bytes, stream) => new Response(new Blob(bytes).stream().pipeThrough(stream)).arrayBuffer()
const exact = v => Math.round(v * scale) / scale === v && Math.abs(v * scale) < 32767
const fits = (rows, width) => Array.isArray(rows) && rows.length === points &&
  rows.every(row => row.length === width && row.every(exact))

function differences(frames, key, width) {
  const count = frames.length * points * width, bytes = new Uint8Array(count * 2)
  let k = 0
  for (let a = 0; a < points; a++) for (let b = 0; b < width; b++) {
    let last = 0
    for (const f of frames) {
      const value = Math.round(f[key][a][b] * scale), step = value - last
      last = value
      bytes[k] = step & 255
      bytes[count + k++] = step >> 8 & 255
    }
  }
  return bytes
}

function restore(frames, key, width, bytes) {
  const count = frames.length * points * width
  let k = 0
  for (const f of frames) f[key] = Array.from({length: points}, () => Array(width))
  for (let a = 0; a < points; a++) for (let b = 0; b < width; b++) {
    let last = 0
    for (const f of frames) {
      last = last + (bytes[k] | bytes[count + k++] << 8) << 16 >> 16
      f[key][a][b] = last / scale
    }
  }
}

export async function squeeze(page) {
  const poses = [], frames = page.frames.map(f => ({...f}))
  for (const key in widths) {
    const kept = page.frames.map(f => fits(f[key], widths[key]))
    poses.push(differences(page.frames.filter((_, i) => kept[i]), key, widths[key]))
    frames.forEach((f, i) => { if (kept[i]) f[key] = taken })
  }
  const json = new TextEncoder().encode(JSON.stringify({...page, frames}))
  return new Uint8Array(await through([Uint32Array.of(json.length), json, ...poses], new CompressionStream('gzip')))
}

export async function openPage(page) {
  if (!page.packed) return page
  const data = await through([page.packed], new DecompressionStream('gzip'))
  let at = 4 + new Uint32Array(data, 0, 1)[0]
  const rest = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, at - 4)))
  for (const key in widths) {
    const frames = rest.frames.filter(f => f[key] === taken), size = frames.length * points * widths[key] * 2
    restore(frames, key, widths[key], new Uint8Array(data, at, size))
    at += size
  }
  return {...rest, events: page.events}
}
