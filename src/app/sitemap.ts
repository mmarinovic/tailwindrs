import type { MetadataRoute } from 'next'
import { url } from '@/content/site'

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/syntax', '/docs'].map((path) => ({ url: new URL(path, url).href }))
}
