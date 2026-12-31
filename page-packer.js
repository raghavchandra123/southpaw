// Packs saved pages away from the page that draws the game. Whatever goes
// wrong there, the poses are handed back and stored as they are. That also
// happens while the tab closes, when storage must be asked at once.
const waiting = new Map(), patience = 10000
let worker, broken = false, leaving = false, last = 0

function handBack() {
  for (const {page, done} of waiting.values()) done(page)
}
function give(up) {
  if (broken) return
  broken = true
  console.warn('Rounds are saved without packing. ' + up)
  worker?.terminate()
  handBack()
}
globalThis.addEventListener?.('pagehide', () => { leaving = true; handBack() })
globalThis.addEventListener?.('pageshow', () => { leaving = false })

function start() {
  worker = new Worker(new URL('./pack-worker.js?v=60', import.meta.url), {type: 'module', name: 'Southpaw saving'})
  worker.onmessage = ({data: {id, packed, problem}}) => {
    if (problem) return give(problem)
    const row = waiting.get(id)
    row?.done({events: row.page.events, packed})
  }
  worker.onerror = e => { e.preventDefault?.(); give(e.message || 'No worker.') }
}

export function packPage(page) {
  if (leaving || broken || !globalThis.Worker || !globalThis.CompressionStream) return Promise.resolve(page)
  if (!worker) start()
  return new Promise(resolve => {
    const id = ++last, {events, ...rest} = page
    const timer = setTimeout(() => give('No answer.'), patience)
    waiting.set(id, {page, done: stored => { clearTimeout(timer); waiting.delete(id); resolve(stored) }})
    worker.postMessage({id, rest})
  })
}
