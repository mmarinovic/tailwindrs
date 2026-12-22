export class CompileError extends Error {
  readonly offset: number
  readonly length: number
  readonly help?: string

  constructor(message: string, offset: number, length = 1, help?: string) {
    super(message)
    this.name = 'CompileError'
    this.offset = offset
    this.length = Math.max(1, length)
    this.help = help
  }
}

export interface Position {
  line: number
  column: number
}

export function lineStarts(source: string): number[] {
  const starts = [0]
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\n') starts.push(i + 1)
  }
  return starts
}

export function positionAt(starts: number[], offset: number): Position {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (starts[mid] <= offset) low = mid
    else high = mid - 1
  }
  return { line: low + 1, column: offset - starts[low] + 1 }
}

export function formatError(error: CompileError, source: string, file: string): string {
  const starts = lineStarts(source)
  const { line, column } = positionAt(starts, error.offset)
  const text = source.slice(starts[line - 1], (starts[line] ?? source.length + 1) - 1)
  const gutter = ' '.repeat(String(line).length)
  const width = Math.min(error.length, Math.max(1, text.length - column + 1))
  const lines = [
    `error: ${error.message}`,
    `${gutter}--> ${file}:${line}:${column}`,
    `${gutter} |`,
    `${line} | ${text}`,
    `${gutter} | ${' '.repeat(column - 1)}${'^'.repeat(width)}`,
  ]
  if (error.help) lines.push(`${gutter} = help: ${error.help}`)
  return lines.join('\n')
}
