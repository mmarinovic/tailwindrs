import { compile, CompileError, formatError, remapDiagnostics } from '@/lib'

const playground = 'https://play.rust-lang.org/execute'
const maxSource = 64 * 1024

interface PlaygroundResponse {
  success?: boolean
  exitDetail?: string
  stdout?: string
  stderr?: string
  error?: string
}

export interface RunResult {
  ok: boolean
  phase: 'tailwindrs' | 'rustc' | 'run' | 'network'
  stdout: string
  stderr: string
  exit: string
}

const reply = (result: RunResult, status = 200) => Response.json(result, { status })

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return reply({ ok: false, phase: 'network', stdout: '', stderr: 'error: the request body is not JSON', exit: '' }, 400)
  }
  const { source, mode } = (body ?? {}) as { source?: unknown; mode?: unknown }
  if (typeof source !== 'string' || (mode !== 'debug' && mode !== 'release')) {
    return reply({ ok: false, phase: 'network', stdout: '', stderr: 'error: expected { source: string, mode: "debug" | "release" }', exit: '' }, 400)
  }
  if (source.length > maxSource) {
    return reply({ ok: false, phase: 'network', stdout: '', stderr: `error: the program is longer than ${maxSource / 1024} KiB`, exit: '' }, 413)
  }

  let compiled: ReturnType<typeof compile>
  try {
    compiled = compile(source)
    if (compiled.web) throw new CompileError(`\`${compiled.web.name}\` needs the web library, which the playground does not have`, compiled.web.offset, compiled.web.length, 'servers run on your own computer; see the web server part of the syntax guide')
  } catch (error) {
    if (error instanceof CompileError) {
      return reply({ ok: false, phase: 'tailwindrs', stdout: '', stderr: formatError(error, source, 'main.html'), exit: 'tailwindrs exited with status 1' })
    }
    throw error
  }

  let response: Response
  try {
    response = await fetch(playground, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channel: 'stable', mode, edition: '2024', crateType: 'bin', tests: false, backtrace: false, code: compiled.rust }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError' ? 'the Rust Playground did not answer within 30 seconds' : 'the Rust Playground could not be reached'
    return reply({ ok: false, phase: 'network', stdout: '', stderr: `error: ${reason}`, exit: '' }, 502)
  }

  const result = (await response.json().catch(() => ({}))) as PlaygroundResponse
  if (!response.ok || result.error) {
    return reply({ ok: false, phase: 'network', stdout: '', stderr: `error: the Rust Playground answered ${response.status}${result.error ? `: ${result.error}` : ''}`, exit: '' }, 502)
  }
  const stderr = remapDiagnostics(result.stderr ?? '', compiled.sourceLines, 'main.html')
  const compiledOk = !/^error(\[E\d+\])?:/m.test(stderr)
  return reply({
    ok: Boolean(result.success),
    phase: compiledOk ? 'run' : 'rustc',
    stdout: result.stdout ?? '',
    stderr,
    exit: result.exitDetail ?? '',
  })
}
