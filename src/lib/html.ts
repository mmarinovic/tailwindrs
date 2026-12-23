import { CompileError } from './errors'
import { closingBrace, skipBracket } from './scan'

export interface Attribute {
  name: string
  value?: string
  offset: number
}

export interface ElementNode {
  kind: 'element'
  tag: string
  offset: number
  classValue: string
  classOffset: number
  attributes: Attribute[]
  children: Node[]
}

export interface TextNode {
  kind: 'text'
  text: string
  offset: number
}

export type Node = ElementNode | TextNode

export const voidTags = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr', 'area', 'base', 'col', 'embed', 'source', 'track'])
const nameChar = /[A-Za-z0-9_:.-]/

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (whole, name: string) => {
    if (name.startsWith('#x')) return String.fromCodePoint(parseInt(name.slice(2), 16))
    if (name.startsWith('#')) return String.fromCodePoint(parseInt(name.slice(1), 10))
    return entities[name] ?? whole
  })
}

// The children of an `html` element are a real page: text and attributes are kept, and braces hold expressions.
function opensPage(classValue: string): boolean {
  let names = ''
  let i = 0
  while (i < classValue.length) {
    const end = classValue[i] === '[' ? skipBracket(classValue, i) : -1
    if (end < 0) names += classValue[i++]
    else i = end
  }
  return /(?:^|\s|[^:]:)html(?:-|\s|$)/.test(names)
}

function skipBraces(source: string, start: number): number {
  if (source.startsWith('{{', start)) return start + 2
  const end = closingBrace(source, start)
  if (end < 0) throw new CompileError('unclosed `{`', start, 1, 'braces hold an expression; write `{{` for a brace')
  return end + 1
}

function readAttributeValue(source: string, start: number, page: boolean): number {
  const quote = source[start]
  let i = start + 1
  while (i < source.length) {
    const c = source[i]
    if (page && c === '{') {
      i = skipBraces(source, i)
      continue
    }
    if (page && c === '[') {
      i++
      continue
    }
    if (c === '[') {
      const end = skipBracket(source, i)
      if (end < 0) throw new CompileError('unclosed `[` in attribute value', i, 1, 'every arbitrary value needs its closing `]`')
      i = end
      continue
    }
    if (c === quote) return i
    i++
  }
  throw new CompileError('unclosed attribute value', start, 1)
}

export function parseHtml(source: string): Node[] {
  const root: ElementNode = { kind: 'element', tag: '#root', offset: 0, classValue: '', classOffset: 0, attributes: [], children: [] }
  const stack: ElementNode[] = [root]
  const pages = new Set<ElementNode>()
  let i = 0

  const pushText = (from: number, to: number) => {
    const parent = stack[stack.length - 1]
    const text = source.slice(from, to)
    if (to > from) parent.children.push({ kind: 'text', text: pages.has(parent) ? text : decodeEntities(text), offset: from })
  }

  const nextTag = (from: number, page: boolean): number => {
    if (!page) return source.indexOf('<', from)
    let j = from
    while (j < source.length && source[j] !== '<') j = source[j] === '{' ? skipBraces(source, j) : j + 1
    return j < source.length ? j : -1
  }

  while (i < source.length) {
    const page = pages.has(stack[stack.length - 1])
    const next = nextTag(i, page)
    if (next < 0) {
      pushText(i, source.length)
      break
    }
    pushText(i, next)
    i = next

    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      if (end < 0) throw new CompileError('unclosed comment', i, 4)
      i = end + 3
      continue
    }

    if (source.startsWith('<!', i)) {
      const end = source.indexOf('>', i)
      if (end < 0) throw new CompileError('unclosed declaration', i, 2)
      if (page) pushText(i, end + 1)
      i = end + 1
      continue
    }

    if (source.startsWith('</', i)) {
      let j = i + 2
      while (j < source.length && nameChar.test(source[j])) j++
      const tag = source.slice(i + 2, j).toLowerCase()
      while (j < source.length && /\s/.test(source[j])) j++
      if (source[j] !== '>') throw new CompileError('malformed closing tag', i, j - i + 1)
      const open = stack[stack.length - 1]
      if (open === root) throw new CompileError(`closing tag \`</${tag}>\` has no opening tag`, i, j - i + 1)
      if (open.tag !== tag) {
        throw new CompileError(`expected \`</${open.tag}>\`, found \`</${tag}>\``, i, j - i + 1, `the \`<${open.tag}>\` opened at offset ${open.offset} is still open`)
      }
      stack.pop()
      i = j + 1
      continue
    }

    if (!/[A-Za-z]/.test(source[i + 1] ?? '')) {
      throw new CompileError('stray `<`', i, 1, 'write `&lt;` in text, or put the expression inside a `[...]` value')
    }

    let j = i + 1
    while (j < source.length && nameChar.test(source[j])) j++
    const element: ElementNode = { kind: 'element', tag: source.slice(i + 1, j).toLowerCase(), offset: i, classValue: '', classOffset: 0, attributes: [], children: [] }
    const real = page && element.tag !== 'template'
    let selfClosing = false
    let seenClass = false

    for (;;) {
      while (j < source.length && /\s/.test(source[j])) j++
      if (j >= source.length) throw new CompileError(`unclosed tag \`<${element.tag}\``, i, j - i)
      if (source[j] === '>') {
        j++
        break
      }
      if (source.startsWith('/>', j)) {
        selfClosing = true
        j += 2
        break
      }
      const nameStart = j
      while (j < source.length && nameChar.test(source[j])) j++
      if (j === nameStart) throw new CompileError('unexpected character in tag', j, 1)
      const name = source.slice(nameStart, j).toLowerCase()
      while (j < source.length && /\s/.test(source[j])) j++
      let value: string | undefined
      let valueOffset = j
      if (source[j] === '=') {
        j++
        while (j < source.length && /\s/.test(source[j])) j++
        if (source[j] === '"' || source[j] === "'") {
          const end = readAttributeValue(source, j, real)
          valueOffset = j + 1
          value = source.slice(j + 1, end)
          j = end + 1
        } else {
          valueOffset = j
          while (j < source.length && !/[\s>]/.test(source[j]) && !source.startsWith('/>', j)) j = real && source[j] === '{' ? skipBraces(source, j) : j + 1
          value = source.slice(valueOffset, j)
        }
      }
      if (real) element.attributes.push({ name, value, offset: value === undefined ? nameStart : valueOffset })
      if (name === 'class' || name === 'classname') {
        if (seenClass) throw new CompileError('duplicate `class` attribute', nameStart, name.length, 'put every utility in one `class`')
        seenClass = true
        element.classValue = value ?? ''
        element.classOffset = valueOffset
      }
    }

    stack[stack.length - 1].children.push(element)
    if (!selfClosing && !voidTags.has(element.tag)) {
      if (page || opensPage(element.classValue)) pages.add(element)
      stack.push(element)
    }
    i = j
  }

  if (stack.length > 1) {
    const open = stack[stack.length - 1]
    throw new CompileError(`\`<${open.tag}>\` is never closed`, open.offset, open.tag.length + 1)
  }
  return root.children
}
