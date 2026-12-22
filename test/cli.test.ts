import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cli = join(import.meta.dir, '..', 'bin', 'tailwindrs.ts')
const examples = join(import.meta.dir, '..', 'examples')
const hasRustc = spawnSync('rustc', ['--version']).status === 0

function tailwindrs(args: string[], cwd = mkdtempSync(join(tmpdir(), 'tailwindrs-cli-'))) {
  const result = spawnSync('bun', [cli, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } })
  return { status: result.status, stdout: result.stdout, stderr: result.stderr }
}

describe('cli', () => {
  test('help and version', () => {
    expect(tailwindrs(['--help']).stdout).toContain('tailwindrs emit <file.html | project>')
    expect(tailwindrs(['--version']).stdout).toBe('tailwindrs 0.1.0\n')
  })

  test('emit prints Rust', () => {
    const result = tailwindrs(['emit', join(examples, 'hello.html')])
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('fn main() {\n    let name = "world";\n    println!("Hello, {name}!");\n}\n')
  })

  test('usage errors exit with 2', () => {
    expect(tailwindrs(['frobnicate', 'x.html']).status).toBe(2)
    expect(tailwindrs(['emit']).status).toBe(2)
    expect(tailwindrs(['emit', 'a.html', '--fast']).stderr).toContain('unknown option `--fast`')
  })

  test('compile errors point at the source and exit with 1', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-cli-'))
    writeFileSync(join(dir, 'bad.html'), '<div class="app">\n  <div class="txt-x"></div>\n</div>\n')
    const result = tailwindrs(['emit', 'bad.html'], dir)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('error: unknown utility `txt-x`\n --> bad.html:2:15')
    expect(result.stderr).toContain('= help: did you mean `text-x`?')
  })

  test.skipIf(!hasRustc)('rustc errors are mapped back to the html line', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-cli-'))
    writeFileSync(join(dir, 'types.html'), '<div class="app">\n\n  <div class="const-x-[1u8 + "two"]"></div>\n</div>\n')
    const result = tailwindrs(['build', 'types.html'], dir)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('--> types.html:3 (target/tailwindrs/types.rs:2:')
  })

  test.skipIf(!hasRustc)('run builds and executes, passing arguments through', () => {
    const result = tailwindrs(['run', join(examples, 'fizzbuzz.html'), '--release'])
    expect(result.status).toBe(0)
    expect(result.stdout.split('\n')[14]).toBe('FizzBuzz')
  })

  test.skipIf(!hasRustc)('new makes a project that runs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-cli-'))
    expect(tailwindrs(['new', 'my-app'], dir).status).toBe(0)
    expect(tailwindrs(['run', 'my-app'], dir).stdout).toBe('Hello from a div!\n')
    expect(tailwindrs(['new', 'my-app'], dir).stderr).toContain('`my-app` already exists')
  }, 60_000)

  test.skipIf(!hasRustc)('project errors point at the html file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-cli-'))
    tailwindrs(['new', 'app'], dir)
    writeFileSync(join(dir, 'app', 'src', 'main.html'), '<div class="app">\n\n  <div class="const-x-[1u8 + "two"]"></div>\n</div>\n')
    const result = tailwindrs(['build', 'app'], dir)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('--> app/src/main.html:3 (src/main.rs:2:')
  }, 60_000)

  test('wasm and test need a project', () => {
    expect(tailwindrs(['build', join(examples, 'hello.html'), '--wasm']).status).toBe(2)
    expect(tailwindrs(['test', join(examples, 'hello.html')]).status).toBe(2)
  })

  test.skipIf(!hasRustc)('divgeon passes its own tests, and a bot can finish it', () => {
    const tests = tailwindrs(['test', join(examples, 'divgeon')])
    expect(tests.stdout).toContain('10 passed; 0 failed')
    expect(tests.status).toBe(0)
    expect(tailwindrs(['run', join(examples, 'divgeon'), '--release', '--', '--quiet']).stdout).toMatch(/^Every div is closed\./)
  }, 120_000)
})
