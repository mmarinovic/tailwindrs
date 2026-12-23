import { CompileError } from './errors'
import { decodeEntities } from './html'
import { skipBracket } from './scan'

export interface ClassToken {
  text: string
  offset: number
}

export interface Segment {
  text: string
  bracketed: boolean
  offset: number
}

export interface Utility {
  raw: string
  offset: number
  variants: string[]
  important: boolean
  name: UtilityName
  args: Segment[]
}

export const utilityNames = [
  'changeable',
  'interface',
  'continue',
  'function',
  'changes',
  'default',
  'else-if',
  'forever',
  'methods',
  'options',
  'returns',
  'export',
  'expose',
  'extern',
  'global',
  'import',
  'inline',
  'module',
  'object',
  'option',
  'repeat',
  'return',
  'server',
  'switch',
  'alias',
  'break',
  'catch',
  'const',
  'crate',
  'group',
  'reads',
  'state',
  'while',
  'attr',
  'case',
  'each',
  'else',
  'host',
  'html',
  'port',
  'post',
  'prop',
  'test',
  'text',
  'type',
  'warn',
  'app',
  'asm',
  'can',
  'get',
  'has',
  'run',
  'set',
  'if',
] as const

export type UtilityName = (typeof utilityNames)[number]

const rustWords: Record<string, string> = {
  fn: '`function-{name}`, or `app` for the main one',
  arg: '`prop-{name}-{type}`',
  ret: '`returns-{type}`',
  let: '`const-{name}-{value}`, or `state-{name}-{value}` if it changes',
  mut: '`state-{name}-{value}`',
  static: '`global-{NAME}-{value}`',
  struct: '`object-{Name}`',
  field: '`has-{name}-{type}`',
  enum: '`options-{Name}`',
  impl: '`methods-{Name}`',
  trait: '`interface-{Name}`',
  derive: '`can-{ability}`',
  mod: '`module-{name}`',
  use: '`import-[path]`',
  pub: '`export`',
  match: '`switch-{value}`',
  for: '`each-{item}-[list]`',
  loop: '`forever`',
  block: '`group`',
  do: '`run-[expression]`',
  println: '`text-[…]`',
  print: '`inline-[…]`',
  eprintln: '`warn-[…]`',
}

export function tokenizeClass(value: string, offset: number): ClassToken[] {
  const tokens: ClassToken[] = []
  let i = 0
  while (i < value.length) {
    while (i < value.length && /\s/.test(value[i])) i++
    if (i >= value.length) break
    const start = i
    while (i < value.length && !/\s/.test(value[i])) {
      if (value[i] === '[') {
        const end = skipBracket(value, i)
        if (end < 0) throw new CompileError('unclosed `[`', offset + i, 1, 'every arbitrary value needs its closing `]`')
        i = end
      } else i++
    }
    tokens.push({ text: value.slice(start, i), offset: offset + start })
  }
  return tokens
}

function splitVariants(token: ClassToken): { variants: Segment[]; rest: Segment } {
  const parts: Segment[] = []
  let start = 0
  let i = 0
  const text = token.text
  while (i < text.length) {
    if (text[i] === '[') {
      const end = skipBracket(text, i)
      i = end < 0 ? text.length : end
      continue
    }
    if (text[i] === ':' && text[i + 1] !== ':') {
      parts.push({ text: text.slice(start, i), bracketed: false, offset: token.offset + start })
      start = i + 1
    } else if (text[i] === ':') {
      i++
    }
    i++
  }
  parts.push({ text: text.slice(start), bracketed: false, offset: token.offset + start })
  const rest = parts.pop() as Segment
  return { variants: parts, rest }
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = current
    }
  }
  return row[b.length]
}

export function closest(word: string, candidates: readonly string[]): string | undefined {
  let best: string | undefined
  let bestScore = Infinity
  for (const candidate of candidates) {
    const score = distance(word, candidate)
    if (score < bestScore) {
      best = candidate
      bestScore = score
    }
  }
  return bestScore <= Math.max(2, Math.floor(word.length / 3)) ? best : undefined
}

export function parseSegments(text: string, offset: number): Segment[] {
  const segments: Segment[] = []
  let i = 0
  while (i < text.length) {
    if (text[i] === '[') {
      const end = skipBracket(text, i)
      if (end < 0) throw new CompileError('unclosed `[`', offset + i, 1)
      segments.push({ text: decodeEntities(text.slice(i + 1, end - 1)), bracketed: true, offset: offset + i })
      i = end
    } else {
      let j = i
      while (j < text.length && text[j] !== '-' && text[j] !== '[') j++
      if (text[j] === '[') throw new CompileError('an arbitrary value must start its own segment', offset + j, 1, 'separate it with `-`, as in `const-x-[a + b]`')
      segments.push({ text: text.slice(i, j), bracketed: false, offset: offset + i })
      i = j
    }
    if (i < text.length) {
      if (text[i] !== '-') throw new CompileError('expected `-` between values', offset + i, 1)
      i++
      if (i === text.length) throw new CompileError('trailing `-`', offset + i - 1, 1)
    }
  }
  return segments
}

export function parseUtility(token: ClassToken): Utility {
  const { variants, rest } = splitVariants(token)
  for (const variant of variants) {
    if (variant.text === '') throw new CompileError('empty variant', variant.offset, 1)
    if (/^(?:get|post)-\//.test(variant.text)) throw new CompileError('a path with a `:` goes in brackets', token.offset, token.text.length, `as in \`${token.text.replace('-', '-[')}]\``)
  }
  let body = rest.text
  let bodyOffset = rest.offset
  const important = body.startsWith('!')
  if (important) {
    body = body.slice(1)
    bodyOffset++
  }
  if (body === '') {
    throw new CompileError(important ? '`!` on its own does nothing' : 'missing utility after the variant', token.offset, token.text.length, important ? 'prefix a utility with it, as in `!const-x-[*pointer]`' : undefined)
  }
  const name = utilityNames.find((candidate) => body === candidate || body.startsWith(`${candidate}-`))
  if (!name) {
    const head = body.split(/-(?=\[)|-/)[0]
    if (Object.hasOwn(rustWords, head)) {
      throw new CompileError(`\`${head}\` is a Rust word`, bodyOffset, body.length, `in TailwindRS it is ${rustWords[head]}`)
    }
    const guess = closest(head, utilityNames)
    const suggestion = guess ? `${guess}${body.slice(head.length)}` : undefined
    throw new CompileError(`unknown utility \`${body}\``, bodyOffset, body.length, suggestion ? `did you mean \`${suggestion}\`?` : 'see the utility reference in the README')
  }
  const tail = body.slice(name.length + 1)
  return {
    raw: token.text,
    offset: token.offset,
    variants: variants.map((variant) => variant.text),
    important,
    name,
    args: tail ? parseSegments(tail, bodyOffset + name.length + 1) : [],
  }
}
