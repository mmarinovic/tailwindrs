export type TokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'macro' | 'attribute' | 'type' | 'tag' | 'name' | 'utility' | 'variant' | 'value'

export interface Token {
  kind: TokenKind
  text: string
}

const rustKeywords = new Set([
  'as', 'break', 'const', 'continue', 'else', 'enum', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static', 'struct', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while',
])

const rustPattern = /(\/\/[^\n]*)|(#\[[^\]\n]*\])|("(?:\\.|[^"\\])*")|(b?'(?:\\.|[^'\\])')|(\b\d[\d_]*(?:\.\d+)?(?:[iu](?:8|16|32|64|128|size)|f32|f64)?\b)|(\b[a-z_][a-z0-9_]*!)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g

export function highlightRust(code: string): Token[] {
  const tokens: Token[] = []
  let last = 0
  for (const match of code.matchAll(rustPattern)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ kind: 'plain', text: code.slice(last, index) })
    const [text, comment, attribute, string, char, number, macro, word] = match
    let kind: TokenKind = 'plain'
    if (comment) kind = 'comment'
    else if (attribute) kind = 'attribute'
    else if (string || char) kind = 'string'
    else if (number) kind = 'number'
    else if (macro) kind = 'macro'
    else if (word) kind = rustKeywords.has(word) ? 'keyword' : /^[A-Z]/.test(word) ? 'type' : 'plain'
    tokens.push({ kind, text })
    last = index + text.length
  }
  if (last < code.length) tokens.push({ kind: 'plain', text: code.slice(last) })
  return tokens
}

function highlightClass(value: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < value.length) {
    if (/\s/.test(value[i])) {
      let j = i
      while (j < value.length && /\s/.test(value[j])) j++
      tokens.push({ kind: 'plain', text: value.slice(i, j) })
      i = j
      continue
    }
    let j = i
    let depth = 0
    while (j < value.length && (depth > 0 || !/\s/.test(value[j]))) {
      if (value[j] === '[') depth++
      else if (value[j] === ']') depth--
      j++
    }
    const token = value.slice(i, j)
    let k = 0
    let start = 0
    let bracket = 0
    for (; k < token.length; k++) {
      if (token[k] === '[') bracket++
      else if (token[k] === ']') bracket--
      else if (bracket === 0 && token[k] === ':' && token[k + 1] !== ':' && token[k - 1] !== ':') {
        tokens.push({ kind: 'variant', text: token.slice(start, k + 1) })
        start = k + 1
      }
    }
    const rest = token.slice(start)
    const open = rest.search(/-\[/)
    const head = open < 0 ? rest : rest.slice(0, open + 1)
    tokens.push({ kind: 'utility', text: head })
    if (open >= 0) tokens.push({ kind: 'value', text: rest.slice(open + 1) })
    i = j
  }
  return tokens
}

export function highlightHtml(code: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < code.length) {
    if (code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i)
      const stop = end < 0 ? code.length : end + 3
      tokens.push({ kind: 'comment', text: code.slice(i, stop) })
      i = stop
      continue
    }
    if (code[i] === '<' && /[A-Za-z/]/.test(code[i + 1] ?? '')) {
      const name = /^<\/?[A-Za-z0-9-]*/.exec(code.slice(i))?.[0] ?? '<'
      tokens.push({ kind: 'tag', text: name })
      i += name.length
      while (i < code.length && code[i] !== '>' && !code.startsWith('/>', i)) {
        const attribute = /^(\s+)([A-Za-z-]+)(=)?/.exec(code.slice(i))
        if (!attribute) {
          tokens.push({ kind: 'plain', text: code[i] })
          i++
          continue
        }
        tokens.push({ kind: 'plain', text: attribute[1] }, { kind: 'name', text: attribute[2] })
        i += attribute[1].length + attribute[2].length
        if (!attribute[3]) continue
        tokens.push({ kind: 'plain', text: '=' })
        i++
        const quote = code[i]
        if (quote !== '"' && quote !== "'") continue
        let j = i + 1
        let depth = 0
        while (j < code.length && (depth > 0 || code[j] !== quote)) {
          if (code[j] === '[') depth++
          else if (code[j] === ']') depth--
          j++
        }
        tokens.push({ kind: 'string', text: quote }, ...highlightClass(code.slice(i + 1, j)), { kind: 'string', text: code.slice(j, j + 1) })
        i = j + 1
      }
      const close = code.startsWith('/>', i) ? '/>' : code[i] === '>' ? '>' : ''
      if (close) tokens.push({ kind: 'tag', text: close })
      i += close.length
      continue
    }
    const next = code.indexOf('<', i + 1)
    const stop = next < 0 ? code.length : next
    tokens.push({ kind: 'comment', text: code.slice(i, stop) })
    i = stop
  }
  return tokens.map((token) => (token.kind === 'comment' && token.text.trim() === '' ? { kind: 'plain', text: token.text } : token))
}
