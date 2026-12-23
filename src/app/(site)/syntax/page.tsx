import Link from 'next/link'
import { compile } from '@/lib'
import { Code } from '@/components/code'
import { programHash } from '@/components/share'
import { files, lessons, serverProject } from '@/content/guide'
import { github, pageMetadata } from '@/content/site'
import { expressionWords, typeWords } from '@/content/words'

export const metadata = pageMetadata({
  title: 'Syntax guide: TailwindRS',
  description: 'Learn TailwindRS from HTML, CSS and JavaScript. Every example runs, and shows the Rust it becomes.',
  path: '/syntax',
})

function Prose({ text }: { text: string }) {
  return <p>{text.split(/`([^`]+)`/).map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part))}</p>
}

function Words({ caption, rows }: { caption: string; rows: [string, string][] }) {
  return (
    <table className="words">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">You write</th>
          <th scope="col">Rust</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([word, rust]) => (
          <tr key={word}>
            <td>{word}</td>
            <td>{rust}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function Syntax() {
  return (
    <>
      <main>
        <header className="band bricks sky">
          <div className="in">
            <h1>Syntax</h1>
            <p className="lead">If you know HTML and a little JavaScript, you can read all of this. No Rust needed.</p>
          </div>
        </header>
        <div className="band ink">
          <div className="in guide">
            <nav className="contents" aria-label="On this page">
              {lessons.map((lesson) => (
                <a key={lesson.id} href={`#${lesson.id}`}>
                  {lesson.title}
                </a>
              ))}
              <a href="#words">Types and expressions</a>
              <a href="#files">Files and tests</a>
              <a href="#server">Web servers</a>
            </nav>
            <div>
              {lessons.map((lesson) => (
                <section key={lesson.id} id={lesson.id} className="lesson">
                  <h2>{lesson.title}</h2>
                  {lesson.text.map((text) => (
                    <Prose key={text} text={text} />
                  ))}
                  <div className="pair">
                    <div>
                      <h3>TailwindRS</h3>
                      <Code code={lesson.source} lang="html" label={`${lesson.title} in TailwindRS`} />
                    </div>
                    <div>
                      <h3>The Rust it becomes</h3>
                      <Code code={compile(lesson.source).rust.trim()} lang="rust" label={`${lesson.title} in Rust`} />
                    </div>
                    <div className="shows">
                      <h3>What it shows</h3>
                      <Code code={lesson.output.trim()} lang="text" label="Output" />
                      <a className="button" href={`/${programHash(lesson.source)}`}>
                        Try it
                      </a>
                    </div>
                  </div>
                </section>
              ))}
              <section id="words" className="lesson">
                <h2>Types and expressions</h2>
                <Prose text="Types are the words you know from TypeScript. A list is `[]` and a value that may be missing is `?`." />
                <Prose text="Everything else in brackets goes to Rust as it is, so you can use any Rust type, function or library." />
                <div className="tables">
                  <Words caption="Types" rows={typeWords} />
                  <Words caption="Expressions" rows={expressionWords} />
                </div>
              </section>
              <section id="files" className="lesson">
                <h2>Files and tests</h2>
                <Prose text="A project is a folder of HTML files. `module` adds a file, `export` lets other files use something, and `import` brings it in." />
                <Prose text="A `test` runs with `tailwindrs test`. It passes unless something in it fails." />
                <div className="one">
                  <Code code={files} lang="html" label="A project with two files" />
                </div>
              </section>
              <section id="server" className="lesson">
                <h2>Web servers</h2>
                <Prose text="A `server` answers browsers. Each `get` is a page, and each `post` is a form that somebody sent. A `:name` in the address arrives as a prop, and so do the fields of a form." />
                <Prose text="Inside `html` everything is a real page: the tags are tags and the classes are CSS. Braces show a value, escaped unless it is already `Html`, and a `<template>` holds code. Add `dep-web-[tailwindrs]` to your `tailwind.config.html` and run it." />
                <div className="one">
                  <Code code={serverProject} lang="html" label="A web server" />
                </div>
                <p>
                  The{' '}
                  <a href={`${github}/tree/main/examples/blog`} target="_blank" rel="noopener noreferrer">
                    blog example
                  </a>{' '}
                  is a whole application, with forms and a database.
                </p>
                <p>
                  The <Link href="/docs">docs</Link> list every class, including the ones for WebAssembly and operating systems.
                </p>
              </section>
            </div>
          </div>
        </div>
      </main>
    </>
  )
}
