'use client'

import { useEffect, useRef, useState } from 'react'
import { TailwindOS } from '@/demos/tailwindos'
import { Pads } from './pads'

const commands = ['open divgeon', 'center', 'bg-sky-500', 'animate-bounce', 'animate-none', 'translate-x-8', 'grid', 'light', 'rounded-none', 'help', 'crash']

export function TailwindOSDemo() {
  const screen = useRef<HTMLDivElement>(null)
  const machine = useRef<TailwindOS | null>(null)
  const [lines, setLines] = useState<string[]>([])
  const [playing, setPlaying] = useState(false)
  const [command, setCommand] = useState('')
  const [error, setError] = useState('')
  const on = lines.length > 0 && !lines.at(-1)?.startsWith('panic:')

  useEffect(() => {
    const element = screen.current
    if (!element) return
    const abort = new AbortController()
    const onLine = (line: string) => {
      setLines((before) => [...before.slice(-60), line])
      if (line === 'opened divgeon') {
        setPlaying(true)
        machine.current?.focus()
        element.closest('.desk')?.scrollIntoView({ block: 'start' })
      }
      if (line === 'closed divgeon' || line === '<!doctype html>' || line.startsWith('panic:')) setPlaying(false)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        TailwindOS.boot(element, onLine, abort.signal)
          .then((booted) => (machine.current = booted))
          .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
      },
      { rootMargin: '300px' },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      abort.abort()
      machine.current?.destroy()
      machine.current = null
    }
  }, [])

  return (
    <div className="desk" id="tailwindos">
      <div className="monitor">
        <div className="glass">
          <div className="os-screen" ref={screen} role="application" aria-label="TailwindOS. Click to focus, type a class such as center, then press Enter.">
            <div />
            <canvas />
          </div>
          {lines.length === 0 && <p className="os-wait">{error ? `The PC could not start: ${error}` : 'Starting the PC…'}</p>}
        </div>
        <div className="chin">
          <span className="led" data-on={on} />
          <strong>Divtron 800</strong>
          <button
            type="button"
            onClick={() => {
              setLines([])
              machine.current?.restart()
            }}
          >
            Restart
          </button>
        </div>
      </div>
      {playing && <Pads onMove={(x, y) => machine.current?.move(x, y)} onFire={(down) => machine.current?.press('Space', down)} />}
      <div className="side">
        <div className="typing">
          <h3>Press a command, or type one</h3>
          <div className="chips">
            {commands.map((name) => (
              <button key={name} type="button" onClick={() => machine.current?.run(name)}>
                {name}
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (command.trim()) machine.current?.run(command.trim())
              setCommand('')
            }}
          >
            <input
              aria-label="Command to type in the terminal"
              placeholder="translate-x-8"
              value={command}
              onChange={(event) => setCommand(event.target.value)}
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit">Enter</button>
          </form>
        </div>
        <div className="kernel">
          <h3>Kernel log</h3>
          <pre className="log">
            <code>{lines.join('\n')}</code>
          </pre>
        </div>
      </div>
    </div>
  )
}
