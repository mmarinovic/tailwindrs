import { closingBrace, skipCharLiteral, skipStringLiteral } from './scan'

const plainName = /^(?!this$)[A-Za-z_][A-Za-z0-9_]*$/
const formatSpec = /^(.*[^:]):([^:"']?[<^>]?[+#]?\d*(?:\.\d+)?[a-zA-Z]?\??)$/s

const typeNames: Record<string, string> = { number: 'i32', decimal: 'f64', boolean: 'bool', text: 'String' }

const abilities: Record<string, string> = { copy: 'Clone, Copy', clone: 'Clone', compare: 'PartialEq', print: 'Debug', default: 'Default' }

function rewriteCode(code: string): string {
  return code
    .replace(/!==/g, '!=')
    .replace(/===/g, '==')
    .replace(/\bthis\b/g, 'self')
    .replace(/\.length\b(?!\s*\()/g, '.len()')
}

export function expression(source: string): string {
  let out = ''
  let start = 0
  let i = 0
  const flush = (end: number) => {
    out += rewriteCode(source.slice(start, end))
  }
  while (i < source.length) {
    const c = source[i]
    if (c === '"' || c === "'") {
      const end = c === '"' ? skipStringLiteral(source, i) : skipCharLiteral(source, i)
      if (end < 0) break
      flush(i)
      out += source.slice(i, end)
      start = i = end
    } else if (c === '`') {
      const end = source.indexOf('`', i + 1)
      if (end < 0) break
      flush(i)
      out += `format!(${template(source.slice(i + 1, end).replaceAll('${', '{'))})`
      start = i = end + 1
    } else i++
  }
  flush(source.length)
  return out
}

function template(text: string, quoted = false): string {
  let format = ''
  const values: string[] = []
  let i = 0
  while (i < text.length) {
    const pair = text.slice(i, i + 2)
    if (pair === '{{' || pair === '}}' || pair[0] === '\\') {
      format += pair
      i += 2
      continue
    }
    const end = text[i] === '{' ? closingBrace(text, i) : -1
    if (end < 0) {
      format += text[i] === '"' && !quoted ? '\\"' : text[i]
      i++
      continue
    }
    const inner = text.slice(i + 1, end).trim()
    const [, code = inner, spec = ''] = formatSpec.exec(inner) ?? []
    const suffix = spec && `:${spec}`
    if (plainName.test(code)) format += `{${code}${suffix}}`
    else {
      format += `{${suffix}}`
      values.push(expression(code))
    }
    i = end + 1
  }
  return [`"${format}"`, ...values].join(', ')
}

export function displayText(source: string): string {
  const quoted = isStringLiteral(source)
  return template(quoted ? source.slice(1, -1) : source, quoted)
}

// The value of a brace in a page. With a format, as in `{price:.2}`, it is formatted first.
export function shownValue(source: string): string {
  const inner = source.trim()
  if (formatSpec.exec(inner)?.[2]) return `&format_args!(${template(`{${inner}}`)})`
  const code = expression(inner)
  return /^[\w.:]+(?:\([^()]*\))?$/.test(code) ? `&${code}` : `&(${code})`
}

export function stringLiteral(text: string): string {
  return `"${text.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n').replaceAll('\r', '\\r').replaceAll('\t', '\\t')}"`
}

const suffixed = /((?:[A-Za-z_][\w:]*)(?:<[^<>[\]?]*>)?|\([^()[\]?]*\))(\[\]|\?)/

function expandSuffixes(type: string): string {
  const match = suffixed.exec(type)
  if (!match) return type
  const wrapped = `${match[2] === '?' ? 'Option' : 'Vec'}<${match[1]}>`
  const rest = type.slice(match.index + match[0].length)
  return expandSuffixes(`${type.slice(0, match.index)}${/^(?:\[\]|\?)/.test(rest) ? expandOuter(wrapped, rest) : `${wrapped}${rest}`}`)
}

function expandOuter(inner: string, rest: string): string {
  const suffix = rest.startsWith('?') ? '?' : '[]'
  const wrapped = `${suffix === '?' ? 'Option' : 'Vec'}<${inner}>`
  const after = rest.slice(suffix.length)
  return /^(?:\[\]|\?)/.test(after) ? expandOuter(wrapped, after) : `${wrapped}${after}`
}

export function rustType(source: string): string {
  return expandSuffixes(source.replace(/(?<![\w:'])(?:number|decimal|boolean|text)\b(?!:)/g, (word) => typeNames[word]))
}

export function abilityList(source: string): string {
  return source.split(',').map((name) => abilities[name.trim()] ?? name.trim()).join(', ')
}

export function literalType(source: string): string | undefined {
  if (/^-?\d[\d_]*$/.test(source)) return 'i32'
  if (/^-?\d[\d_]*\.\d+$/.test(source)) return 'f64'
  if (source === 'true' || source === 'false') return 'bool'
  return isStringLiteral(source) ? '&str' : undefined
}

export function isStringLiteral(source: string): boolean {
  return source.startsWith('"') && skipStringLiteral(source, 0) === source.length
}
