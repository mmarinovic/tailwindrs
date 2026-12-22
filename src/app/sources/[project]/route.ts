import { projects, readProjectFiles } from '@/demos/sources'

export const dynamic = 'force-static'
export const dynamicParams = false

export const generateStaticParams = () => projects.map((project) => ({ project }))

export async function GET(_request: Request, { params }: { params: Promise<{ project: string }> }) {
  const { project } = await params
  const name = projects.find((candidate) => candidate === project)
  return name ? Response.json(readProjectFiles(name)) : new Response('Not found', { status: 404 })
}
