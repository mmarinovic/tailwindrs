'use client'

import { useRef, useState } from 'react'

interface PadsProps {
  onMove: (x: number, y: number) => void
  onFire: (down: boolean) => void
  onAim?: (pixels: number) => void
}

const center = { x: 0, y: 0 }

export function Pads({ onMove, onFire, onAim }: PadsProps) {
  const [knob, setKnob] = useState(center)
  const [firing, setFiring] = useState(false)
  const lastX = useRef(0)

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const reach = box.width * 0.34
    const x = (event.clientX - box.left - box.width / 2) / reach
    const y = (event.clientY - box.top - box.height / 2) / reach
    const length = Math.max(1, Math.hypot(x, y))
    setKnob({ x: x / length, y: y / length })
    onMove(x / length, y / length)
  }
  const letGo = () => {
    setKnob(center)
    onMove(0, 0)
  }
  const ceaseFire = () => {
    setFiring(false)
    onFire(false)
  }

  return (
    <div className="pads">
      <div
        className="stick"
        aria-hidden="true"
        onPointerDown={(event) => {
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          move(event)
        }}
        onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
        onLostPointerCapture={letGo}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span className="knob" style={{ transform: `translate(${knob.x * 80}%, ${knob.y * 80}%)` }}>
          move
        </span>
      </div>
      <button
        type="button"
        className="trigger"
        data-on={firing}
        onPointerDown={(event) => {
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          lastX.current = event.clientX
          setFiring(true)
          onFire(true)
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          onAim?.(event.clientX - lastX.current)
          lastX.current = event.clientX
        }}
        onLostPointerCapture={ceaseFire}
        onContextMenu={(event) => event.preventDefault()}
      >
        fire
      </button>
    </div>
  )
}
