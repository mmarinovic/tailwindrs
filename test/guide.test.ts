import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { programHash, readProgram } from '../src/components/share'
import { files, lessons } from '../src/content/guide'
import { compile } from '../src/lib'

const hasRustc = spawnSync('rustc', ['--version']).status === 0
const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-guide-'))

describe.skipIf(!hasRustc)('the syntax guide', () => {
  test.each(lessons.map((lesson) => [lesson.id, lesson] as const))('%s runs and shows what it says', (id, lesson) => {
    const file = join(dir, `${id}.rs`)
    writeFileSync(file, compile(lesson.source).rust)
    const rustc = spawnSync('rustc', ['--edition', '2024', '-D', 'warnings', '-o', join(dir, id), file], { encoding: 'utf8' })
    expect(rustc.stderr).toBe('')
    expect(spawnSync(join(dir, id), { encoding: 'utf8' }).stdout).toBe(lesson.output)
  })

  test('the project runs, and its test passes', () => {
    const root = join(dir, 'project')
    mkdirSync(join(root, 'src'), { recursive: true })
    writeFileSync(join(root, 'tailwind.config.html'), '<div class="package-shop_demo"></div>')
    for (const part of files.split(/(?=<!-- src\/)/)) writeFileSync(join(root, /<!-- (\S+)/.exec(part)?.[1] ?? ''), part)
    const tailwindrs = (command: string) => spawnSync('bun', [join(import.meta.dir, '..', 'bin', 'tailwindrs.ts'), command, root], { encoding: 'utf8' })
    expect(tailwindrs('run').stdout).toBe('20 euros\n')
    expect(tailwindrs('test').stdout).toContain('1 passed; 0 failed')
  }, 60_000)
})

test('a program survives a link', () => {
  expect(readProgram(programHash(lessons[0].source))).toBe(lessons[0].source)
  expect(readProgram('#playground')).toBeNull()
})
