import type { Metadata } from 'next'

export const url = 'https://tailwindrs.xyz'
export const github = 'https://github.com/mmarinovic/tailwindrs'
export const author = { name: 'Marko Marinovic', handle: '@markomarinovic', url: 'https://x.com/markomarinovic' }

const image = { url: '/og.png', width: 1200, height: 630, alt: 'TailwindRS: a program made of divs next to the Rust it becomes' }

export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    metadataBase: new URL(url),
    title,
    description,
    applicationName: 'TailwindRS',
    authors: [{ name: author.name, url: author.url }],
    creator: author.name,
    keywords: ['TailwindRS', 'Rust', 'Tailwind CSS', 'HTML', 'programming language', 'compiler', 'WebAssembly', 'front-end developers'],
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: 'TailwindRS', locale: 'en_US', type: 'website', images: [image] },
    twitter: { card: 'summary_large_image', title, description, creator: author.handle, images: [image] },
  }
}
