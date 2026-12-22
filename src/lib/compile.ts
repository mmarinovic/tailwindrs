import { parseUtility, tokenizeClass, closest, type Segment, type Utility, type UtilityName } from './classes'
import { CompileError, lineStarts, positionAt } from './errors'
import { parseHtml, type ElementNode, type Node } from './html'
import { abilityList, displayText, expression, isStringLiteral, literalType, rustType } from './values'

export interface CompileResult {
  rust: string
  sourceLines: number[]
}

export interface CompileOptions {
  requireMain?: boolean
}

type Kind = 'item' | 'statement' | 'modifier' | 'arm' | 'member'
type Scope = 'file' | 'mod' | 'impl' | 'trait'

const kinds: Record<UtilityName, Kind> = {
  app: 'item',
  function: 'item',
  test: 'item',
  import: 'item',
  const: 'item',
  global: 'item',
  alias: 'item',
  crate: 'item',
  extern: 'item',
  interface: 'item',
  asm: 'item',
  object: 'item',
  options: 'item',
  methods: 'item',
  module: 'item',
  has: 'member',
  option: 'member',
  state: 'statement',
  set: 'statement',
  run: 'statement',
  if: 'statement',
  'else-if': 'statement',
  else: 'statement',
  while: 'statement',
  each: 'statement',
  repeat: 'statement',
  forever: 'statement',
  switch: 'statement',
  group: 'statement',
  break: 'statement',
  continue: 'statement',
  return: 'statement',
  text: 'statement',
  inline: 'statement',
  warn: 'statement',
  case: 'arm',
  default: 'arm',
  prop: 'modifier',
  reads: 'modifier',
  changes: 'modifier',
  returns: 'modifier',
  type: 'modifier',
  export: 'modifier',
  expose: 'modifier',
  changeable: 'modifier',
  can: 'modifier',
  attr: 'modifier',
}

const arity: Record<UtilityName, [number, number]> = {
  app: [0, 0],
  function: [1, 1],
  test: [1, 1],
  import: [1, 1],
  const: [2, 2],
  global: [2, 2],
  alias: [2, 2],
  crate: [1, 1],
  extern: [1, 1],
  interface: [1, 1],
  asm: [1, 1],
  object: [1, 1],
  options: [1, 1],
  methods: [1, 1],
  module: [1, 1],
  has: [2, 2],
  option: [1, 1],
  state: [2, 2],
  set: [2, 2],
  run: [1, 1],
  if: [1, 1],
  'else-if': [1, 1],
  else: [0, 0],
  while: [1, 1],
  each: [2, 2],
  repeat: [1, 1],
  forever: [0, 0],
  switch: [1, 1],
  group: [0, 0],
  break: [0, 1],
  continue: [0, 0],
  return: [0, 1],
  text: [0, 1],
  inline: [1, 1],
  warn: [0, 1],
  case: [1, 1],
  default: [0, 0],
  prop: [1, 2],
  reads: [1, 2],
  changes: [1, 2],
  returns: [1, 1],
  type: [1, 1],
  export: [0, 0],
  expose: [0, 0],
  changeable: [0, 0],
  can: [1, 1],
  attr: [1, 1],
}

const shapes: Partial<Record<UtilityName, string>> = {
  function: 'function-{name}',
  test: 'test-{name}',
  import: 'import-[path]',
  const: 'const-{name}-{value}',
  state: 'state-{name}-{value}',
  global: 'global-{NAME}-{value}',
  alias: 'alias-{Name}-{type}',
  has: 'has-{name}-{type}',
  set: 'set-{name}-{value}',
  run: 'run-[expression]',
  each: 'each-{item}-[list]',
  repeat: 'repeat-{times}',
  prop: 'prop-{name}-{type}',
  reads: 'reads-{name}-{type}',
  changes: 'changes-{name}-{type}',
  case: 'case-{pattern}',
  text: 'text-[what to show]',
  inline: 'inline-[what to show]',
  warn: 'warn-[what to show]',
}

const modifiersFor: Partial<Record<UtilityName, UtilityName[]>> = {
  app: ['returns', 'attr'],
  function: ['prop', 'reads', 'changes', 'returns', 'export', 'attr', 'expose'],
  test: ['attr'],
  import: ['export'],
  const: ['type', 'export', 'attr'],
  state: ['type'],
  global: ['type', 'export', 'changeable', 'attr'],
  alias: ['export'],
  object: ['export', 'can', 'attr'],
  options: ['export', 'can', 'attr'],
  methods: ['attr'],
  interface: ['export', 'attr'],
  module: ['export', 'attr'],
  has: ['export'],
}

const containers = new Set<UtilityName>(['if', 'else-if', 'else', 'while', 'each', 'repeat', 'forever', 'switch', 'group'])

const spacious = new Set<UtilityName>(['app', 'function', 'test', 'object', 'options', 'methods', 'interface'])

const parameters = new Set<UtilityName>(['prop', 'reads', 'changes'])

const osVariants = ['linux', 'macos', 'windows', 'ios', 'android', 'freebsd'] as const

const variantTable: Record<string, string> = {
  debug: 'debug_assertions',
  dark: 'debug_assertions',
  release: 'not(debug_assertions)',
  light: 'not(debug_assertions)',
  test: 'test',
  unix: 'unix',
  wasm: 'target_arch = "wasm32"',
  sm: 'target_pointer_width = "16"',
  md: 'target_pointer_width = "32"',
  lg: 'target_pointer_width = "64"',
  ...Object.fromEntries(osVariants.map((os) => [os, `target_os = "${os}"`])),
}

export const variantNames = Object.keys(variantTable)

const receiver = /^(?:&(?:'[a-z_]+ )?)?(?:mut )?self$/
const identifier = /^(?:r#)?[A-Za-z_][A-Za-z0-9_]*$/

interface Statement {
  element: ElementNode
  primary: Utility
  modifiers: Utility[]
}

class Emitter {
  readonly lines: string[] = []
  readonly sourceLines: number[] = []
  private depth = 0

  constructor(private readonly starts: number[]) {}

  line(text: string, offset: number) {
    const first = offset < 0 ? 0 : positionAt(this.starts, offset).line
    text.split('\n').forEach((part, index) => {
      this.lines.push(index === 0 ? `${'    '.repeat(this.depth)}${part}` : part)
      this.sourceLines.push(first && first + index)
    })
  }

  blank() {
    this.lines.push('')
    this.sourceLines.push(0)
  }

  indent() {
    this.depth++
  }

  dedent() {
    this.depth--
  }
}

function cfgFor(utility: Utility): string | undefined {
  if (utility.variants.length === 0) return undefined
  const predicates = utility.variants.map((variant) => {
    if (variant.startsWith('[') && variant.endsWith(']')) {
      const inner = variant.slice(1, -1).trim()
      const feature = /^feature=(.+)$/.exec(inner)
      return feature ? `feature = "${feature[1].replace(/^"|"$/g, '')}"` : inner
    }
    const predicate = variantTable[variant]
    if (!predicate) {
      const guess = closest(variant, variantNames)
      throw new CompileError(`unknown variant \`${variant}:\``, utility.offset, variant.length + 1, guess ? `did you mean \`${guess}:\`?` : `variants are ${variantNames.join(', ')}, or \`[feature=name]:\``)
    }
    return predicate
  })
  return predicates.length === 1 ? predicates[0] : `all(${predicates.join(', ')})`
}

function readStatement(element: ElementNode): Statement | null {
  const tokens = tokenizeClass(element.classValue, element.classOffset)
  if (tokens.length === 0) return null
  const utilities = tokens.map(parseUtility)
  const primaries = utilities.filter((utility) => kinds[utility.name] !== 'modifier')
  if (primaries.length === 0) {
    const first = utilities[0]
    throw new CompileError(`\`${first.name}\` modifies a statement, but this element has none`, first.offset, first.raw.length, `add the statement it belongs to, such as \`${parameters.has(first.name) || first.name === 'returns' ? 'function-name' : 'const-name-value'}\``)
  }
  if (primaries.length > 1) {
    const [a, b] = primaries
    throw new CompileError(`\`${a.raw}\` and \`${b.raw}\` apply the same property`, b.offset, b.raw.length, 'one statement per element, as with one `display` per element; wrap the second in its own `<div>`')
  }
  const primary = primaries[0]
  const modifiers = utilities.filter((utility) => utility !== primary)
  const allowed = modifiersFor[primary.name] ?? []
  for (const modifier of modifiers) {
    if (!allowed.includes(modifier.name)) {
      throw new CompileError(`\`${modifier.name}\` has no effect on \`${primary.name}\``, modifier.offset, modifier.raw.length, allowed.length ? `\`${primary.name}\` accepts ${allowed.map((name) => `\`${name}\``).join(', ')}` : `\`${primary.name}\` takes no modifiers`)
    }
    if (modifier.variants.length || modifier.important) {
      throw new CompileError('variants and `!` go on the statement, not its modifiers', modifier.offset, modifier.raw.length, `move them onto \`${primary.name}\``)
    }
  }
  for (const utility of utilities) {
    const [min, max] = arity[utility.name]
    if (utility.args.length < min || utility.args.length > max) {
      const shape = shapes[utility.name]
      const expected = min === max ? `${min}` : `${min} or ${max}`
      throw new CompileError(`\`${utility.name}\` takes ${expected} value${max === 1 ? '' : 's'}, found ${utility.args.length}`, utility.offset, utility.raw.length, shape ? `the shape is \`${shape}\`; wrap anything with \`-\` or spaces in \`[...]\`` : undefined)
    }
  }
  return { element, primary, modifiers }
}

function ident(segment: Segment, what: string): string {
  if (!identifier.test(segment.text)) {
    throw new CompileError(`expected ${what}, found \`${segment.text}\``, segment.offset, segment.text.length + (segment.bracketed ? 2 : 0))
  }
  return segment.text
}

function value(segment: Segment): string {
  const text = segment.text.trim()
  if (!text) throw new CompileError('empty value', segment.offset, 2)
  return text
}

function code(segment: Segment): string {
  return expression(value(segment))
}

function typeOf(segment: Segment): string {
  return rustType(value(segment))
}

function parameter(modifier: Utility): string {
  const [name, type] = modifier.args
  const borrow = modifier.name === 'reads' ? '&' : modifier.name === 'changes' ? '&mut ' : ''
  if (!type) {
    if (name.text === 'this') return `${borrow}self`
    if (modifier.name === 'prop' && receiver.test(name.text)) return name.text
    throw new CompileError(`\`${modifier.raw}\` needs a type`, modifier.offset, modifier.raw.length, `the shape is \`${modifier.name}-{name}-{type}\`; only \`${modifier.name}-this\` goes without one`)
  }
  const label = name.bracketed ? value(name) : ident(name, 'a prop name')
  const written = value(type)
  if (written === 'text' && modifier.name !== 'changes') return `${label}: &str`
  if (written.endsWith('[]') && modifier.name === 'reads') return `${label}: &[${rustType(written.slice(0, -2))}]`
  return `${label}: ${borrow}${rustType(written)}`
}

function typedValue(segment: Segment, type: string | undefined): string {
  const text = value(segment)
  return type === 'String' && isStringLiteral(text) ? `String::from(${text})` : expression(text)
}

function listOf(segment: Segment): string {
  const range = /^([^"'`[\],]+?) to ([^"'`[\],]+)$/.exec(value(segment))
  return range ? `${expression(range[1])}..=${expression(range[2])}` : code(segment)
}

function significant(nodes: Node[]): Node[] {
  return nodes.filter((node) => node.kind === 'element' || node.text.trim() !== '')
}

function flatten(nodes: Node[]): Node[] {
  const out: Node[] = []
  for (const node of nodes) {
    if (node.kind === 'element' && node.classValue.trim() === '') out.push(...flatten(node.children))
    else out.push(node)
  }
  return out
}

function commentLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

export function compile(source: string, { requireMain = true }: CompileOptions = {}): CompileResult {
  const starts = lineStarts(source)
  const out = new Emitter(starts)
  const nodes = significant(flatten(parseHtml(source)))
  let sawMain = false
  let noMain = false
  let returned: string | undefined

  const emitComments = (node: Node) => {
    if (node.kind !== 'text') return
    const lines = commentLines(node.text)
    let cursor = node.offset
    for (const line of lines) {
      const at = source.indexOf(line, cursor)
      out.line(`// ${line}`, at)
      cursor = at + line.length
    }
  }

  const header = (statement: Statement) => {
    const cfg = cfgFor(statement.primary)
    if (cfg) out.line(`#[cfg(${cfg})]`, statement.primary.offset)
  }

  const requireLeaf = (statement: Statement) => {
    const inner = significant(flatten(statement.element.children)).find((node) => node.kind === 'element')
    if (inner) {
      throw new CompileError(`\`${statement.primary.name}\` cannot contain elements`, inner.offset, 1, 'only app, function, test, object, options, methods, interface, module, if, else, while, each, repeat, forever, switch, case, default and group have bodies')
    }
  }

  const body = (statement: Statement) => {
    out.indent()
    emitBlock(statement.element.children)
    out.dedent()
  }

  const emitBlock = (block: Node[]) => {
    const list = significant(flatten(block))
    for (let index = 0; index < list.length; index++) {
      const node = list[index]
      if (node.kind === 'text') {
        emitComments(node)
        continue
      }
      const statement = readStatement(node)
      if (!statement) continue
      const { primary } = statement
      const kind = kinds[primary.name]
      if (kind === 'item' && primary.name !== 'const') {
        throw new CompileError(`\`${primary.name}\` belongs at the top level`, primary.offset, primary.raw.length, 'move it out of this body')
      }
      if (kind === 'member') {
        throw new CompileError(`\`${primary.name}\` belongs in ${primary.name === 'has' ? 'an `object`' : 'an `options`'}`, primary.offset, primary.raw.length)
      }
      if (kind === 'arm') {
        throw new CompileError(`\`${primary.name}\` must be a direct child of \`switch\``, primary.offset, primary.raw.length)
      }
      if (primary.name === 'else' || primary.name === 'else-if') {
        throw new CompileError(`\`${primary.name}\` must follow an \`if\` or \`else-if\` sibling`, primary.offset, primary.raw.length)
      }
      if (primary.name === 'if') {
        let end = index
        const chain: Statement[] = [statement]
        while (end + 1 < list.length) {
          const next = list[end + 1]
          if (next.kind !== 'element') break
          const follower = readStatement(next)
          if (!follower || (follower.primary.name !== 'else' && follower.primary.name !== 'else-if')) break
          if (follower.primary.variants.length || follower.primary.important) {
            throw new CompileError('variants and `!` on an `else` would split the chain', follower.primary.offset, follower.primary.raw.length, 'put them on the `if`; they apply to the whole chain')
          }
          if (chain[chain.length - 1].primary.name === 'else') {
            throw new CompileError('nothing can follow `else`', follower.primary.offset, follower.primary.raw.length)
          }
          chain.push(follower)
          end++
        }
        emitIf(chain)
        index = end
        continue
      }
      emitStatement(statement)
    }
  }

  const open = (statement: Statement, line: () => void) => {
    header(statement)
    if (statement.primary.important) {
      out.line('unsafe {', statement.primary.offset)
      out.indent()
    }
    line()
    if (statement.primary.important) {
      out.dedent()
      out.line('}', -1)
    }
  }

  const emitIf = (chain: Statement[]) => {
    const first = chain[0]
    open(first, () => {
      chain.forEach((link, position) => {
        const { primary } = link
        const condition = primary.args[0] ? code(primary.args[0]) : ''
        const opener =
          primary.name === 'if' ? `if ${condition} {` : primary.name === 'else-if' ? `} else if ${condition} {` : '} else {'
        out.line(opener, primary.offset)
        body(link)
        if (position === chain.length - 1) out.line('}', -1)
      })
    })
  }

  const emitStatement = (statement: Statement) => {
    const { primary, modifiers } = statement
    const [a, b] = primary.args

    if (!containers.has(primary.name)) requireLeaf(statement)

    if (primary.name === 'const' || primary.name === 'state') {
      const misplaced = modifiers.find((modifier) => modifier.name !== 'type')
      if (misplaced) throw new CompileError(`\`${misplaced.name}\` has no effect inside a function`, misplaced.offset, misplaced.raw.length)
      header(statement)
      const [type] = modifiers.map((modifier) => typeOf(modifier.args[0]))
      const result = typedValue(b, type)
      out.line(`let ${primary.name === 'state' ? 'mut ' : ''}${a.bracketed ? value(a) : ident(a, 'a name')}${type ? `: ${type}` : ''} = ${primary.important ? `unsafe { ${result} }` : result};`, primary.offset)
      return
    }

    const simple = (): string | undefined => {
      switch (primary.name) {
        case 'set':
          return `${code(a)} = ${code(b)};`
        case 'run':
          return `${code(a)};`
        case 'break':
          return a ? `break ${code(a)};` : 'break;'
        case 'continue':
          return 'continue;'
        case 'return':
          return a ? `return ${typedValue(a, returned)};` : 'return;'
        case 'text':
          return a ? `println!(${displayText(a.text)});` : 'println!();'
        case 'inline':
          return `print!(${displayText(a.text)});`
        case 'warn':
          return a ? `eprintln!(${displayText(a.text)});` : 'eprintln!();'
        default:
          return undefined
      }
    }

    const line = simple()
    if (line !== undefined) {
      open(statement, () => out.line(line, primary.offset))
      return
    }

    const block = (opener: string) => {
      open(statement, () => {
        out.line(opener, primary.offset)
        body(statement)
        out.line('}', -1)
      })
    }

    switch (primary.name) {
      case 'while':
        return block(`while ${code(a)} {`)
      case 'each':
        return block(`for ${value(a)} in ${listOf(b)} {`)
      case 'repeat':
        return block(`for _ in 0..${code(a)} {`)
      case 'forever':
        return block('loop {')
      case 'group':
        return block('{')
      case 'switch':
        return open(statement, () => {
          out.line(`match ${code(a)} {`, primary.offset)
          out.indent()
          for (const node of significant(flatten(statement.element.children))) {
            if (node.kind === 'text') {
              emitComments(node)
              continue
            }
            const arm = readStatement(node)
            if (!arm) continue
            if (kinds[arm.primary.name] !== 'arm') {
              throw new CompileError('a `switch` may only contain `case` and `default` elements', arm.primary.offset, arm.primary.raw.length, 'wrap the statement in a `case-[pattern]` element')
            }
            if (arm.primary.variants.length || arm.primary.important) {
              throw new CompileError(`variants and \`!\` are not supported on \`${arm.primary.name}\``, arm.primary.offset, arm.primary.raw.length)
            }
            out.line(`${arm.primary.name === 'default' ? '_' : code(arm.primary.args[0])} => {`, arm.primary.offset)
            body(arm)
            out.line('}', -1)
          }
          out.dedent()
          out.line('}', -1)
        })
      default:
        throw new CompileError(`\`${primary.name}\` is not valid here`, primary.offset, primary.raw.length)
    }
  }

  const emitMembers = (statement: Statement, member: 'has' | 'option') => {
    out.indent()
    for (const node of significant(flatten(statement.element.children))) {
      if (node.kind === 'text') {
        emitComments(node)
        continue
      }
      const entry = readStatement(node)
      if (!entry) continue
      const { primary, modifiers } = entry
      if (primary.name !== member) {
        throw new CompileError(`an \`${statement.primary.name}\` may only contain \`${member}\` elements`, primary.offset, primary.raw.length)
      }
      if (primary.important) throw new CompileError(`\`!\` has no meaning on \`${member}\``, primary.offset, primary.raw.length)
      requireLeaf(entry)
      header(entry)
      const visibility = modifiers.length ? 'pub ' : ''
      out.line(member === 'has' ? `${visibility}${ident(primary.args[0], 'a property name')}: ${typeOf(primary.args[1])},` : `${rustType(value(primary.args[0]))},`, primary.offset)
    }
    out.dedent()
  }

  const emitItem = (statement: Statement, scope: Scope) => {
    const { primary, modifiers } = statement
    const has = (name: UtilityName) => modifiers.some((modifier) => modifier.name === name)
    const values = (name: UtilityName) => modifiers.filter((modifier) => modifier.name === name).map((modifier) => value(modifier.args[0]))
    const [a, b] = primary.args
    const visibility = has('export') || has('expose') ? 'pub ' : ''

    if (primary.important && !['function', 'methods', 'interface'].includes(primary.name)) {
      throw new CompileError(`\`!\` has no meaning on \`${primary.name}\``, primary.offset, primary.raw.length)
    }
    if (primary.name === 'crate') {
      if (scope !== 'file') throw new CompileError('`crate` belongs at the top of the file', primary.offset, primary.raw.length)
      requireLeaf(statement)
      const cfg = cfgFor(primary)
      if (value(a) === 'no_main') noMain = true
      out.line(cfg ? `#![cfg_attr(${cfg}, ${value(a)})]` : `#![${value(a)}]`, primary.offset)
      return
    }
    if ((scope === 'impl' || scope === 'trait') && primary.name !== 'function' && primary.name !== 'const') {
      throw new CompileError(`${scope === 'impl' ? '`methods`' : 'an `interface`'} may only contain \`function\` and \`const\` elements`, primary.offset, primary.raw.length)
    }

    header(statement)
    for (const ability of values('can')) out.line(`#[derive(${abilityList(ability)})]`, primary.offset)
    for (const attribute of values('attr')) out.line(`#[${attribute}]`, primary.offset)
    if (primary.name === 'test') out.line('#[test]', primary.offset)
    if (has('expose')) out.line('#[unsafe(no_mangle)]', primary.offset)

    const braces = (opener: string, inside: () => void) => {
      out.line(`${opener} {`, primary.offset)
      inside()
      out.line('}', -1)
    }

    switch (primary.name) {
      case 'extern':
        requireLeaf(statement)
        out.line(`extern crate ${ident(a, 'a crate name')};`, primary.offset)
        return
      case 'asm':
        requireLeaf(statement)
        out.line(`core::arch::global_asm!(${value(a)});`, primary.offset)
        return
      case 'import':
        requireLeaf(statement)
        out.line(`${visibility}use ${value(a)};`, primary.offset)
        return
      case 'alias':
        requireLeaf(statement)
        out.line(`${visibility}type ${value(a)} = ${typeOf(b)};`, primary.offset)
        return
      case 'const':
      case 'global': {
        requireLeaf(statement)
        const [written] = values('type')
        const type = written === 'text' ? '&str' : written ? rustType(written) : literalType(value(b))
        if (!type) throw new CompileError(`this \`${primary.name}\` needs a \`type-{type}\``, primary.offset, primary.raw.length, 'only plain numbers, text and booleans go without one; for example `type-number`')
        out.line(`${visibility}${primary.name === 'const' ? 'const' : 'static'} ${has('changeable') ? 'mut ' : ''}${ident(a, 'a name')}: ${type} = ${code(b)};`, primary.offset)
        return
      }
      case 'object':
        braces(`${visibility}struct ${value(a)}`, () => emitMembers(statement, 'has'))
        return
      case 'options':
        braces(`${visibility}enum ${value(a)}`, () => emitMembers(statement, 'option'))
        return
      case 'methods':
      case 'interface': {
        const inner = primary.name === 'methods' ? 'impl' : 'trait'
        braces(`${visibility}${primary.important ? 'unsafe ' : ''}${inner} ${value(a)}`, () => {
          out.indent()
          emitItems(statement.element.children, inner)
          out.dedent()
        })
        return
      }
      case 'module': {
        const name = ident(a, 'a module name')
        if (significant(flatten(statement.element.children)).length === 0) {
          out.line(`${visibility}mod ${name};`, primary.offset)
          return
        }
        braces(`${visibility}mod ${name}`, () => {
          out.indent()
          emitItems(statement.element.children, 'mod')
          out.dedent()
        })
        return
      }
      default: {
        if (primary.name === 'app') {
          if (scope !== 'file') throw new CompileError('`app` belongs at the top of the file', primary.offset, primary.raw.length)
          sawMain = true
        }
        const name = primary.name === 'app' ? 'main' : ident(a, 'a function name')
        const returns = modifiers.filter((modifier) => modifier.name === 'returns')
        if (returns.length > 1) throw new CompileError('a function has one return type', returns[1].offset, returns[1].raw.length)
        returned = returns[0] && typeOf(returns[0].args[0])
        const props = modifiers.filter((modifier) => parameters.has(modifier.name)).map(parameter)
        const signature = `${visibility}${primary.important ? 'unsafe ' : ''}${has('expose') ? 'extern "C" ' : ''}fn ${name}(${props.join(', ')})${returned ? ` -> ${returned}` : ''}`
        if (scope === 'trait' && significant(flatten(statement.element.children)).length === 0) out.line(`${signature};`, primary.offset)
        else braces(signature, () => body(statement))
      }
    }
  }

  const emitItems = (items: Node[], scope: Scope) => {
    let previous: UtilityName | undefined
    for (const node of significant(flatten(items))) {
      if (node.kind === 'text') {
        emitComments(node)
        continue
      }
      const statement = readStatement(node)
      if (!statement) continue
      const { primary } = statement
      const kind = kinds[primary.name]
      if (kind === 'member') {
        throw new CompileError(`\`${primary.name}\` belongs in ${primary.name === 'has' ? 'an `object`' : 'an `options`'}`, primary.offset, primary.raw.length)
      }
      if (kind !== 'item') {
        throw new CompileError(`\`${primary.name}\` must be inside a function`, primary.offset, primary.raw.length, 'wrap it in `<div class="app">`')
      }
      if (previous && spacious.has(primary.name)) out.blank()
      previous = primary.name
      emitItem(statement, scope)
    }
  }

  emitItems(nodes, 'file')

  if (requireMain && !sawMain && !noMain) {
    throw new CompileError('no `app` found', 0, 1, 'every program starts in `<div class="app">`')
  }

  return { rust: `${out.lines.join('\n')}\n`, sourceLines: out.sourceLines }
}

export function remapDiagnostics(output: string, sourceLines: number[], file: string, generated = 'main.rs'): string {
  const name = generated.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`(-->\\s+)((?:target/[^\\s:]*/|src/)?${name}):(\\d+):(\\d+)`, 'g')
  return output.replace(pattern, (whole, arrow: string, rustFile: string, line: string, column: string) => {
    const original = sourceLines[Number(line) - 1]
    return original ? `${arrow}${file}:${original} (${rustFile}:${line}:${column})` : whole
  })
}
