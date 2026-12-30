// Keep review and archive reads bounded to one pose page. Retain only
// the event view needed by shotsIn or the outgoing JSON byte slices.
export function visitPages(store, range, take) {
  const cursor = store.openCursor(range)
  cursor.onsuccess = () => {
    if (!cursor.result) return
    try {
      take(cursor.result.value)
      cursor.result.continue()
    } catch { store.transaction.abort() }
  }
}

export function eventPages(store,range) {
  const list = []
  visitPages(store,range,page=>{if(page.events?.length)list.push({events:page.events})})
  return () => list
}

export function jsonWriter(meta, videos, fullJournal) {
  const groups = {frames:[],events:[],journal:[]}
  let clean, count = 0
  return {
    add(page) {
      count++
      clean = page.landed
      for (const key in groups) {
        const rows = key === 'journal' ? fullJournal(page) : page[key]
        if (!rows.length) continue
        const slice = JSON.stringify(rows).slice(1,-1)
        groups[key].push(new Blob([groups[key].length ? ',' : '', slice]))
      }
    },
    finish() {
      if (!count) return null
      const summary = clean ? {...meta.summary,clean} : meta.summary
      const parts = [JSON.stringify({...meta,summary,clips:videos}).slice(0,-1)]
      for (const key in groups) parts.push(',"'+key+'":[',...groups[key],']')
      parts.push('}')
      return new Blob(parts,{type:'application/json'})
    }
  }
}
