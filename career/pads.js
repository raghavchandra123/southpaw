// Judge one-twos by the two camera samples, even if one classification
// took an extra frame. Keyboard rounds and discontinuities use ring time.
export function punchGap(first, second) {
  const elapsed = second.at - first.at
  const measured = second.measuredAt - first.measuredAt
  return Number.isFinite(first.measuredAt) && Number.isFinite(second.measuredAt) &&
    measured > 0 && Math.abs(measured - elapsed) <= 350 ? measured : elapsed
}

export const pairWindow = 2000
export const paired = (first, second) => punchGap(first, second) <= pairWindow + .01

const middle = a => a.toSorted((x, y) => x - y)[Math.floor((a.length - 1) / 2)]
// Camera angle and distance shift every measured height together, so
// compare a punch with this player's own recent high ones.
export class Heights {
  constructor() { this.recent = [] }
  saw(y) { this.recent = [...this.recent, y].slice(-9) }
  lower(y) { return this.recent.length > 0 && y >= middle(this.recent) + .4 }
}

export function padGoal(kind, seconds) {
  if (!['pads', 'pair', 'ladder'].includes(kind)) return null
  const needed = kind !== 'ladder' && seconds >= 90 ? 2 : 1
  return {high: 0, low: 0, needed, minimum: 0, rate: 0, qualified: false}
}

export function padInstructions(kind, seconds) {
  const pad = padGoal(kind, seconds)
  if (!pad) return ''
  return 'Hit a high pad and a low pad' + (pad.needed === 2 ? ', twice each.' : '.')
}

// Rounds saved before the clean percentage was dropped still show it.
export function padProgress(pad) {
  if (pad.qualified) return 'Target made'
  const {high, low, needed, rate, minimum} = pad
  return 'High ' + Math.min(high, needed) + '/' + needed + '  ·  Low ' +
    Math.min(low, needed) + '/' + needed + (minimum ? '  ·  Clean ' + rate + '% (need ' + minimum + '%)' : '')
}

export function outstanding(pad) {
  if (!pad || pad.qualified) return ''
  if (pad.high < pad.needed) return 'High pad · aim up'
  if (pad.low < pad.needed) return 'Low pad · aim down'
  return pad.minimum ? 'Need ' + pad.minimum + '% clean' : ''
}

// A hit on a low pad earns the low mark when it reads lower than the high
// ones. Height is hard to see from the floor, so every third low pad hit
// that did not read lower earns it anyway.
function markPad(round, hit) {
  const {pad, heights} = round, y = hit.aim.y
  if (hit.zone === 'head') {
    heights.saw(y)
    pad.high++
    hit.mark = 'high'
    return
  }
  const seen = heights.lower(y)
  if (!seen && ++round.unsure % 3) return
  pad.low++
  hit.mark = 'low'
  hit.markBasis = seen ? 'height' : 'count'
}

export function updatePads(round, shot, landed) {
  const pad = round.pad
  if (!pad) return
  pad.rate = Math.floor(100 * round.padCount / Math.max(1, round.thrown))
  if (landed) markPad(round, shot)
  if (pad.qualified || round.progression < round.goal || pad.high < pad.needed || pad.low < pad.needed) return false
  // Once earned, the target holds, so the rest of the round can be
  // used to try a more ambitious combination without losing progress.
  pad.qualified = true
  return true
}
