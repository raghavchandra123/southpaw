// Boxing Foley. All layers run on the same audio clock, including the bell tails.
const jitter = () => 0.95 + Math.random() * 0.10

export class CornerAudio {
  constructor() {
    this.mode = 'voice'
    this.active = new Set()
    this.last = new Map()
    this.speaking = null
  }

  // Called in the Start button's gesture. Never hold up a round on audio failure.
  async unlock() {
    if (this.mode === 'voice') this._voice() // Start enumeration on Chromium.
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Audio) return false
        const c = this.ctx = new Audio({latencyHint:'interactive'})
        const noise = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
        const samples = noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1
        // A bounded transfer curve keeps simultaneous impacts under control without lookahead.
        const output = this.output = c.createWaveShaper()
        output.curve = Float32Array.from({length:2049}, (_, i) =>
          0.75 * Math.tanh(1.2 * (i / 1024 - 1)))
        output.connect(c.destination)
      }
      if (this.ctx.state !== 'running') await this.ctx.resume()
      return this.ctx.state === 'running'
    } catch {
      return false
    }
  }

  setMode(mode) {
    if (!['voice', 'fx', 'mute'].includes(mode)) return
    this.mode = mode
    if (mode === 'mute') this.stop()
    else if (mode === 'fx') this._cancelSpeech()
  }

  _voice() {
    try {
      if (!globalThis.SpeechSynthesisUtterance) return null
      const voices = globalThis.speechSynthesis.getVoices().filter(v =>
        v.localService === true && /^en(?:[-_]|$)/i.test(v.lang))
      return voices.find(v => v.default) || voices[0] || null
    } catch {
      return null
    }
  }

  get voiceAvailable() { return !!this._voice() }

  _cancelSpeech() {
    if (!this.speaking) return
    this.speaking = null
    try { globalThis.speechSynthesis.cancel() } catch {}
  }

  say(text) {
    if (this.mode !== 'voice' || !text?.trim()) return
    this._cancelSpeech()
    const voice = this._voice()
    if (!voice) return // No implicit default, which could be a remote voice.
    try {
      const u = new globalThis.SpeechSynthesisUtterance(text.trim().slice(0, 80))
      u.voice = voice
      u.lang = voice.lang
      u.rate = 1.16
      u.pitch = 0.96
      u.volume = 0.88
      u.onend = u.onerror = () => { if (this.speaking === u) this.speaking = null }
      this.speaking = u
      globalThis.speechSynthesis.speak(u)
    } catch { this.speaking = null }
  }

  stop() {
    this._cancelSpeech()
    this.last.clear()
    for (const source of this.active) {
      try { source.stop() } catch {}
    }
    this.active.clear()
  }

  play(name) {
    const c = this.ctx
    if (this.mode === 'mute' || c?.state !== 'running' || !this.output) return
    const now = c.currentTime
    if (now - (this.last.get(name) ?? -1) < 0.045) return
    this.last.set(name, now)
    const t = now + 0.002

    function sweep(param, from, to, start, end) {
      param.setValueAtTime(from, start)
      param.exponentialRampToValueAtTime(to, end)
    }
    const layer = (src, node, gain, duration, delay, pan, rise, offset = 0) => {
      const start = t + delay
      const env = c.createGain()
      env.gain.setValueAtTime(0, start)
      env.gain.linearRampToValueAtTime(gain, start + rise)
      env.gain.exponentialRampToValueAtTime(gain * 0.001, start + duration)
      node.connect(env)
      if (pan && c.createStereoPanner) {
        const panner = c.createStereoPanner()
        panner.pan.value = pan
        env.connect(panner)
        panner.connect(this.output)
      } else env.connect(this.output)
      src.onended = () => this.active.delete(src)
      if (offset) src.start(start, offset)
      else src.start(start)
      src.stop(start + duration + 0.005)
      this.active.add(src)
    }
    const tone = (from, to, gain, duration, delay = 0, pan = 0) => {
      const src = c.createOscillator()
      sweep(src.frequency, from, to, t + delay, t + delay + duration * 0.42)
      layer(src, src, gain, duration, delay, pan, 0.002)
    }
    const air = (from, to, gain, duration, delay = 0, pan = 0, rise = 0.002, q = 0.85) => {
      const src = c.createBufferSource()
      src.buffer = this.noise
      const filter = c.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = q
      sweep(filter.frequency, from, to, t + delay, t + delay + duration * 0.75)
      src.connect(filter)
      layer(src, filter, gain, duration, delay, pan, rise, Math.random() * 0.4)
    }
    const bell = (delay, level = 1) => {
      air(3400, 1200, 0.34 * level, 0.05, delay)
      // Inharmonic ringing and a close split mode mimic a struck steel shell.
      for (const [hz, amp, tail] of [[689,.125,1.24], [693,.05,.86], [1239,.085,.72],
        [2075,.055,.49], [3147,.038,.29], [4560,.021,.14]]) {
        tone(hz, hz - 1, amp * level, tail, delay)
      }
    }
    const thud = (pitch, level) => {
      tone(182 * pitch, 59 * pitch, .41 * level, .21)
      tone(324 * pitch, 111 * pitch, .23 * level, .105, .003)
      air(780 * pitch, 170, .72 * level, .175, .004)
    }
    const k = jitter()
    switch (name) {
      case 'bell': bell(0); break
      case 'count':
        tone(808, 775, .15, .102)
        air(3100, 1100, .22, .044)
        break
      case 'left':
      case 'right': {
        const side = name === 'left' ? -.67 : .67
        air(1850, 560, .33, .14, 0, side, .015)
        tone(side < 0 ? 545 : 420, 250, .15, .099, .006, side)
        break
      }
      case 'duck':
        air(2300, 340, .35, .23, 0, -.28, .033)
        tone(590, 138, .18, .22)
        break
      case 'guard':
        for (const lag of [0, .083]) {
          tone(295, 160, .16, .097, lag, lag ? .36 : -.36)
          air(900, 530, .39, .07, lag)
        }
        break
      case 'swing':
        air(1600 * k, 290, .56, .18, 0, 0, .044)
        air(3900, 1100, .19, .12, .012, 0, .032)
        break
      case 'counter':
      case 'hit':
        thud(name === 'counter' ? .84 * k : k, 1)
        air(3800 * k, 1690, .69, .059)
        air(1800, 730, .39, .109, .013)
        if (name === 'counter') {
          air(1190, 380, .48, .33, .032)
          tone(137, 49, .35, .33, .043)
          air(1450, 2500, .16, .51, .052, .22, .084)
        }
        break
      case 'block':
        thud(1.39 * k, .64)
        air(1380, 570, .6, .115)
        air(610, 470, .45, .125, .042)
        break
      case 'dodge':
        air(730, 2940, .36, .19, 0, -.72, .06)
        air(2440, 340, .47, .27, .045, .72, .042)
        break
      case 'hurt':
        thud(.73 * k, 1.1)
        air(2300, 260, .56, .185)
        tone(103, 43, .38, .47, .037)
        tone(1950, 1800, .032, .41, .017)
        break
      case 'miss':
        air(1320, 420, .25, .19, 0, 0, .023)
        tone(204, 115, .12, .17)
        break
      case 'streak':
        air(730, 1560, .24, .51, 0, -.45, .075)
        air(1370, 870, .2, .55, .027, .45, .091)
        tone(1360, 1610, .065, .21)
        break
      case 'win':
        bell(0, .9)
        bell(.255, .87)
        bell(.49, .8)
        air(830, 1350, .34, 1.49, .06, -.58, .31)
        air(1520, 950, .29, 1.54, .11, .58, .35)
        break
      case 'lose':
        bell(0, .74)
        air(1230, 200, .25, 1.13, .03, 0, .17)
        tone(130, 46, .21, .86, .09)
        break
      case 'click':
        tone(620, 391, .105, .062)
        air(3400, 1830, .18, .034)
        break
    }
  }
}
