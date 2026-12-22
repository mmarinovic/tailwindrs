import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from '@/lib'

export const projects = ['divgeon', 'tailwindos'] as const
export type ProjectName = (typeof projects)[number]

export interface SourceFile {
  path: string
  source: string
  rust: string
}

const folder = (name: ProjectName) => join(process.cwd(), 'examples', name)

export const readExample = (name: string) => readFileSync(join(process.cwd(), 'examples', `${name}.html`), 'utf8')

export function readProjectFiles(name: ProjectName): SourceFile[] {
  return readdirSync(join(folder(name), 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .toSorted((a, b) => a.replace('.html', '').localeCompare(b.replace('.html', '')))
    .map((file) => {
      const source = readFileSync(join(folder(name), 'src', file), 'utf8')
      return { path: file, source, rust: compile(source, { requireMain: file === 'main.html' }).rust }
    })
}
