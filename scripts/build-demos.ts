import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const output = join(root, 'public', 'demos')

function build(name: string, flags: string[], artifact: string, file: string) {
  const project = join(root, 'examples', name)
  const result = spawnSync('bun', [join(root, 'bin', 'tailwindrs.ts'), 'build', project, '--release', ...flags], { stdio: 'inherit' })
  if (result.status !== 0) {
    process.stderr.write('The demos need two extra targets: rustup target add wasm32-unknown-unknown i686-unknown-linux-gnu\n')
    process.exit(1)
  }
  copyFileSync(join(project, 'target', 'tailwindrs', 'target', artifact), join(output, file))
  process.stdout.write(`${file}: ${Math.round(statSync(join(output, file)).size / 1024)} KB\n`)
}

mkdirSync(output, { recursive: true })
build('divgeon', ['--wasm'], join('wasm32-unknown-unknown', 'release', 'divgeon.wasm'), 'divgeon.wasm')
build('tailwindos', [], join('i686-unknown-linux-gnu', 'release', 'tailwindos'), 'tailwindos.bin')
