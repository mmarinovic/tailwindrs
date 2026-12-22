'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type CSSProperties } from 'react'
import { github } from '@/content/site'

const items = [
  { href: '/syntax', label: 'Syntax', color: 'var(--sky)' },
  { href: '/#divgeon', label: 'DIVGEON', color: 'var(--accent)' },
  { href: '/#tailwindos', label: 'TailwindOS', color: 'var(--pink)' },
  { href: '/#playground', label: 'Playground', color: 'var(--green)' },
  { href: '/docs', label: 'Docs', color: 'var(--violet)' },
  { href: github, label: 'GitHub', color: '#f8fafc' },
]

export function SiteNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState('')

  useEffect(() => {
    if (pathname !== '/') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting)
        if (entered) setSection(entered.target.id || entered.target.querySelector('#divgeon, #tailwindos')?.id || '')
      },
      { rootMargin: '-45% 0px -54% 0px' },
    )
    document.querySelectorAll('main > *').forEach((part) => observer.observe(part))
    return () => observer.disconnect()
  }, [pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open])

  const follow = (href: string) => {
    setOpen(false)
    if (location.pathname === href) scrollTo(0, 0)
    if (location.pathname + location.hash === href && location.hash) document.querySelector(location.hash)?.scrollIntoView()
  }

  return (
    <header className="nav" data-open={open}>
      <Link className="brand" href="/" onClick={() => follow('/')}>
        TailwindRS
      </Link>
      <button className="burger" type="button" aria-label="Menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
        <span />
        <span />
        <span />
      </button>
      <nav className="menu" id="menu" aria-label="Main">
        {items.map(({ href, label, color }, index) => {
          const style = { '--c': color, '--i': index } as CSSProperties
          if (href === github)
            return (
              <a key={href} href={href} style={style} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
                <span>{label}</span>
              </a>
            )
          const current = href === pathname || (pathname === '/' && href === `/#${section}`)
          return (
            <Link key={href} href={href} style={style} aria-current={current ? 'true' : undefined} onClick={() => follow(href)}>
              <span>{label}</span>
            </Link>
          )
        })}
      </nav>
    </header>
  )
}
