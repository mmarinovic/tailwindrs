import type { Viewport } from 'next'
import { Geist, Geist_Mono, Jersey_10 } from 'next/font/google'
import { SiteFooter } from '@/components/site-footer'
import { SiteNav } from '@/components/site-nav'
import './site.css'

const sans = Geist({ subsets: ['latin'], variable: '--font-sans' })
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' })
const pixel = Jersey_10({ subsets: ['latin'], weight: '400', variable: '--font-pixel' })

export const viewport: Viewport = { themeColor: '#020617' }

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${sans.variable} ${mono.variable} ${pixel.variable}`}>
      <body>
        <SiteNav />
        {children}
        <SiteFooter />
      </body>
    </html>
  )
}
