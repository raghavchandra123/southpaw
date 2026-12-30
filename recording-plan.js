// Video cleanup is a per-workout action. Interrupted writes, partial clips,
// untracked clips and all other sessions are kept, including in a second tab.
export const sessionOf = r => r.settings?.format === 'career' && r.settings.careerId
  ? r.settings.careerId + ':' + r.settings.session : ''
export const videoBytes = rows => rows.reduce((n,r) => n + r.clips.reduce((s,c) => s + (c.bytes || 0),0),0)

export function videoPlan(rows) {
  const session = rows.length && sessionOf(rows[0])
  if (!session || !rows.every(r => sessionOf(r) === session) ||
      new Set(rows.map(r => r.id)).size !== rows.length) throw Error('Choose one workout')
  const eligible = rows.filter(r => r.id && !r.videoOnly && r.finishedAt && r.clips.length &&
    r.clips.every(c => c.complete && c.roundId === r.id && c.clipId && c.chunks > 0 && c.bytes > 0))
  const count = eligible.reduce((n, r) => n + r.clips.length, 0)
  const kept = rows.reduce((n, r) => n + r.clips.length, 0) - count
  return {eligible, count, kept, bytes: videoBytes(eligible)}
}

export function unchanged(row, stored, clips) {
  if (!stored || row.id !== stored.id || !row.finishedAt || stored.finishedAt !== row.finishedAt ||
      stored.startedAt !== row.startedAt || stored.frameCount !== row.frameCount ||
      sessionOf(stored) !== sessionOf(row) || row.settings.round !== stored.settings.round ||
      clips.length !== row.clips.length) return false
  return row.clips.every(expected => {
    const c = clips.find(v => v.clipId === expected.clipId)
    return c && c.complete && c.roundId === row.id && c.bytes === expected.bytes &&
      c.chunks === expected.chunks && c.startedAt === expected.startedAt && c.stoppedMs === expected.stoppedMs
  })
}
