// Boxing Foley. All layers run on the same audio clock, including the bell tails.
const jitter = () => 0.95 + Math.random() * 0.10
// The drawn boot needs this long to reach him, so its thud waits for it.
const BOOT = 0.045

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

  get latency() {
    const known = x => Number.isFinite(x) ? x : null
    return {baseLatency: known(this.ctx?.baseLatency), outputLatency: known(this.ctx?.outputLatency)}
  }

  // Milliseconds from starting a sound to hearing it, as far as the browser knows.
  get delay() {
    const {baseLatency, outputLatency} = this.latency
    return 1000 * (baseLatency + outputLatency)
  }

  play(name, power = 1, wait = 0) {
    const c = this.ctx
    if (this.mode === 'mute' || c?.state !== 'running' || !this.output) return
    const now = c.currentTime + wait
    if (Math.abs(now - (this.last.get(name) ?? -1)) < 0.045) return
    this.last.set(name, now)
    const t = now + (['kick', 'kickCounter', 'kickHuge'].includes(name) ? BOOT : 0.002), sources = []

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
      sources.push(src)
    }
    const tone = (from, to, gain, duration, delay = 0, pan = 0) => {
      const src = c.createOscillator()
      sweep(src.frequency, from, to, t + delay, t + delay + duration * 0.42)
      layer(src, src, gain, duration, delay, pan, 0.002)
    }
    const swell = (from, to, gain, duration) => {
      const src = c.createOscillator()
      sweep(src.frequency, from, to, t, t + duration * 0.42)
      layer(src, src, gain, duration, 0, 0, 0.035)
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
    // Star notes share one scale, so any that overlap still agree.
    const chime = (octave, level, delay = 0) => {
      const hz = 587.33 * octave * 2 ** ([0, 2, 4, 7, 12][+name.at(-1)] / 12)
      tone(hz, hz * .999, level, .95, delay)
      tone(hz * 2.76, hz * 2.75, level * .34, .34, delay)
    }
    const thud = (pitch, level) => {
      tone(182 * pitch, 59 * pitch, .41 * level, .21)
      tone(324 * pitch, 111 * pitch, .23 * level, .105, .003)
      air(780 * pitch, 170, .72 * level, .175, .004)
    }
    // A flat leather slap, then the deep push behind it. That order is what tells
    // his own kick from a glove, and from a punch he takes.
    const sink = (pitch, level) => {
      air(1250 * pitch, 620, 2.1 * level, .075, 0, 0, .002, 1.4)
      air(560 * pitch, 400, level, .06, .004, 0, .002, 1.8)
      tone(112 * pitch, 39 * pitch, .46 * level, .36, .024)
      tone(214 * pitch, 70 * pitch, .4 * level, .22, .026)
      air(400 * pitch, 120, .6 * level, .28, .03, 0, .01)
    }
    const riposte = () => {
      air(1190, 380, .48, .33, .032)
      tone(137, 49, .35, .33, .043)
      air(1450, 2500, .16, .51, .052, .22, .084)
    }
    // A buzzing throat behind two open-mouth resonances, under a push of breath.
    const voice = (from, to, gain, duration, delay = 0) => {
      const src = c.createOscillator(), mouth = c.createGain()
      src.type = 'sawtooth'
      sweep(src.frequency, from, to, t + delay, t + delay + duration)
      for (const [hz, end, amp, q] of [[640, 430, 1, 5], [1130, 860, .5, 7], [2450, 2100, .13, 8]]) {
        const formant = c.createBiquadFilter(), level = c.createGain()
        formant.type = 'bandpass'
        formant.Q.value = q
        sweep(formant.frequency, hz, end, t + delay, t + delay + duration)
        level.gain.value = amp
        src.connect(formant)
        formant.connect(level)
        level.connect(mouth)
      }
      layer(src, mouth, gain, duration, delay, 0, .018)
      air(1500, 620, gain * .16, duration * .8, delay, 0, .02, .6)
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
      case 'tap':
        tone(268 * k, 158, .17, .08)
        air(1480 * k, 520, .4, .08, 0, 0, .006)
        break
      case 'huge':
        thud(.66 * k, 1.25)
        tone(88, 34, .74, .5, .006)
        tone(132 * k, 41, .4, .3, .012)
        air(3400 * k, 1200, .8, .075)
        air(1700, 460, 1.15, .24, .01)
        air(420, 95, .6, .42, .02, 0, .012)
        break
      // The weight of a huge hit without its strike, for a thud already heard.
      case 'deep':
        swell(88, 34, .6, .55)
        swell(132 * k, 41, .3, .34)
        break
      case 'grunt':
        voice(168 * k, 88, 1.7, .3, .08)
        break
      case 'rattle':
        for (const [hz, at] of [[2310, .05], [3420, .09], [2790, .15], [3980, .21], [2540, .31], [3260, .43]]) {
          tone(hz * k, hz * .97, .13 * (1 - at), .11, at, at > .18 ? .3 : -.3)
          air(hz * 1.3, hz, .34 * (1 - at), .06, at, at > .18 ? .3 : -.3)
        }
        break
      case 'fall':
        tone(92, 31, .8, .42, .3)
        tone(210, 74, .34, .16, .3)
        air(520, 110, .9, .3, .3)
        air(2300, 700, .24, .1, .305)
        tone(74, 33, .3, .3, .47)
        air(380, 120, .4, .2, .47)
        break
      case 'beat':
        tone(212, 148, .36, .16)
        air(900, 300, .34, .07)
        break
      case 'cheer':
        for (let i = 0; i < 34; i++) {
          const at = .12 + 1.7 * Math.random() ** 1.3
          air(1100 + 1500 * Math.random(), 800, .2 * (1 - at / 2.3), .035, at, 1.6 * Math.random() - .8)
        }
        for (const [from, to, at] of [[330, 480, .1], [262, 392, .22], [410, 350, .5]]) voice(from * k, to * k, .3, .75, at)
        break
      case 'counter':
      case 'hit':
        thud((name === 'counter' ? .84 : 1.2 - .2 * power) * k, .4 + .6 * power)
        air(3800 * k, 1690, .69 * (.4 + .6 * power), .059)
        air(1800, 730, .39 * (.4 + .6 * power), .109, .013)
        if (name === 'counter') riposte()
        break
      case 'kick':
      case 'kickCounter':
        sink((1.12 - .2 * power) * k, .45 + .55 * power)
        if (name === 'kickCounter') riposte()
        break
      case 'kickHuge':
        sink(.8 * k, 1.35)
        tone(71, 29, .8, .62, .03)
        air(2100 * k, 700, .75, .1)
        air(300, 80, .8, .5, .04, 0, .015)
        break
      case 'kickSwing':
        air(980 * k, 210, .62, .27, 0, 0, .06, .7)
        break
      case 'kickCall':
        for (const [lag, level] of [[0, .8], [.17, 1.1]]) {
          tone(166, 74, .3 * level, .15, lag)
          tone(318, 150, .13 * level, .08, lag)
          air(720, 260, .4 * level, .08, lag)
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
      case 'gasp':
        tone(210, 96, .2, .24, 0)
        air(520, 1500, .75, .3, .02, 0, .02, 1.6)
        air(1700, 640, .6, .46, .36, 0, .1, 1.4)
        air(560, 1300, .42, .26, .88, 0, .05, 1.6)
        air(1500, 600, .34, .42, 1.17, 0, .1, 1.4)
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
      case 'star0': case 'star1': case 'star2': case 'star3': case 'star4':
        air(1500, 320, .5, .06)
        tone(148, 62, .34, .12)
        chime(1, .13, .045)
        break
      case 'spark0': case 'spark1': case 'spark2': case 'spark3': case 'spark4':
        chime(2, .055)
        air(5200, 7400, .12, .22, .01, 0, .03)
        break
      case 'near0': case 'near1': case 'near2': case 'near3':
        chime(.5, .042)
        break
      case 'clap':
        for (const lag of [0, .19]) {
          air(2500 * k, 1150, .85, .055, lag)
          tone(1130 * k, 760, .24, .06, lag)
        }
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
    return {stop: () => {
      if (this.last.get(name) === now) this.last.delete(name)
      for (const source of sources) {
        try { source.stop() } catch {}
        this.active.delete(source)
      }
    }}
  }
}
