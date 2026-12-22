import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compile } from '../src/lib'

const hasRustc = spawnSync('rustc', ['--version']).status === 0
const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-'))
const examples = join(import.meta.dir, '..', 'examples')

function build(name: string, release: boolean): string {
  const { rust } = compile(readFileSync(join(examples, `${name}.html`), 'utf8'))
  const file = join(dir, `${name}.rs`)
  const binary = join(dir, `${name}-${release ? 'release' : 'debug'}`)
  writeFileSync(file, rust)
  const flags = release ? ['-C', 'opt-level=3', '-C', 'debug-assertions=off'] : []
  const rustc = spawnSync('rustc', [...flags, '--edition', '2024', '-D', 'warnings', '-o', binary, file], { encoding: 'utf8' })
  expect(rustc.stderr).toBe('')
  expect(rustc.status).toBe(0)
  return binary
}

function run(binary: string, args: string[] = []) {
  const result = spawnSync(binary, args, { encoding: 'utf8' })
  expect(result.status).toBe(0)
  return { stdout: result.stdout, stderr: result.stderr }
}

const life = [
  'generation 0', '·█··········', '··█·········', '███·········', ...Array(5).fill('············'),
  'generation 1', '············', '█·█·········', '·██·········', '·█··········', ...Array(4).fill('············'),
  'generation 2', '············', '··█·········', '█·█·········', '·██·········', ...Array(4).fill('············'),
  'generation 3', '············', '·█··········', '··██········', '·██·········', ...Array(4).fill('············'),
  '5 cells alive after 4 generations',
].join('\n') + '\n'

describe.skipIf(!hasRustc)('examples compile warning-free and run', () => {
  test('every example has a test', () => {
    const names = readdirSync(examples).filter((file) => file.endsWith('.html')).map((file) => file.slice(0, -5)).toSorted()
    expect(names).toEqual(['brainfuck', 'cart', 'fizzbuzz', 'hello', 'life', 'variants'])
  })

  test('hello', () => {
    expect(run(build('hello', false)).stdout).toBe('Hello, world!\n')
  })

  test('cart', () => {
    expect(run(build('cart', false)).stdout).toBe('Keyboard: 80 euros\nMouse: 45 euros\n2 items, 105 euros\n')
  })

  test('fizzbuzz', () => {
    expect(run(build('fizzbuzz', false)).stdout).toBe('1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz\n')
  })

  test('life: a glider moves one cell diagonally every four generations', () => {
    expect(run(build('life', false)).stdout).toBe(life)
  })

  test('brainfuck: runs programs, reads input, rejects broken code', () => {
    const debug = run(build('brainfuck', false))
    expect(debug.stdout).toBe('Hello World!\nThis is backwards!\nrejected: unmatched [ at byte 0\n')
    expect(debug.stderr).toBe('[tailwindrs] 906 instructions executed\n[tailwindrs] 113 instructions executed\n')
    const release = run(build('brainfuck', true))
    expect(release.stdout).toBe(debug.stdout)
    expect(release.stderr).toBe('')
  })

  test('variants: debug and release builds differ', () => {
    const os = process.platform === 'darwin' ? 'running on macOS\n' : process.platform === 'linux' ? 'running on Linux\n' : process.platform === 'win32' ? 'running on Windows\n' : ''
    const width = process.arch === 'arm64' || process.arch === 'x64' ? 'lg: a 64-bit target\n' : ''
    expect(run(build('variants', false)).stdout).toBe(
      `dark mode: a debug build, with assertions on\n${width}${os}${width ? 'usize is 8 bytes wide\n' : ''}read 42 through a raw pointer\n`,
    )
    expect(run(build('variants', true)).stdout).toBe(`light mode: a release build, optimised\n${width}${os}read 42 through a raw pointer\n`)
  })
})
