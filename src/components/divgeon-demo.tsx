'use client'

import { useEffect, useRef, useState } from 'react'
import { Divgeon, type LogKind } from '@/demos/divgeon'
import { Pads } from './pads'
import { SourceBrowser } from './source-browser'

interface Line {
  id: number
  text: string
  kind: LogKind
}

export function DivgeonDemo() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Divgeon | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [theme, setTheme] = useState(0)
  const [best, setBest] = useState(0)
  const [bot, setBot] = useState(false)
  const [sound, setSound] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!canvas.current) return
    let stopped = false
    let id = 0
    const onLog = (text: string, kind: LogKind) => setLines((before) => [...before.slice(-2), { id: id++, text, kind }])
    Divgeon.load(canvas.current, { onLog, onTheme: setTheme, onBest: setBest, onBot: setBot }, () => stopped)
      .then((loaded) => (game.current = loaded))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
    return () => {
      stopped = true
      game.current?.stop()
      game.current = null
    }
  }, [])

  return (
    <div className="demo" id="divgeon" data-theme={theme}>
      <div className="stage">
        <canvas
          ref={canvas}
          width={320}
          height={200}
          tabIndex={0}
          aria-label="DIVGEON, a 3D shooter. Click to play. W, A, S and D move, the arrow keys turn, space fires."
        />
        <Pads onMove={(x, y) => game.current?.move(x, y)} onFire={(down) => game.current?.fire(down)} onAim={(pixels) => game.current?.aim(pixels)} />
        {error && <p className="stage-error">The game could not start: {error}</p>}
        <div className="bar">
          <button type="button" onClick={() => game.current?.restart()}>
            New game
          </button>
          <button type="button" aria-pressed={bot} onClick={() => game.current?.setBot(!bot)}>
            Let the bot play
          </button>
          <button
            type="button"
            aria-pressed={sound}
            onClick={() => {
              if (game.current) game.current.sound = !sound
              setSound(!sound)
            }}
          >
            Sound
          </button>
          <strong className="best">Your best: {best.toLocaleString('en')}</strong>
        </div>
        <p className="hint keys">
          Click the game, then <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to move, the mouse or <kbd>←</kbd> <kbd>→</kbd> to turn, click or <kbd>space</kbd> to fire.
        </p>
        <p className="hint touch">The left circle walks and turns. Hold fire to shoot, and slide on it to aim.</p>
        <ol className="console">
          {lines.map((line) => (
            <li key={line.id} data-kind={line.kind}>
              {line.text}
            </li>
          ))}
        </ol>
      </div>
      <SourceBrowser project="divgeon" open="game/endless.html" />
    </div>
  )
}
