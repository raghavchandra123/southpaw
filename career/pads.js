// Judge one-twos by the two camera samples, even if one classification
// took an extra frame. Keyboard rounds and discontinuities use ring time.
export function punchGap(first, second) {
  const elapsed = second.at - first.at
  const measured = second.measuredAt - first.measuredAt
  return Number.isFinite(first.measuredAt) && Number.isFinite(second.measuredAt) &&
    measured > 0 && Math.abs(measured - elapsed) <= 350 ? measured : elapsed
}

export function padGoal(kind, seconds) {
  if (!['pads', 'pair', 'ladder'].includes(kind)) return null
  const needed = kind !== 'ladder' && seconds >= 90 ? 2 : 1
  const minimum = kind === 'pair' ? 65 : 55
  return {high: 0, low: 0, needed, minimum, rate: 0, qualified: false}
}

export function padInstructions(kind, seconds) {
  const pad = padGoal(kind, seconds)
  if (!pad) return ''
  const marks = pad.needed === 2 ? 'two high and two lower hits' : 'a high and a lower hit'
  return 'Include ' + marks + (kind === 'pair' ? ' in your pairs' : '') + '. Aim for ' + pad.minimum + '% clean.'
}

export function padProgress(pad) {
  if (pad.qualified) return 'Target made'
  const {high, low, needed, rate, minimum} = pad
  return 'High ' + Math.min(high, needed) + '/' + needed + '  ·  Low ' +
    Math.min(low, needed) + '/' + needed + '  ·  Clean ' + rate + '% (need ' + minimum + '%)'
}

export function outstanding(pad) {
  if (!pad || pad.qualified) return ''
  if (pad.high < pad.needed) return 'High pad · aim up'
  if (pad.low < pad.needed) return 'Lower pad · aim down'
  return 'Need ' + pad.minimum + '% clean'
}

// A pad crossing a zone boundary cannot turn two identical punches into
// a change of level. Only linked shots supply marks in a combination drill.
export function updatePads(round, shot, previous, credited) {
  const pad = round.pad
  if (!pad) return
  pad.rate = Math.floor(100 * round.padCount / Math.max(1, round.thrown))
  if (credited) {
    for (const hit of round.kind === 'pads' ? [shot] : [previous, shot]) {
      if (hit.zone === 'head' && hit.aim.y < .25) pad.high++
      if (hit.zone !== 'head' && hit.aim.y > .75) pad.low++
    }
  }
  if (pad.qualified || round.progression < round.goal || pad.rate < pad.minimum ||
    pad.high < pad.needed || pad.low < pad.needed) return false
  // Once earned, the target holds, so the rest of the round can be
  // used to try a more ambitious combination without losing progress.
  pad.qualified = true
  return true
}
