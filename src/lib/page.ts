import { closest, tokenizeClass } from './classes'
import { CompileError } from './errors'
import { decodeEntities, voidTags, type ElementNode, type Node } from './html'
import { closingBrace } from './scan'
import { expression, shownValue } from './values'

// What a page is made of: HTML that goes out as it is, values that are escaped on the way, and code.
export type Piece =
  | { kind: 'raw'; text: string; offset: number }
  | { kind: 'show' | 'link'; value: string; offset: number }
  | { kind: 'flag'; name: string; value: string; offset: number }
  | { kind: 'code'; element: ElementNode }

const yesOrNo = new Set(['allowfullscreen', 'async', 'autofocus', 'autoplay', 'checked', 'controls', 'default', 'defer', 'disabled', 'formnovalidate', 'hidden', 'inert', 'loop', 'multiple', 'muted', 'novalidate', 'open', 'playsinline', 'readonly', 'required', 'reversed', 'selected'])
const addresses = new Set(['action', 'cite', 'data', 'formaction', 'href', 'poster', 'src', 'xlink:href'])
const spaced = new Set(['pre', 'textarea'])
const codeInClass = /^(?:!?(?:if|else-if|switch|case|while|repeat)-(?:\[|\w+$)|(?:each|const)-(?:\w+|\[.*\])-(?:\[|\w+$)|else$)/

type Text = Extract<Piece, { text: string }> | Extract<Piece, { kind: 'show' | 'link' }>

function split(text: string, offset: number): Text[] {
  const pieces: Text[] = []
  let raw = ''
  let from = offset
  let i = 0
  const flush = (next: number) => {
    if (raw) pieces.push({ kind: 'raw', text: raw, offset: from })
    raw = ''
    from = offset + next
  }
  while (i < text.length) {
    const pair = text.slice(i, i + 2)
    if (pair === '{{' || pair === '}}') {
      raw += pair[0]
      i += 2
    } else if (text[i] === '{') {
      const end = closingBrace(text, i)
      const inner = decodeEntities(text.slice(i + 1, end)).trim()
      if (!inner) throw new CompileError('empty braces', offset + i, end + 1 - i, 'braces show a value, as in `{name}`; write `{{` for a brace')
      flush(i)
      pieces.push({ kind: 'show', value: inner, offset: offset + i })
      i = end + 1
      from = offset + i
    } else raw += text[i++]
  }
  flush(text.length)
  return pieces.map((piece) => (piece.kind === 'show' ? { ...piece, value: shownValue(piece.value) } : piece))
}

function checkClass(element: ElementNode) {
  if (element.classValue.includes('{')) return
  for (const match of element.classValue.matchAll(/\S+/g)) {
    if (!codeInClass.test(match[0])) continue
    const [token] = tokenizeClass(element.classValue.slice(match.index), element.classOffset + match.index)
    throw new CompileError(`\`${token.text}\` is code, but this \`<${element.tag}>\` is part of the page`, token.offset, token.text.length, `inside \`html\`, code goes on a \`<template class="${token.text}">\` around it`)
  }
}

function attributePieces(element: ElementNode): Piece[] {
  return element.attributes.flatMap(({ name, value, offset }): Piece[] => {
    if (value === undefined) return [{ kind: 'raw', text: ` ${name}`, offset }]
    const pieces = split(value, offset)
    const [first] = pieces
    const shown = pieces.find((piece) => piece.kind === 'show')
    if (shown && (name.startsWith('on') || name === 'srcdoc')) {
      throw new CompileError(`\`${name}\` runs code, so it cannot hold a value`, shown.offset, 1, 'escaping does not make text safe to run; put the value in a `data-` attribute')
    }
    if (yesOrNo.has(name) && pieces.length === 1 && first.kind === 'show') {
      return [{ kind: 'flag', name, value: expression(decodeEntities(value.trim().slice(1, -1)).trim()), offset }]
    }
    if (addresses.has(name) && first?.kind === 'show') pieces[0] = { ...first, kind: 'link' }
    return [
      { kind: 'raw', text: ` ${name}="`, offset },
      ...pieces.map((piece) => (piece.kind === 'raw' ? { ...piece, text: piece.text.replaceAll('"', '&quot;') } : piece)),
      { kind: 'raw', text: '"', offset },
    ]
  })
}

export function pagePieces(nodes: Node[], keepSpace = false): Piece[] {
  return nodes.flatMap((node): Piece[] => {
    if (node.kind === 'text') {
      const pieces = split(node.text, node.offset)
      if (keepSpace) return pieces
      return pieces.map((piece) => (piece.kind === 'raw' ? { ...piece, text: piece.text.replace(/\s+/g, (space) => (space.includes('\n') ? '\n' : ' ')) } : piece))
    }
    if (node.tag === 'template') return node.classValue.trim() ? [{ kind: 'code', element: node }] : pagePieces(node.children, keepSpace)
    const { tag, offset, children } = node
    checkClass(node)
    if ((tag === 'script' || tag === 'style') && children.length) {
      throw new CompileError(`\`<${tag}>\` cannot have anything in it here`, offset, tag.length + 1, `put it in a file, and point to that with \`${tag === 'script' ? '<script src="…">' : '<link rel="stylesheet" href="…">'}\``)
    }
    const open: Piece[] = [{ kind: 'raw', text: `<${tag}`, offset }, ...attributePieces(node), { kind: 'raw', text: '>', offset }]
    if (voidTags.has(tag)) return open
    // Browsers drop the first line break in these two, so give them one to drop.
    if (spaced.has(tag)) open.push({ kind: 'raw', text: '\n', offset })
    return [...open, ...pagePieces(children, keepSpace || spaced.has(tag)), { kind: 'raw', text: `</${tag}>`, offset: -1 }]
  })
}

export interface Route {
  path: string
  parts: { name: string; dynamic: boolean }[]
}

export function readPath(path: string, offset: number, length: number): Route {
  const fail = (message: string, help: string): never => {
    throw new CompileError(message, offset, length, help)
  }
  if (!path.startsWith('/')) fail('a path starts with `/`', `did you mean \`/${path}\`?`)
  if (/[?#]/.test(path)) fail('a path stops before the `?`', 'what comes after it arrives as props, as in `get-[/search] prop-q-text`')
  if (path !== '/' && path.endsWith('/')) fail('a path does not end with `/`', `write \`${path.replace(/\/+$/, '') || '/'}\`; the server accepts both`)
  const parts = path === '/' ? [] : path.slice(1).split('/').map((part) => ({ name: part.replace(/^:/, ''), dynamic: part.startsWith(':') }))
  const seen = new Set<string>()
  for (const { name, dynamic } of parts) {
    if (!dynamic && !/^[\w.~-]+$/.test(name)) fail(`\`${name}\` cannot be part of a path`, 'use letters, digits, `-`, `_`, `.` and `~`, or `:name` for a part that changes')
    if (dynamic && !/^[a-z_]\w*$/.test(name)) fail(`\`:${name}\` is not a name`, 'as in `/posts/:id`')
    if (dynamic && seen.has(name)) fail(`\`:${name}\` is in this path twice`, 'give each one its own name')
    if (dynamic) seen.add(name)
  }
  return { path, parts }
}

export const covers = (earlier: Route, later: Route) =>
  earlier.parts.length === later.parts.length && earlier.parts.every((part, index) => part.dynamic || (!later.parts[index].dynamic && part.name === later.parts[index].name))

export const pathShape = ({ parts }: Route) => `[${parts.map(({ name, dynamic }) => (dynamic ? '_' : JSON.stringify(name))).join(', ')}]`

export const pathPattern = ({ parts }: Route) => `[${parts.map(({ name, dynamic }) => (dynamic ? name : JSON.stringify(name))).join(', ')}]`

export function missingProp(name: string, others: string[]): string {
  const guess = closest(name, others)
  return guess ? `\`prop-${guess}\` is not in the path; did you mean \`prop-${name}\`?` : `add \`prop-${name}-number\` or \`prop-${name}-text\` to the same div`
}
