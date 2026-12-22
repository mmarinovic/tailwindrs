import { CompileError } from './errors'
import { skipBracket } from './scan'

export interface ElementNode {
  kind: 'element'
  tag: string
  offset: number
  classValue: string
  classOffset: number
  children: Node[]
}

export interface TextNode {
  kind: 'text'
  text: string
  offset: number
}

export type Node = ElementNode | TextNode

const voidTags = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr', 'area', 'base', 'col', 'embed', 'source', 'track'])
const nameChar = /[A-Za-z0-9_:.-]/

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (whole, name: string) => {
    if (name.startsWith('#x')) return String.fromCodePoint(parseInt(name.slice(2), 16))
    if (name.startsWith('#')) return String.fromCodePoint(parseInt(name.slice(1), 10))
    return entities[name] ?? whole
  })
}

function readAttributeValue(source: string, start: number): number {
  const quote = source[start]
  let i = start + 1
  while (i < source.length) {
    const c = source[i]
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
  const root: ElementNode = { kind: 'element', tag: '#root', offset: 0, classValue: '', classOffset: 0, children: [] }
  const stack: ElementNode[] = [root]
  let i = 0

  const pushText = (from: number, to: number) => {
    if (to > from) stack[stack.length - 1].children.push({ kind: 'text', text: decodeEntities(source.slice(from, to)), offset: from })
  }

  while (i < source.length) {
    const next = source.indexOf('<', i)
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
    const element: ElementNode = { kind: 'element', tag: source.slice(i + 1, j).toLowerCase(), offset: i, classValue: '', classOffset: 0, children: [] }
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
      let value = ''
      let valueOffset = j
      if (source[j] === '=') {
        j++
        while (j < source.length && /\s/.test(source[j])) j++
        if (source[j] === '"' || source[j] === "'") {
          const end = readAttributeValue(source, j)
          valueOffset = j + 1
          value = source.slice(j + 1, end)
          j = end + 1
        } else {
          valueOffset = j
          while (j < source.length && !/[\s>]/.test(source[j]) && !source.startsWith('/>', j)) j++
          value = source.slice(valueOffset, j)
        }
      }
      if (name === 'class' || name === 'classname') {
        if (seenClass) throw new CompileError('duplicate `class` attribute', nameStart, name.length, 'put every utility in one `class`')
        seenClass = true
        element.classValue = value
        element.classOffset = valueOffset
      }
    }

    stack[stack.length - 1].children.push(element)
    if (!selfClosing && !voidTags.has(element.tag)) stack.push(element)
    i = j
  }

  if (stack.length > 1) {
    const open = stack[stack.length - 1]
    throw new CompileError(`\`<${open.tag}>\` is never closed`, open.offset, open.tag.length + 1)
  }
  return root.children
}
