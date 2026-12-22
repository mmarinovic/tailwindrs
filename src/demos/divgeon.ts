const WIDTH = 320
const HEIGHT = 200
const STEP = 1000 / 60
const FORWARD = 1
const BACK = 2
const FIRE = 64
const DEAD_ZONE = 0.25

const bestKey = 'divgeon-best'
const status = { title: 0, playing: 1, dead: 2 }
const events = { shoot: 1, hit: 2, closed: 4, hurt: 8, pickup: 16, dead: 128, wave: 512 }
const bindings: Record<string, number> = {
  KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, ArrowLeft: 4, KeyQ: 4, ArrowRight: 8, KeyE: 8, KeyA: 16, KeyD: 32, Space: FIRE, Enter: FIRE,
}

interface Exports {
  memory: WebAssembly.Memory
  tick(keys: number, turn: number): void
  tick_bot(): void
  draw(): number
  take_events(): number
  unclosed(): number
  restart(seed: number, best: number): void
  status(): number
  score(): number
  wave(): number
  theme(): number
}

export type LogKind = 'plain' | 'good' | 'warn' | 'error'

export interface DivgeonCallbacks {
  onLog(text: string, kind: LogKind): void
  onTheme(theme: number): void
  onBest(best: number): void
  onBot(on: boolean): void
}

function readBest() {
  try {
    return Number(localStorage.getItem(bestKey)) || 0
  } catch {
    return 0
  }
}

function saveBest(best: number) {
  try {
    localStorage.setItem(bestKey, String(best))
  } catch {
    return
  }
}

export class Divgeon {
  private keys = 0
  private tapped = 0
  private turn = 0
  private steering = 0
  private bot = false
  private audio: AudioContext | null = null
  private lastTheme = -1
  private best = readBest()
  private finished = 0
  private owed = 0
  private previous = 0
  private frame = 0
  private visible = true
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly context: CanvasRenderingContext2D
  private readonly listeners = new AbortController()
  private readonly observer = new IntersectionObserver(([entry]) => (this.visible = entry.isIntersecting))
  sound = true

  static async load(canvas: HTMLCanvasElement, callbacks: DivgeonCallbacks, stopped: () => boolean) {
    const response = await fetch('/demos/divgeon.wasm')
    if (!response.ok) throw new Error(`the game answered ${response.status}`)
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer())
    return stopped() ? null : new Divgeon(instance.exports as unknown as Exports, canvas, callbacks)
  }

  private constructor(
    private readonly game: Exports,
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: DivgeonCallbacks,
  ) {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('this browser has no 2D canvas')
    this.context = context
    callbacks.onBest(this.best)
    this.listen()
    this.observer.observe(canvas)
    this.step()
    this.draw()
    this.frame = requestAnimationFrame((now) => {
      this.previous = now
      this.loop(now)
    })
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.listeners.abort()
    void this.audio?.close()
  }

  move(x: number, y: number) {
    this.release(FORWARD | BACK)
    if (Math.abs(y) > DEAD_ZONE) this.hold(y < 0 ? FORWARD : BACK)
    if (Math.abs(x) > DEAD_ZONE) this.takeOver()
    this.steering = Math.abs(x) > DEAD_ZONE ? (x - Math.sign(x) * DEAD_ZONE) * 0.055 : 0
  }

  fire(down: boolean) {
    if (down) this.hold(FIRE)
    else this.release(FIRE)
  }

  aim(pixels: number) {
    this.turn += pixels * 0.008
  }

  private hold(key: number) {
    this.takeOver()
    this.keys |= key
    this.tapped |= key
  }

  private release(key: number) {
    this.keys &= ~key
  }

  setBot(on: boolean) {
    this.wakeAudio()
    this.bot = on
    this.keys = 0
    this.callbacks.onBot(on)
  }

  restart() {
    this.wakeAudio()
    this.begin()
    this.canvas.focus({ preventScroll: true })
  }

  private begin() {
    this.game.restart(Math.floor(Math.random() * 2 ** 31), this.best)
    this.callbacks.onLog('Mounted <Divgeon />', 'plain')
  }

  private takeOver() {
    if (this.bot) this.setBot(false)
    this.wakeAudio()
  }

  private wakeAudio() {
    this.audio ??= new AudioContext()
    void this.audio.resume()
  }

  private beep(from: number, to: number, seconds: number, type: OscillatorType = 'square', volume = 0.05) {
    if (!this.sound || !this.audio) return
    const oscillator = this.audio.createOscillator()
    const gain = this.audio.createGain()
    const now = this.audio.currentTime
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, now)
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds)
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
    oscillator.connect(gain).connect(this.audio.destination)
    oscillator.start(now)
    oscillator.stop(now + seconds)
  }

  private hear(happened: number) {
    const left = this.game.unclosed()
    const { onLog } = this.callbacks
    if (happened & events.shoot) this.beep(900, 220, 0.09)
    if (happened & events.hit) this.beep(240, 160, 0.06, 'sawtooth')
    if (happened & events.closed) {
      this.beep(500, 60, 0.3, 'sawtooth', 0.08)
      onLog(`</div> closed. ${left} still open.`, 'good')
    }
    if (happened & events.hurt) {
      this.beep(130, 50, 0.2, 'sawtooth', 0.09)
      onLog('Warning: a div is touching you', 'warn')
    }
    if (happened & events.pickup) this.beep(520, 1040, 0.16, 'triangle', 0.09)
    if (happened & events.wave) {
      this.beep(330, 990, 0.5, 'triangle', 0.09)
      onLog(`Wave ${this.game.wave()}: loading more elements`, 'plain')
    }
    if (happened & events.dead) {
      this.beep(300, 30, 0.9, 'sawtooth', 0.09)
      onLog(`Uncaught UnclosedTagError: ${left} never closed. Score: ${this.game.score()}`, 'error')
    }
  }

  private step() {
    const now = this.game.status()
    if (now === status.title && (this.bot || (this.keys | this.tapped) & FIRE)) this.begin()
    else if (this.bot && now === status.playing) this.game.tick_bot()
    else if (this.bot && ++this.finished > 150) this.begin()
    else this.game.tick(this.keys | this.tapped, this.turn + this.steering)
    this.tapped = 0
    this.turn = 0
    this.hear(this.game.take_events())
    if (this.game.status() === status.playing) this.finished = 0
    if (!this.bot && this.game.status() !== status.title && this.game.score() > this.best) {
      this.best = this.game.score()
      saveBest(this.best)
      this.callbacks.onBest(this.best)
    }
    const theme = this.game.theme()
    if (theme !== this.lastTheme) this.callbacks.onTheme(theme)
    this.lastTheme = theme
  }

  private draw() {
    const pixels = this.game.draw()
    this.context.putImageData(new ImageData(new Uint8ClampedArray(this.game.memory.buffer, pixels, WIDTH * HEIGHT * 4), WIDTH, HEIGHT), 0, 0)
  }

  private loop(now: number) {
    this.owed = Math.min(this.owed + now - this.previous, 100)
    this.previous = now
    if (!this.visible || (this.still && this.game.status() === status.title && !this.keys && !this.bot)) this.owed = 0
    const steps = Math.floor(this.owed / STEP)
    for (let i = 0; i < steps; i++) this.step()
    this.owed -= steps * STEP
    if (steps) this.draw()
    this.frame = requestAnimationFrame((next) => this.loop(next))
  }

  private listen() {
    const { canvas } = this
    const { signal } = this.listeners
    canvas.addEventListener('keydown', (event) => {
      const key = bindings[event.code]
      if (!key || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      this.hold(key)
    }, { signal })
    canvas.addEventListener('keyup', (event) => this.release(bindings[event.code] ?? 0), { signal })
    canvas.addEventListener('blur', () => (this.keys = 0), { signal })
    canvas.addEventListener('pointerdown', (event) => {
      canvas.focus({ preventScroll: true })
      this.hold(FIRE)
      if (event.pointerType === 'mouse') void Promise.resolve(canvas.requestPointerLock()).catch(() => undefined)
      else canvas.setPointerCapture(event.pointerId)
    }, { signal })
    canvas.addEventListener('pointermove', (event) => {
      if (document.pointerLockElement === canvas) this.turn += event.movementX * 0.003
      else if (event.pointerType !== 'mouse' && event.buttons) this.turn += event.movementX * 0.012
    }, { signal })
    for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, () => this.release(FIRE), { signal })
  }
}
