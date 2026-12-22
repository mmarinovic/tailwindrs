import Link from 'next/link'
import { compile } from '@/lib'
import { Code } from '@/components/code'
import { CodeFlip } from '@/components/code-flip'
import { DivgeonDemo } from '@/components/divgeon-demo'
import { Playground } from '@/components/playground'
import { TailwindOSDemo } from '@/components/tailwindos-demo'
import { author, github, pageMetadata, url } from '@/content/site'
import { readExample } from '@/demos/sources'

const description = 'Write Rust with HTML and Tailwind classes. Play a 3D shooter and boot an operating system written in it, right in your browser.'

export const metadata = pageMetadata({ title: 'TailwindRS: write Rust with HTML and Tailwind classes', description, path: '/' })

const about = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareSourceCode',
  name: 'TailwindRS',
  description,
  url,
  codeRepository: github,
  programmingLanguage: ['TailwindRS', 'Rust', 'TypeScript'],
  license: 'https://opensource.org/license/mit',
  author: { '@type': 'Person', name: author.name, url: author.url },
}

const intro = `<div class="app">
  <div class="state-lives-3"/>
  <div class="repeat-2">
    <div class="set-lives-[lives - 1]"/>
  </div>
  <div class="text-[{lives} left]"/>
</div>`

const examples = [
  { name: 'cart', title: 'A shopping cart' },
  { name: 'fizzbuzz', title: 'FizzBuzz' },
  { name: 'hello', title: 'Hello, world' },
  { name: 'life', title: "Conway's Game of Life" },
  { name: 'brainfuck', title: 'A Brainfuck interpreter' },
  { name: 'variants', title: 'dark: and light: builds' },
]

const steps = [
  { title: 'You write divs', text: 'One class per step: state, each, if, text. The words come from HTML, CSS and JavaScript.' },
  { title: 'They become Rust', text: 'The compiler checks the structure and prints ordinary, readable Rust. Typos get a “did you mean”.' },
  { title: 'Rust does the rest', text: 'rustc builds a native binary, WebAssembly or a kernel. Its errors point back at your HTML.' },
]

const classes: [string, string][] = [
  ['const-name-["Ada"]', 'let name = "Ada";'],
  ['state-lives-3', 'let mut lives = 3;'],
  ['set-lives-[lives - 1]', 'lives = lives - 1;'],
  ['text-[{lives} lives left]', 'println!("{lives} lives left");'],
  ['if-[lives === 0]', 'if lives == 0 { … }'],
  ['each-n-[1 to 15]', 'for n in 1..=15 { … }'],
  ['function-greet prop-name-text', 'fn greet(name: &str) { … }'],
  ['object-Enemy can-copy', '#[derive(Clone, Copy)] struct Enemy { … }'],
  ['dark:text-[still up?]', '#[cfg(debug_assertions)] println!("still up?");'],
  ['!run-[launch()]', 'unsafe { launch(); }'],
]

const start = `git clone ${github}
cd tailwindrs && bun install

# start a project of your own
bun bin/tailwindrs.ts new my-app
bun bin/tailwindrs.ts run my-app`

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
      <main id="top">
        <header className="band bricks sky">
          <div className="in hero">
            <h1>TailwindRS</h1>
            <p className="lead">Write Rust with HTML and Tailwind classes.</p>
            <div className="actions">
              <a className="button" href="#divgeon">
                Check the demo
              </a>
              <Link className="button quiet" href="/syntax">
                Learn the syntax
              </Link>
            </div>
            <CodeFlip
              html={<Code code={intro} lang="html" label="A TailwindRS program" />}
              rust={<Code code={compile(intro).rust.trim()} lang="rust" label="The Rust it becomes" />}
            />
          </div>
        </header>

        <section className="band ink" id="how">
          <div className="in">
            <h2>Why?</h2>
            <p className="why">
              More and more people want to use Rust, and a lot of them are front-end developers who have never written a line of it. TailwindRS lets them write
              safe, fast Rust programs with what they already know. Rust checks everything underneath.
            </p>
            <h2>How it works</h2>
            <ol className="steps">
              {steps.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
            <dl className="classes">
              {classes.map(([name, rust]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{rust}</dd>
                </div>
              ))}
            </dl>
            <p>
              Objects, methods, modules and tests work too, and any Rust library is one import away. The <Link href="/syntax">syntax guide</Link> explains everything with examples.
            </p>
          </div>
        </section>

        <section className="band bricks sky wide">
          <div className="in">
            <div className="title">
              <h2>DIVGEON</h2>
              <p>A 3D shooter written in Tailwind classes. The page keeps loading more elements, and they all come for you. Close them quickly to multiply your points, and beat your best score.</p>
            </div>
            <DivgeonDemo />
          </div>
        </section>

        <section className="band bricks pink wide">
          <div className="in">
            <div className="title">
              <h2>TailwindOS</h2>
              <p>A real 32-bit kernel written in Tailwind classes, booting on an emulated PC in this page. Every command is a class, so it can center a div.</p>
            </div>
            <TailwindOSDemo />
          </div>
        </section>

        <section className="band ink" id="playground">
          <div className="in">
            <h2>Playground</h2>
            <p>Edit the classes and watch the Rust change. Run compiles it with rustc on the official Rust Playground and shows the output.</p>
            <Playground examples={examples.map((example) => ({ ...example, source: readExample(example.name) }))} />
          </div>
        </section>

        <section className="band bricks green">
          <div className="in start">
            <div>
              <h2>Get started</h2>
              <p>
                You need <a href="https://bun.sh">Bun</a> and <a href="https://rustup.rs">Rust</a>. Both demos are in the repository as full projects, with folders,
                modules and tests.
              </p>
              <div className="actions">
                <a className="button" href={github} target="_blank" rel="noopener noreferrer">
                  Source on GitHub
                </a>
                <Link className="button quiet" href="/syntax">
                  Learn the syntax
                </Link>
              </div>
            </div>
            <Code code={start} lang="text" label="Commands to install TailwindRS" />
          </div>
        </section>
      </main>
    </>
  )
}
