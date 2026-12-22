'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { compile, CompileError, formatError } from '@/lib'
import type { RunResult } from '@/app/api/run/route'
import { Code } from './code'
import { programHash, readProgram } from './share'

export interface Example {
  name: string
  title: string
  source: string
}

type Mode = 'debug' | 'release'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function Playground({ examples, children }: { examples: Example[]; children?: React.ReactNode }) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  const shared = useMemo(() => readProgram(hash), [hash])
  const figure = useRef<HTMLElement>(null)
  const [draft, setDraft] = useState<{ name: string; source: string } | null>(null)
  const [mode, setMode] = useState<Mode>('debug')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<RunResult | null>(null)
  const [copied, setCopied] = useState(false)

  const current = draft ?? (shared === null ? { name: examples[0].name, source: examples[0].source } : { name: '', source: shared })
  const selected = current.name
  const source = current.source
  const setSource = (next: string) => setDraft({ name: selected, source: next })

  const compiled = useMemo(() => {
    try {
      return { rust: compile(source).rust, error: '' }
    } catch (error) {
      if (error instanceof CompileError) return { rust: '', error: formatError(error, source, 'main.html') }
      throw error
    }
  }, [source])

  useEffect(() => {
    if (readProgram(window.location.hash) !== null) figure.current?.scrollIntoView()
  }, [])

  const lines = useMemo(() => source.split('\n').length, [source])

  const choose = (name: string) => {
    const example = examples.find((candidate) => candidate.name === name)
    if (!example) return
    setDraft({ name, source: example.source })
    setResult(null)
  }

  const run = async () => {
    if (running) return
    setRunning(true)
    setResult(null)
    try {
      const response = await fetch('/api/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ source, mode }),
      })
      setResult((await response.json()) as RunResult)
    } catch {
      setResult({ ok: false, phase: 'network', stdout: '', stderr: 'error: the request did not complete', exit: '' })
    } finally {
      setRunning(false)
    }
  }

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${programHash(source)}`
    window.history.replaceState(null, '', url)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      void run()
      return
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      const target = event.currentTarget
      const { selectionStart, selectionEnd } = target
      const next = `${source.slice(0, selectionStart)}  ${source.slice(selectionEnd)}`
      setSource(next)
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = selectionStart + 2
      })
    }
  }

  return (
    <figure ref={figure} className="playground" aria-label="Interactive playground">
      <div className="pg-controls">
        <label className="pg-field">
          <span>Program</span>
          <select value={selected} onChange={(event) => choose(event.target.value)}>
            {selected === '' && <option value="">Shared program</option>}
            {examples.map((example) => (
              <option key={example.name} value={example.name}>
                {example.title}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="pg-field pg-mode">
          <legend>Profile</legend>
          {(['debug', 'release'] as const).map((option) => (
            <label key={option} className={mode === option ? 'is-on' : ''}>
              <input type="radio" name="mode" value={option} checked={mode === option} onChange={() => setMode(option)} />
              {option}
            </label>
          ))}
        </fieldset>
        <div className="pg-actions">
          <button type="button" className="pg-button" onClick={share}>
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          <button type="button" className="pg-button pg-run" onClick={run} disabled={running || Boolean(compiled.error)} aria-keyshortcuts="Control+Enter Meta+Enter">
            {running ? 'Running…' : 'Run'}
          </button>
        </div>
      </div>

      <div className="pg-panes">
        <div className="pg-pane">
          <div className="pg-pane-head">
            <span>main.html</span>
            <span>Source</span>
          </div>
          <div className="pg-editor">
            <div className="pg-gutter" aria-hidden="true">
              {Array.from({ length: lines }, (_, index) => (
                <span key={index}>{index + 1}</span>
              ))}
            </div>
            <textarea
              value={source}
              onChange={(event) => {
                setSource(event.target.value)
                setResult(null)
              }}
              onKeyDown={onKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              wrap="off"
              rows={lines}
              aria-label="TailwindRS source"
            />
          </div>
        </div>
        <div className="pg-pane">
          <div className="pg-pane-head">
            <span>main.rs</span>
            <span>{compiled.error ? 'Not generated' : 'Generated'}</span>
          </div>
          {compiled.error ? (
            <pre className="code pg-error" role="alert">
              {compiled.error}
            </pre>
          ) : (
            <Code code={compiled.rust} lang="rust" label="Generated Rust" />
          )}
        </div>
      </div>

      <div className="pg-output" aria-live="polite">
        <div className="pg-pane-head">
          <span>Output</span>
          <span>{running ? 'Compiling with rustc stable' : result ? result.exit || result.phase : 'Press Run, or Ctrl+Enter'}</span>
        </div>
        <pre className="code pg-console">
          {result ? (
            <>
              {result.stderr && <span className={result.ok ? 'pg-stderr' : 'pg-stderr is-failed'}>{result.stderr}</span>}
              {result.stdout}
            </>
          ) : (
            <span className="pg-stderr">{running ? '   Compiling main v0.1.0\n' : 'No output yet.'}</span>
          )}
        </pre>
      </div>

      {children && <figcaption>{children}</figcaption>}
    </figure>
  )
}
