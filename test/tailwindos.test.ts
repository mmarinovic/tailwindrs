import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const vendor = join(root, 'public', 'v86')
const target = 'i686-unknown-linux-gnu'
const sysroot = spawnSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8' }).stdout?.trim() ?? ''
const canBuild = sysroot !== '' && existsSync(join(sysroot, 'lib', 'rustlib', target))

interface Machine {
  add_listener(event: string, listener: (byte: number) => void): void
  keyboard_send_scancodes(codes: number[]): void
  serial_send_bytes(port: number, bytes: Uint8Array): void
  destroy(): Promise<void>
}

const buffer = (file: string) => {
  const data = readFileSync(file)
  return { buffer: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) }
}
const keys: Record<string, number> = Object.fromEntries(
  (['1234567890-=', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'] as const).flatMap((row, index) => [...row].map((character, column) => [character, [2, 16, 30, 44][index] + column])),
)
keys[' '] = 57

describe.skipIf(!canBuild)('TailwindOS', () => {
  test('boots on an emulated PC, obeys classes and crashes on request', async () => {
    const build = spawnSync('bun', [join(root, 'bin', 'tailwindrs.ts'), 'build', join(root, 'examples', 'tailwindos'), '--release'], { encoding: 'utf8' })
    expect(build.stderr).toContain('Finished release build')

    const kernel = join(root, 'examples', 'tailwindos', 'target', 'tailwindrs', 'target', target, 'release', 'tailwindos')
    expect(readFileSync(kernel).includes(root)).toBe(false)

    const { V86 } = (await import(join(vendor, 'libv86.mjs'))) as { V86: new (options: object) => Machine }
    const machine = new V86({
      wasm_path: join(vendor, 'v86.wasm'),
      memory_size: 128 * 1024 * 1024,
      vga_memory_size: 8 * 1024 * 1024,
      bios: buffer(join(vendor, 'seabios.bin')),
      vga_bios: buffer(join(vendor, 'vgabios.bin')),
      multiboot: buffer(kernel),
      autostart: true,
    })
    let log = ''
    machine.add_listener('serial0-output-byte', (byte) => (log += String.fromCharCode(byte)))
    const until = async (text: string) => {
      for (let i = 0; i < 300 && !log.includes(text); i++) await Bun.sleep(50)
      expect(log).toContain(text)
    }
    const type = async (command: string) => {
      for (const code of [...[...command].map((character) => keys[character]), 28]) {
        machine.keyboard_send_scancodes([code, code | 0x80])
        await Bun.sleep(10)
      }
    }

    await until('desktop mounted')
    await type('center')
    await until('$ center')
    expect(log).not.toContain('divgeon')
    await type('open divgeon')
    await until('opened divgeon')
    for (const pressed of [1, 0]) {
      machine.serial_send_bytes(0, new Uint8Array([0x80 | pressed, 140 >> 7, 140 & 127, 488 >> 7, 488 & 127]))
      await Bun.sleep(80)
    }
    await type('hidden')
    await until('closed divgeon')
    await type('crash')
    await until('You asked for it.')
    await machine.destroy()
  }, 60_000)
})
