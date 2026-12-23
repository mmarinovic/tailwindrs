#!/usr/bin/env bun
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { bundled, cargoManifest, compile, CompileError, formatError, isPath, readProject, remapDiagnostics } from '../src/lib'

const configName = 'tailwind.config.html'
const libraries = join(import.meta.dir, '..', 'lib')

const usage = `tailwindrs: utility classes that compile to Rust

Usage:
  tailwindrs new <name>                        start a project
  tailwindrs emit <file.html | project>        print the generated Rust
  tailwindrs build <file.html | project> [--release] [--wasm] [-o <path>]
                                               compile to a native binary
  tailwindrs run <file.html | project> [--release] [-- <args>...]
                                               compile and run
  tailwindrs test <project>                    run the project's tests

A project is a directory with a ${configName} and a src directory.

Options:
  --release    build with optimisations; debug: variants compile away
  --wasm       build a project for wasm32-unknown-unknown
  -o <path>    where to write a single file's binary (default: target/tailwindrs/<name>)
  -h, --help   show this help
  -V, --version`

const color = process.stderr.isTTY && !process.env.NO_COLOR
const red = (text: string) => (color ? `\x1b[1;31m${text}\x1b[0m` : text)
const bold = (text: string) => (color ? `\x1b[1m${text}\x1b[0m` : text)

function fail(message: string, code = 1): never {
  process.stderr.write(`${red('error')}: ${message}\n`)
  process.exit(code)
}

interface Options {
  command: string
  target: string
  release: boolean
  wasm: boolean
  output?: string
  rest: string[]
}

function parseArgs(argv: string[]): Options {
  const separator = argv.indexOf('--')
  const args = separator < 0 ? argv : argv.slice(0, separator)
  const rest = separator < 0 ? [] : argv.slice(separator + 1)
  if (args.includes('-h') || args.includes('--help') || args.length === 0) {
    process.stdout.write(`${usage}\n`)
    process.exit(0)
  }
  if (args.includes('-V') || args.includes('--version')) {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
    process.stdout.write(`tailwindrs ${pkg.version}\n`)
    process.exit(0)
  }
  const [command, ...others] = args
  if (!['new', 'emit', 'build', 'run', 'test'].includes(command)) fail(`unknown command \`${command}\`\n\n${usage}`, 2)
  let release = false
  let wasm = false
  let output: string | undefined
  const targets: string[] = []
  for (let i = 0; i < others.length; i++) {
    const arg = others[i]
    if (arg === '--release') release = true
    else if (arg === '--wasm') wasm = true
    else if (arg === '-o') {
      output = others[++i]
      if (!output) fail('`-o` needs a path', 2)
    } else if (arg.startsWith('-')) fail(`unknown option \`${arg}\``, 2)
    else targets.push(arg)
  }
  if (targets.length !== 1) fail(`expected one ${command === 'new' ? 'name' : 'source file or project'}, found ${targets.length}`, 2)
  if (wasm && command !== 'build') fail('`--wasm` only works with `build`', 2)
  return { command, target: targets[0], release, wasm, output, rest }
}

function orReport<T>(file: string, read: (source: string) => T): T {
  let source: string
  try {
    source = readFileSync(file, 'utf8')
  } catch {
    fail(`cannot read \`${file}\``)
  }
  try {
    return read(source)
  } catch (error) {
    if (error instanceof CompileError) {
      const report = formatError(error, source, file)
      process.stderr.write(`${report.replace(/^error/, red('error'))}\n\n${bold('error')}: could not compile \`${basename(file)}\`\n`)
      process.exit(1)
    }
    throw error
  }
}

function finished(options: Options, path: string) {
  process.stderr.write(`${bold('    Finished')} ${options.release ? 'release' : 'debug'} build: ${relative(process.cwd(), path)}\n`)
}

function execute(binary: string, args: string[]): never {
  process.exit(spawnSync(binary, args, { stdio: 'inherit' }).status ?? 1)
}

function createProject(name: string) {
  const root = resolve(name)
  const crate = basename(root).toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^(?=[^a-z])/, 'app_')
  if (existsSync(root)) fail(`\`${name}\` already exists`)
  mkdirSync(join(root, 'src'), { recursive: true })
  writeFileSync(join(root, configName), `<div class="package-${crate} version-[0.1.0]"></div>\n`)
  writeFileSync(join(root, 'src', 'main.html'), '<div class="app">\n  <div class="text-[Hello from a div!]"></div>\n</div>\n')
  writeFileSync(join(root, '.gitignore'), 'target\n')
  process.stderr.write(`${bold('     Created')} \`${name}\`. Try: tailwindrs run ${name}\n`)
}

function buildFile(options: Options) {
  const { target } = options
  if (options.command === 'test' || options.wasm) fail(`${options.wasm ? '`--wasm`' : '`test`'} needs a project, a directory with a ${configName}`, 2)
  const result = orReport(target, (source) => {
    const compiled = compile(source)
    if (compiled.web && options.command !== 'emit') {
      const { name, offset, length } = compiled.web
      throw new CompileError(`\`${name}\` needs the web library, and a single file has no libraries`, offset, length, `make a project with \`tailwindrs new\`, and add \`dep-web-[${bundled}]\` to its ${configName}`)
    }
    return compiled
  })
  if (options.command === 'emit') {
    process.stdout.write(result.rust)
    return
  }

  const name = basename(target, extname(target)).replace(/[^A-Za-z0-9_]/g, '_')
  const outDir = resolve('target', 'tailwindrs')
  mkdirSync(outDir, { recursive: true })
  const rustFile = relative(process.cwd(), join(outDir, `${name}.rs`))
  const binary = resolve(options.output ?? join(outDir, name))
  writeFileSync(rustFile, result.rust)

  const flags = ['--edition', '2024', '--crate-name', name, '-o', binary, rustFile]
  if (options.release) flags.unshift('-C', 'opt-level=3', '-C', 'debug-assertions=off')
  else flags.unshift('-g')
  const rustc = spawnSync('rustc', flags, { encoding: 'utf8', env: { ...process.env, CLICOLOR_FORCE: '0' } })
  if (rustc.error) fail('`rustc` was not found; install Rust from https://rustup.rs')
  const diagnostics = remapDiagnostics(rustc.stderr ?? '', result.sourceLines, target, `${name}.rs`)
  if (diagnostics.trim()) process.stderr.write(diagnostics)
  if (rustc.status !== 0) process.exit(rustc.status ?? 1)

  if (options.command === 'build') finished(options, binary)
  else execute(binary, options.rest)
}

function compileProject(root: string) {
  const project = orReport(join(root, configName), readProject)
  const sourceRoot = join(root, 'src')
  if (!existsSync(sourceRoot)) fail(`\`${root}\` has no src directory`)
  const hasWeb = project.dependencies.some(({ name }) => name === 'web')
  const everything = readdirSync(sourceRoot, { recursive: true, encoding: 'utf8' }).toSorted()
  // Stylesheets, fonts and such go next to the Rust, where `include_str!` and `include_bytes!` find them.
  const assets = everything.filter((file) => !/\.(?:html|rs)$/.test(file) && statSync(join(sourceRoot, file)).isFile())
  const files = everything
    .filter((file) => file.endsWith('.html'))
    .map((file) => {
      const source = join(sourceRoot, file)
      const compiled = orReport(source, (text) => {
        const result = compile(text, { requireMain: file === 'main.html' })
        if (result.web && !hasWeb) {
          throw new CompileError(`\`${result.web.name}\` needs the web library`, result.web.offset, result.web.length, `add \`dep-web-[${bundled}]\` to ${configName}`)
        }
        return result
      })
      return { ...compiled, source, output: `src/${file.replaceAll('\\', '/').replace(/\.html$/, '.rs')}` }
    })
  return { project, files, assets }
}

function writeCrate(root: string) {
  const { project, files, assets } = compileProject(root)
  const crate = resolve(root, 'target', 'tailwindrs')
  rmSync(join(crate, 'src'), { recursive: true, force: true })
  for (const file of files) {
    const path = join(crate, file.output)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, file.rust)
  }
  for (const asset of assets) {
    const path = join(crate, 'src', asset)
    mkdirSync(dirname(path), { recursive: true })
    copyFileSync(join(root, 'src', asset), path)
  }
  const remaps: string[] = []
  const dependencies = project.dependencies.map((dependency) => {
    const ours = dependency.source === bundled
    if (!ours && !isPath(dependency.source)) return dependency
    const path = ours ? join(libraries, dependency.name) : resolve(root, dependency.source)
    if (ours && !existsSync(path)) fail(`TailwindRS has no \`${dependency.name}\` library; it comes with ${readdirSync(libraries).map((name) => `\`${name}\``).join(', ')}`)
    if (!existsSync(join(path, configName))) return { ...dependency, source: path }
    const inner = writeCrate(path)
    remaps.push(...inner.remaps, `--remap-path-prefix=${inner.crate}=${dependency.name}`)
    return { ...dependency, source: inner.crate }
  })
  writeFileSync(join(crate, 'Cargo.toml'), cargoManifest({ ...project, dependencies }))
  return { project, files, crate, remaps }
}

function buildProject(options: Options) {
  const root = options.target
  if (options.output) fail('`-o` only works with a single file', 2)
  if (options.command === 'emit') {
    process.stdout.write(compileProject(root).files.map((file) => `// ${file.output}\n\n${file.rust}`).join('\n'))
    return
  }

  const { project, files, crate, remaps } = writeCrate(root)
  if (project.target && options.command !== 'build') fail(`\`${project.name}\` is built for ${project.target}, so it cannot ${options.command} here`, 2)
  const target = options.wasm ? 'wasm32-unknown-unknown' : project.target
  const targetDir = join(crate, 'target')
  const flags = [options.command === 'test' ? 'test' : options.wasm ? 'rustc' : 'build', '--quiet', '--target-dir', targetDir]
  if (options.release) flags.push('--release')
  if (options.wasm) flags.push('--lib', '--crate-type', 'cdylib')
  if (target) flags.push('--target', target)
  const env: NodeJS.ProcessEnv = { ...process.env, CARGO_TERM_COLOR: 'never' }
  const rustFlags = [...project.flags, ...remaps]
  if (rustFlags.length) env.CARGO_ENCODED_RUSTFLAGS = rustFlags.join('\x1f')
  const cargo = spawnSync('cargo', flags, { cwd: crate, encoding: 'utf8', stdio: ['ignore', 'inherit', 'pipe'], env })
  if (cargo.error) fail('`cargo` was not found; install Rust from https://rustup.rs')
  const diagnostics = files.reduce((text, file) => remapDiagnostics(text, file.sourceLines, file.source, file.output), cargo.stderr ?? '')
  if (diagnostics.trim()) process.stderr.write(diagnostics)
  if (cargo.status !== 0) process.exit(cargo.status ?? 1)
  if (options.command === 'test') return

  const artifact = join(targetDir, target ?? '', options.release ? 'release' : 'debug', options.wasm ? `${project.name}.wasm` : project.name)
  if (options.command === 'build') finished(options, artifact)
  else execute(artifact, options.rest)
}

const options = parseArgs(process.argv.slice(2))
if (options.command === 'new') createProject(options.target)
else if (statSync(options.target, { throwIfNoEntry: false })?.isDirectory()) buildProject(options)
else buildFile(options)
