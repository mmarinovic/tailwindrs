'use client'

import { useEffect, useRef, useState } from 'react'
import type { ProjectName, SourceFile } from '@/demos/sources'
import { Code } from './code'

export function SourceBrowser({ project, open }: { project: ProjectName; open: string }) {
  const root = useRef<HTMLDivElement>(null)
  const [files, setFiles] = useState<SourceFile[]>([])
  const [path, setPath] = useState(open)
  const [language, setLanguage] = useState<'html' | 'rust'>('html')
  const [failed, setFailed] = useState(false)
  const file = files.find((candidate) => candidate.path === path)

  useEffect(() => {
    if (!root.current) return
    const abort = new AbortController()
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        fetch(`/sources/${project}`, { signal: abort.signal })
          .then(async (response) => setFiles((await response.json()) as SourceFile[]))
          .catch(() => !abort.signal.aborted && setFailed(true))
      },
      { rootMargin: '600px' },
    )
    observer.observe(root.current)
    return () => {
      observer.disconnect()
      abort.abort()
    }
  }, [project])

  return (
    <div className="source" ref={root}>
      <div className="bar">
        <button type="button" aria-pressed={language === 'html'} onClick={() => setLanguage('html')}>
          Tailwind
        </button>
        <button type="button" aria-pressed={language === 'rust'} onClick={() => setLanguage('rust')}>
          Rust
        </button>
        <select aria-label={`${project} source file`} value={path} onChange={(event) => setPath(event.target.value)}>
          {(files.length ? files.map((candidate) => candidate.path) : [open]).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      {file ? (
        <Code key={`${path}-${language}`} code={language === 'html' ? file.source : file.rust} lang={language} label={`${path} in ${language === 'html' ? 'TailwindRS' : 'Rust'}`} />
      ) : (
        <p className="source-wait">{failed ? 'The source did not load. It is also on GitHub.' : 'Loading the source…'}</p>
      )}
    </div>
  )
}
