import type { Viewport } from 'next'
import { Noto_Sans, Noto_Sans_Mono } from 'next/font/google'
import { pageMetadata } from '@/content/site'
import './docs.css'

const sans = Noto_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-sans', display: 'swap' })
const mono = Noto_Sans_Mono({ subsets: ['latin', 'latin-ext'], variable: '--font-mono', display: 'swap' })

export const metadata = pageMetadata({
  title: 'TailwindRS specification',
  description: 'A programming language whose programs are HTML documents and whose statements are utility classes. Compiles to Rust. Candidate Recommendation Snapshot.',
  path: '/docs',
})

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#1a1a1a' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  )
}
