import { closest, parseSegments, tokenizeClass } from './classes'
import { CompileError } from './errors'
import { parseHtml, type ElementNode } from './html'

export interface Dependency {
  name: string
  source: string
  bare: boolean
  with?: string[]
}

export interface Project {
  name: string
  version: string
  crateTypes: string[]
  dependencies: Dependency[]
  features: string[]
  target?: string
  flags: string[]
  /** A server has to survive a panic, so its release builds unwind instead of aborting. */
  unwind?: boolean
}

const settings = ['package', 'version', 'lib', 'dep', 'feature', 'target', 'flag'] as const
type Setting = (typeof settings)[number]

export const bundled = 'tailwindrs'

const packageName = /^[a-z][a-z0-9_]*$/

export const isPath = (source: string) => source.startsWith('.') || source.startsWith('/')

function readSettings(element: ElementNode) {
  return tokenizeClass(element.classValue, element.classOffset).map((token) => {
    const name = settings.find((setting) => token.text.startsWith(`${setting}-`))
    if (!name) {
      const guess = closest(token.text.split('-')[0], settings)
      throw new CompileError(`unknown setting \`${token.text}\``, token.offset, token.text.length, guess ? `did you mean \`${guess}-\`?` : `settings are ${settings.map((setting) => `\`${setting}-\``).join(', ')}`)
    }
    const from = name.length + 1
    return { name: name as Setting, token, values: parseSegments(token.text.slice(from), token.offset + from).map((segment) => segment.text) }
  })
}

export function readProject(source: string): Project {
  const project: Project = { name: '', version: '0.1.0', crateTypes: [], dependencies: [], features: [], flags: [] }
  const visit = (element: ElementNode) => {
    for (const { name, token, values } of readSettings(element)) {
      const [first, second, ...extras] = values
      const bare = extras[0] === 'bare'
      if (bare) extras.shift()
      const parts = extras[0] === 'with' && extras.length === 2 ? extras.pop() : undefined
      if (parts) extras.pop()
      const expected = name === 'dep' ? 2 : 1
      if (values.length < expected || (name === 'dep' ? extras.length > 0 : values.length > expected)) {
        throw new CompileError(`\`${name}\` takes ${expected} value${expected === 1 ? '' : 's'}, found ${values.length}`, token.offset, token.text.length, name === 'dep' ? 'the shape is `dep-{crate}-[version]`, with `-bare` to leave out its default features and `-with-[a, b]` to add some' : undefined)
      }
      if (name === 'package') {
        if (!packageName.test(first)) throw new CompileError(`\`${first}\` is not a package name`, token.offset, token.text.length, 'use lowercase letters, digits and `_`')
        project.name = first
      } else if (name === 'version') project.version = first
      else if (name === 'lib') project.crateTypes.push(first)
      else if (name === 'feature') project.features.push(first)
      else if (name === 'target') project.target = first
      else if (name === 'flag') project.flags.push(first)
      else {
        project.dependencies.push({ name: first, source: second, bare, ...(parts && { with: parts.split(',').map((part) => part.trim()) }) })
        if (second === bundled) project.unwind = true
      }
    }
    for (const child of element.children) if (child.kind === 'element') visit(child)
  }
  for (const node of parseHtml(source)) if (node.kind === 'element') visit(node)
  if (!project.name) throw new CompileError('no `package-{name}` found', 0, 1, 'a project needs `<div class="package-name"></div>`')
  return project
}

export function cargoManifest(project: Project): string {
  const lines = ['[package]', `name = ${JSON.stringify(project.name)}`, `version = ${JSON.stringify(project.version)}`, 'edition = "2024"', '']
  if (project.crateTypes.length) lines.push('[lib]', `crate-type = ${JSON.stringify(project.crateTypes)}`, '')
  if (project.dependencies.length) {
    const entry = ({ name, source, bare, with: parts }: Dependency) => `${JSON.stringify(name)} = { ${isPath(source) ? 'path' : 'version'} = ${JSON.stringify(source)}${bare ? ', default-features = false' : ''}${parts ? `, features = ${JSON.stringify(parts)}` : ''} }`
    lines.push('[dependencies]', ...project.dependencies.map(entry), '')
  }
  if (project.features.length) lines.push('[features]', `default = ${JSON.stringify(project.features)}`, ...project.features.map((feature) => `${feature} = []`), '')
  if (project.target) lines.push('[profile.dev]', 'panic = "abort"', '')
  lines.push('[profile.release]', 'lto = true', 'codegen-units = 1', ...(project.unwind ? [] : ['panic = "abort"']), 'strip = true', '', '[workspace]', '')
  return lines.join('\n')
}
