const WIDTH = 800
const HEIGHT = 500
const MEGABYTE = 1024 * 1024

interface Machine {
  add_listener(event: 'serial0-output-byte', listener: (byte: number) => void): void
  add_listener(event: 'emulator-started', listener: () => void): void
  keyboard_send_scancodes(codes: number[]): void
  serial_send_bytes(port: number, bytes: Uint8Array): void
  restart(): void
  run(): Promise<void>
  stop(): Promise<void>
  destroy(): Promise<void>
}

interface Emulator {
  V86: new (options: object) => Machine
}

const rows: [plain: string, shifted: string, first: number][] = [
  ['1234567890-=', '!@#$%^&*()_+', 2],
  ['qwertyuiop[]', 'QWERTYUIOP{}', 16],
  ["asdfghjkl;'`", 'ASDFGHJKL:"~', 30],
  ['\\zxcvbnm,./', '|ZXCVBNM<>?', 43],
  [' ', ' ', 57],
]
const typed = new Map<string, { code: number; shift: boolean }>()
for (const [plain, shifted, first] of rows) {
  for (let i = 0; i < plain.length; i++) {
    typed.set(shifted[i], { code: first + i, shift: true })
    typed.set(plain[i], { code: first + i, shift: false })
  }
}
const SHIFT = 42
const ENTER = 28
const held = [17, 30, 31, 32, SHIFT, 54, 57, 72, 75, 77, 80]
const named: Record<string, number> = {
  Enter: ENTER, Backspace: 14, Space: 57, ArrowUp: 72, ArrowLeft: 75, ArrowRight: 77, ArrowDown: 80, ShiftLeft: SHIFT, ShiftRight: 54, Minus: 12, Equal: 13,
  BracketLeft: 26, BracketRight: 27, Semicolon: 39, Quote: 40, Backquote: 41, Backslash: 43, Comma: 51, Period: 52, Slash: 53,
}
const scancode = (code: string) => named[code] ?? (/^(Key|Digit)/.test(code) ? typed.get(code.slice(-1).toLowerCase())?.code : undefined)
const scale = (offset: number, size: number, limit: number) => Math.max(0, Math.min(limit - 1, Math.round((offset / size) * limit)))
const DEAD_ZONE = 0.4
const pause = (time: number) => new Promise((resolve) => setTimeout(resolve, time))

async function load(path: string) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return { buffer: await response.arrayBuffer() }
}

export class TailwindOS {
  private readonly steering = new Set<string>()
  private ready = false
  private started = false
  private line = ''
  private typing = Promise.resolve()
  private readonly listeners = new AbortController()
  private readonly observer = new IntersectionObserver(([entry]) => {
    if (this.started) void (entry.isIntersecting ? this.machine.run() : this.machine.stop())
  })

  static async boot(screen: HTMLElement, onLine: (line: string) => void, signal: AbortSignal) {
    const path = '/v86/libv86.mjs'
    const [{ V86 }, kernel, bios, vgaBios] = await Promise.all([
      import(/* turbopackIgnore: true */ path) as Promise<Emulator>,
      load('/demos/tailwindos.bin'),
      load('/v86/seabios.bin'),
      load('/v86/vgabios.bin'),
    ])
    if (signal.aborted) return null
    const machine = new V86({
      wasm_path: '/v86/v86.wasm',
      memory_size: 128 * MEGABYTE,
      vga_memory_size: 8 * MEGABYTE,
      screen_container: screen,
      bios,
      vga_bios: vgaBios,
      multiboot: kernel,
      autostart: true,
      disable_keyboard: true,
      disable_mouse: true,
      disable_speaker: true,
    })
    return new TailwindOS(machine, screen, onLine)
  }

  private constructor(
    private readonly machine: Machine,
    private readonly screen: HTMLElement,
    private readonly onLine: (line: string) => void,
  ) {
    machine.add_listener('serial0-output-byte', (byte) => this.receive(byte))
    machine.add_listener('emulator-started', () => {
      this.started = true
      this.observer.observe(screen)
    })
    this.listen()
  }

  destroy() {
    this.ready = false
    this.listeners.abort()
    this.observer.disconnect()
    void this.machine.destroy()
  }

  restart() {
    this.ready = false
    this.machine.restart()
  }

  press(code: string, down: boolean) {
    const key = scancode(code)
    if (key && this.ready) this.send(key, down)
    return Boolean(key)
  }

  move(x: number, y: number) {
    this.hold('ArrowUp', y < -DEAD_ZONE)
    this.hold('ArrowDown', y > DEAD_ZONE)
    this.hold('ArrowLeft', x < -DEAD_ZONE)
    this.hold('ArrowRight', x > DEAD_ZONE)
  }

  private hold(code: string, down: boolean) {
    if (down === this.steering.has(code)) return
    if (down) this.steering.add(code)
    else this.steering.delete(code)
    this.press(code, down)
  }

  run(command: string) {
    this.typing = this.typing.then(() => this.type(command))
  }

  focus() {
    this.screen.focus({ preventScroll: true })
  }

  private async type(command: string) {
    if (!this.ready) return
    this.point(140, HEIGHT - 12, true)
    await pause(60)
    this.point(140, HEIGHT - 12, false)
    await pause(60)
    for (const character of command) {
      const key = typed.get(character)
      if (!this.ready || !key) continue
      if (key.shift) this.send(SHIFT, true)
      this.send(key.code, true)
      this.send(key.code, false)
      if (key.shift) this.send(SHIFT, false)
      await pause(28)
    }
    this.send(ENTER, true)
    this.send(ENTER, false)
    await pause(120)
  }

  private send(code: number, down: boolean) {
    this.machine.keyboard_send_scancodes([down ? code : code | 0x80])
  }

  private point(x: number, y: number, pressed: boolean) {
    if (this.ready) this.machine.serial_send_bytes(0, new Uint8Array([0x80 | Number(pressed), x >> 7, x & 127, y >> 7, y & 127]))
  }

  private receive(byte: number) {
    if (byte !== 10) {
      this.line += String.fromCharCode(byte)
      return
    }
    if (this.line === 'desktop mounted') this.ready = true
    if (this.line.startsWith('panic:')) this.ready = false
    this.onLine(this.line)
    this.line = ''
  }

  private track(event: PointerEvent) {
    const box = this.screen.getBoundingClientRect()
    this.point(scale(event.clientX - box.left, box.width, WIDTH), scale(event.clientY - box.top, box.height, HEIGHT), Boolean(event.buttons & 1))
  }

  private listen() {
    const { screen } = this
    screen.tabIndex = 0
    const { signal } = this.listeners
    for (const [type, down] of [['keydown', true], ['keyup', false]] as const) {
      screen.addEventListener(type, (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || !this.ready) return
        if (this.press(event.code, down)) event.preventDefault()
      }, { signal })
    }
    screen.addEventListener('blur', () => {
      if (this.ready) for (const code of held) this.send(code, false)
    }, { signal })
    screen.addEventListener('pointerdown', (event) => {
      screen.focus({ preventScroll: true })
      screen.setPointerCapture(event.pointerId)
      this.track(event)
    }, { signal })
    for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const) screen.addEventListener(type, (event) => this.track(event), { signal })
  }
}
