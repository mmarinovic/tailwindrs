'use client'

import { useState, type ReactNode } from 'react'

export function CodeFlip({ html, rust }: { html: ReactNode; rust: ReactNode }) {
  const [showing, setShowing] = useState<'html' | 'rust'>('html')
  return (
    <div className="flip">
      <div className="flip-tabs">
        <button type="button" aria-pressed={showing === 'html'} onClick={() => setShowing('html')}>
          You write
        </button>
        <button type="button" aria-pressed={showing === 'rust'} onClick={() => setShowing('rust')}>
          You get Rust
        </button>
      </div>
      <div className="flip-side" data-hidden={showing !== 'html'}>
        {html}
      </div>
      <div className="flip-side" data-hidden={showing !== 'rust'}>
        {rust}
      </div>
    </div>
  )
}
