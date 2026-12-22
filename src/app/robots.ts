import type { MetadataRoute } from 'next'
import { url } from '@/content/site'

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${url}/sitemap.xml` }
}
