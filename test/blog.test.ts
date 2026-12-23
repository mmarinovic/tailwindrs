import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serverProject } from '../src/content/guide'

const root = join(import.meta.dir, '..')
const hasRustc = spawnSync('rustc', ['--version']).status === 0
const dir = mkdtempSync(join(tmpdir(), 'tailwindrs-blog-'))
const running = new Set<ChildProcess>()

const tailwindrs = (...args: string[]) => spawnSync('bun', [join(root, 'bin', 'tailwindrs.ts'), ...args], { cwd: dir, encoding: 'utf8' })

function build(path: string, name: string, ...flags: string[]): string {
  const result = tailwindrs('build', path, ...flags)
  expect(result.stderr).not.toContain('error')
  expect(result.stderr).not.toContain('warning')
  expect(result.status).toBe(0)
  return join(path, 'target', 'tailwindrs', 'target', flags.includes('--release') ? 'release' : 'debug', name)
}

// Port 0 asks the system for a free one, and the program says which one it got.
async function start(binary: string, ...args: string[]) {
  const child = spawn(binary, args, { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] })
  running.add(child)
  let output = ''
  child.stderr.on('data', (chunk) => (output += chunk))
  const url = await new Promise<string>((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      output += chunk
      const found = /Listening on (\S+)/.exec(output)
      if (found) resolve(found[1])
    })
    child.on('exit', () => reject(new Error(`the server stopped: ${output}`)))
  })
  const stop = () =>
    new Promise<void>((resolve) => {
      running.delete(child)
      child.on('exit', () => resolve())
      child.kill('SIGKILL')
    })
  return { url, stop, output: () => output }
}

const expectProblem = async (response: Response, status: number) => {
  expect(response.status).toBe(status)
  const page = await response.text()
  expect(page).toContain(`<h1>${status}</h1>`)
  expect(page).toContain('Back to the posts')
}

afterAll(() => running.forEach((child) => child.kill('SIGKILL')))

describe.skipIf(!hasRustc)('the blog', () => {
  const database = join(dir, 'blog.db')
  let binary = ''
  let blog: Awaited<ReturnType<typeof start>>

  const get = (path: string, init?: RequestInit) => fetch(blog.url + path, { redirect: 'manual', ...init })
  const post = (path: string, fields: Record<string, string>, headers: Record<string, string> = {}) => get(path, { method: 'POST', body: new URLSearchParams(fields), headers })
  const raw = (text: string) =>
    new Promise<string>((resolve, reject) => {
      let answer = ''
      const socket = connect(Number(new URL(blog.url).port), '127.0.0.1', () => socket.write(text))
      socket.on('data', (chunk) => (answer += chunk))
      socket.on('end', () => resolve(answer))
      socket.on('error', reject)
    })

  beforeAll(async () => {
    binary = build(join(root, 'examples', 'blog'), 'blog')
    blog = await start(binary, database)
  }, 300_000)

  test('its own tests pass', () => {
    expect(tailwindrs('test', join(root, 'examples', 'blog')).stdout).toContain('4 passed; 0 failed')
  }, 300_000)

  test('it starts with a few posts, on this computer only', async () => {
    expect(blog.url).toStartWith('http://127.0.0.1:')
    const response = await get('/')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect((await response.text()).match(/<article/g)).toHaveLength(3)
  })

  test('its files arrive as what they are', async () => {
    expect((await get('/style.css')).headers.get('content-type')).toStartWith('text/css')
    expect((await get('/icon.svg')).headers.get('content-type')).toBe('image/svg+xml')
    expect((await (await get('/jersey-10.woff2')).bytes()).slice(0, 4)).toEqual(new TextEncoder().encode('wOF2'))
  })

  test('create, read, edit, restart, delete', async () => {
    expect(await (await get('/posts/new')).text()).toContain('<form class="band editor" method="post" action="/posts">')
    const created = await post('/posts', { title: 'Čaj & <b>divs</b>', body: '<script>alert("hi")</script>\r\nsame\r\n\r\nnext' })
    expect(created.status).toBe(303)
    const path = created.headers.get('location') ?? ''
    expect(path).toMatch(/^\/posts\/\d+$/)

    const page = await (await get(path)).text()
    expect(page).toContain('<h1 class="title">Čaj &amp; &lt;b&gt;divs&lt;/b&gt;</h1>')
    expect(page).toContain('<p>&lt;script&gt;alert(&quot;hi&quot;)&lt;/script&gt;\nsame</p>\n<p>next</p>')
    expect(page).not.toContain('<script')
    expect(await (await get('/')).text()).toContain(`<a href="${path}">Čaj &amp; &lt;b&gt;divs&lt;/b&gt;</a>`)
    expect(await (await get(`${path}/edit`)).text()).toContain('value="Čaj &amp; &lt;b&gt;divs&lt;/b&gt;"')

    const edited = await post(path, { title: "'); DROP TABLE posts; --", body: 'Still here' })
    expect(edited.headers.get('location')).toBe(path)

    await blog.stop()
    blog = await start(binary, database)
    const again = await (await get(path)).text()
    expect(again).toContain('&#39;); DROP TABLE posts; --')
    expect(again).toContain('<p>Still here</p>')

    const removed = await post(`${path}/delete`, {})
    expect([removed.status, removed.headers.get('location')]).toEqual([303, '/'])
    await expectProblem(await get(path), 404)
    expect((await (await get('/')).text()).match(/<article/g)).toHaveLength(3)
  })

  test('GET never changes anything', async () => {
    const response = await get('/posts/1/delete')
    expect(response.headers.get('allow')).toBe('POST')
    await expectProblem(response, 405)
    expect((await get('/posts/1')).status).toBe(200)
    expect((await get('/posts/1', { method: 'DELETE' })).status).toBe(405)
  })

  test('a bad draft comes back with the reason and what you wrote', async () => {
    const empty = await post('/posts', { title: '  ', body: 'I wrote "this"' })
    expect(empty.status).toBe(422)
    const page = await empty.text()
    expect(page).toContain('A post needs a title.')
    expect(page).toContain('I wrote &quot;this&quot;</textarea>')
    expect((await post('/posts/1', { title: 'x'.repeat(101), body: 'x' })).status).toBe(422)
    expect((await post('/posts', { title: 'x', body: 'x'.repeat(20_001) })).status).toBe(422)
  })

  test('nonsense gets an error page', async () => {
    await expectProblem(await get('/nowhere'), 404)
    await expectProblem(await get('/posts/999'), 404)
    await expectProblem(await get('/posts/one'), 404)
    await expectProblem(await get('/posts/99999999999999999999'), 404)
    await expectProblem(await post('/posts/999', { title: 'a', body: 'b' }), 404)
    await expectProblem(await post('/posts/999/delete', {}), 404)
    await expectProblem(await post('/posts', { title: 'no body' }), 400)
    await expectProblem(await get('/posts', { method: 'POST', body: 'title=%FF&body=x', headers: { 'content-type': 'application/x-www-form-urlencoded' } }), 400)
    await expectProblem(await get('/posts', { method: 'POST', body: new FormData() }), 415)
    await expectProblem(await post('/posts', { title: 'big', body: 'x'.repeat(3 * 1024 * 1024) }), 413)
    expect(await raw('what is this\r\n\r\n')).toStartWith('HTTP/1.1 400 ')
    expect(await raw(`GET /${'x'.repeat(30_000)} HTTP/1.1\r\n\r\n`)).toStartWith('HTTP/1.1 431 ')
    expect((await get('/')).status).toBe(200)
  })

  test('forms on other websites are refused', async () => {
    await expectProblem(await post('/posts/1/delete', {}, { origin: 'http://example.com' }), 403)
    await expectProblem(await post('/posts/1/delete', {}, { 'sec-fetch-site': 'cross-site' }), 403)
    expect((await get('/posts/1')).status).toBe(200)
  })

  test('a visitor who says nothing does not hold up the others', async () => {
    const quiet = Array.from({ length: 5 }, () => connect(Number(new URL(blog.url).port), '127.0.0.1'))
    const answers = await Promise.all(Array.from({ length: 20 }, () => get('/')))
    expect(answers.every((answer) => answer.status === 200)).toBe(true)
    quiet.forEach((socket) => socket.destroy())
  })

  test('HEAD has the headers and no page', async () => {
    const answer = await raw('HEAD / HTTP/1.1\r\nHost: x\r\n\r\n')
    expect(answer).toMatch(/Content-Length: [1-9]/)
    expect(answer).toEndWith('\r\n\r\n')
  })

  test('a taken port is explained', () => {
    const second = spawnSync(binary, [database], { encoding: 'utf8', env: { ...process.env, PORT: new URL(blog.url).port } })
    expect(second.status).toBe(1)
    expect(second.stderr).toContain('pick a different one with PORT=1234')
  })
})

function project(name: string, main: string, config = 'dep-web-[tailwindrs]'): string {
  const path = join(dir, name)
  mkdirSync(join(path, 'src'), { recursive: true })
  writeFileSync(join(path, 'tailwind.config.html'), `<div class="package-${name} ${config}"></div>`)
  writeFileSync(join(path, 'src', 'main.html'), main)
  return path
}

describe.skipIf(!hasRustc)('the web library', () => {
  test('passes its own tests', () => {
    expect(tailwindrs('test', join(root, 'lib', 'web')).stdout).toContain('10 passed; 0 failed')
  }, 120_000)

  test('the server in the guide counts its visitors', async () => {
    const guest = await start(build(project('guide', serverProject), 'guide'))
    await fetch(guest.url)
    expect(await (await fetch(guest.url)).text()).toContain('Visitor 2')
    expect(await (await fetch(`${guest.url}/hello/%3CAda%3E`)).text()).toContain('Hello, &lt;Ada&gt;!')
    await guest.stop()
  }, 120_000)

  test('a panic is a page, and the next visitor is fine, in a release build too', async () => {
    const source = '<div class="app"><div class="server port-3000"><div class="get-[/]"><div class="return-["fine"]"/></div><div class="get-[/oops]"><div class="return-[None::<String>.expect("a secret")]"/></div></div></div>'
    const shaky = await start(build(project('shaky', source), 'shaky', '--release'))
    const response = await fetch(`${shaky.url}/oops`)
    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('secret')
    expect(shaky.output()).toContain('a secret')
    expect(await (await fetch(shaky.url)).text()).toBe('fine')
    await shaky.stop()
  }, 120_000)

  test('forgetting it is explained', () => {
    const source = '<div class="app">\n  <div class="server port-3000"><div class="get-[/]"><div class="return-1"/></div></div>\n</div>'
    const result = tailwindrs('build', project('forgetful', source, ''))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('main.html:2:15')
    expect(result.stderr).toContain('help: add `dep-web-[tailwindrs]` to tailwind.config.html')
    expect(tailwindrs('build', project('lost', source, 'dep-wbe-[tailwindrs]')).status).toBe(1)
    writeFileSync(join(dir, 'single.html'), source)
    expect(tailwindrs('run', 'single.html').stderr).toContain('`server` needs the web library')
  })
})
