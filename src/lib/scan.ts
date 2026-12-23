const charLiteral = /^'(?:\\(?:x[0-9a-fA-F]{2}|u\{[0-9a-fA-F]{1,6}\}|.)|[^\\'\n])'/

export function skipStringLiteral(text: string, start: number): number {
  let i = start + 1
  while (i < text.length) {
    if (text[i] === '\\') i += 2
    else if (text[i] === '"') return i + 1
    else i++
  }
  return -1
}

export function skipCharLiteral(text: string, start: number): number {
  const match = charLiteral.exec(text.slice(start, start + 12))
  return match ? start + match[0].length : start + 1
}

export function skipBracket(text: string, start: number): number {
  let depth = 0
  let i = start
  while (i < text.length) {
    const c = text[i]
    if (c === '"') {
      const end = skipStringLiteral(text, i)
      if (end < 0) return -1
      i = end
      continue
    }
    if (c === "'") {
      i = skipCharLiteral(text, i)
      continue
    }
    if (c === '[') depth++
    else if (c === ']') {
      depth--
      if (depth === 0) return i + 1
    }
    i++
  }
  return -1
}

export function closingBrace(text: string, start: number): number {
  let depth = 0
  let i = start
  while (i < text.length) {
    if (text[i] === '"') {
      const end = skipStringLiteral(text, i)
      if (end < 0) return -1
      i = end
      continue
    }
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return i
    i++
  }
  return -1
}
