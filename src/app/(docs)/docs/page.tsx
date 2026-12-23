import { compile } from '@/lib'
import { Code } from '@/components/code'
import { Playground, type Example as PlaygroundExample } from '@/components/playground'
import { expressionWords, typeWords } from '@/content/words'
import { readExample } from '@/demos/sources'
import { Example, Heading, Note, Rfc, Toc, type TocEntry } from '@/components/spec'

const published = '21 December 2026'

const exampleFiles: { name: string; title: string }[] = [
  { name: 'cart', title: 'A shopping cart' },
  { name: 'brainfuck', title: 'A Brainfuck interpreter' },
  { name: 'life', title: "Conway's Game of Life" },
  { name: 'variants', title: 'Variants and !important' },
  { name: 'fizzbuzz', title: 'FizzBuzz' },
  { name: 'hello', title: 'Hello, world' },
]

const toc: TocEntry[] = [
  { id: 'intro', number: '1', title: 'Introduction', children: [{ id: 'why', number: '1.1', title: 'Why it exists' }, { id: 'goals', number: '1.2', title: 'Design goals' }] },
  { id: 'conformance', number: '2', title: 'Conformance' },
  {
    id: 'documents',
    number: '3',
    title: 'Documents',
    children: [
      { id: 'elements', number: '3.1', title: 'Elements' },
      { id: 'class-syntax', number: '3.2', title: 'Class syntax' },
      { id: 'words', number: '3.3', title: 'Types and expressions' },
      { id: 'items', number: '3.4', title: 'Items and statements' },
    ],
  },
  {
    id: 'utilities',
    number: '4',
    title: 'Utilities',
    children: [
      { id: 'functions', number: '4.1', title: 'Functions' },
      { id: 'control-flow', number: '4.2', title: 'Control flow' },
      { id: 'pattern-matching', number: '4.3', title: 'Switch' },
    ],
  },
  { id: 'variants', number: '5', title: 'Variants' },
  { id: 'important', number: '6', title: 'The important modifier' },
  { id: 'diagnostics', number: '7', title: 'Diagnostics' },
  { id: 'playground', number: '8', title: 'Interactive playground' },
  { id: 'implementation', number: '9', title: 'Implementation' },
  { id: 'security', number: '10', title: 'Security and privacy considerations' },
  { id: 'references', number: '', title: 'References' },
]

const utilityRows: { utility: string; rust: string; body: boolean; note?: string }[] = [
  { utility: 'app', rust: 'fn main() { … }', body: true, note: 'Where the program starts.' },
  { utility: 'function-{name}', rust: 'fn name() { … }', body: true, note: 'Top level, or inside methods.' },
  { utility: 'prop-{name}-{type}', rust: 'name: type', body: false, note: 'An input of a function. Repeatable, in order.' },
  { utility: 'reads-{name}-{type}', rust: 'name: &type', body: false, note: 'An input the function only looks at. reads-this is &self.' },
  { utility: 'changes-{name}-{type}', rust: 'name: &mut type', body: false, note: 'An input the function may change. changes-this is &mut self.' },
  { utility: 'returns-{type}', rust: '-> type', body: false, note: 'What a function gives back.' },
  { utility: 'const-{name}-{value}', rust: 'let name = value;', body: false, note: 'A value that never changes. At the top level it is a Rust const.' },
  { utility: 'state-{name}-{value}', rust: 'let mut name = value;', body: false, note: 'A value that can change.' },
  { utility: 'set-{name}-{value}', rust: 'name = value;', body: false, note: 'Changes a state.' },
  { utility: 'type-{type}', rust: ': type', body: false, note: 'Goes with const, state and global. Often optional.' },
  { utility: 'text-[Hi, {name}!]', rust: 'println!("Hi, {name}!");', body: false, note: 'Shows a line of text. Braces hold any expression.' },
  { utility: 'inline-[…]', rust: 'print!("…");', body: false, note: 'The same, without a new line.' },
  { utility: 'warn-[…]', rust: 'eprintln!("…");', body: false, note: 'The same, to the error output.' },
  { utility: 'run-[expression]', rust: 'expression;', body: false, note: 'Calls something.' },
  { utility: 'if-{condition}', rust: 'if condition { … }', body: true },
  { utility: 'else-if-{condition}', rust: '} else if condition { … }', body: true, note: 'Next sibling of if or else-if.' },
  { utility: 'else', rust: '} else { … }', body: true, note: 'Next sibling of if or else-if.' },
  { utility: 'each-{item}-[list]', rust: 'for item in list { … }', body: true, note: 'each-n-[1 to 10] counts, and includes the 10.' },
  { utility: 'repeat-{times}', rust: 'for _ in 0..times { … }', body: true },
  { utility: 'while-{condition}', rust: 'while condition { … }', body: true },
  { utility: 'forever', rust: 'loop { … }', body: true },
  { utility: 'switch-{value}', rust: 'match value { … }', body: true, note: 'Children are case and default.' },
  { utility: 'case-{pattern}', rust: 'pattern => { … }', body: true, note: 'Child of switch. No break needed.' },
  { utility: 'default', rust: '_ => { … }', body: true, note: 'Child of switch.' },
  { utility: 'break, break-{value}', rust: 'break; break value;', body: false, note: 'Stops a loop.' },
  { utility: 'continue', rust: 'continue;', body: false },
  { utility: 'return, return-{value}', rust: 'return; return value;', body: false },
  { utility: 'group', rust: '{ … }', body: true, note: 'Useful with variants.' },
  { utility: 'object-{Name}', rust: 'struct Name { … }', body: true, note: 'Children are has elements.' },
  { utility: 'has-{name}-{type}', rust: 'name: type,', body: false, note: 'Child of object.' },
  { utility: 'options-{Name}', rust: 'enum Name { … }', body: true, note: 'One of several choices. Children are option elements.' },
  { utility: 'option-{Name}', rust: 'Name,', body: false, note: 'Child of options. Data goes in brackets: option-[Circle(number)].' },
  { utility: 'methods-{Name}', rust: 'impl Name { … }', body: true, note: 'Children are function and const. Also methods-[Interface for Name].' },
  { utility: 'interface-{Name}', rust: 'trait Name { … }', body: true, note: 'A function without children is a signature.' },
  { utility: 'can-{ability}', rust: '#[derive(…)]', body: false, note: 'Goes with object and options: copy, clone, compare, print, default, or a Rust name.' },
  { utility: 'server', rust: 'web::serve(…);', body: true, note: 'Answers browsers. Children are get, post and catch. Needs a project with dep-web-[tailwindrs].' },
  { utility: 'port-{number}', rust: '3000', body: false, note: 'Goes with server. Required.' },
  { utility: 'host-[address]', rust: '"127.0.0.1"', body: false, note: 'Goes with server. Without it, only your own computer can connect.' },
  { utility: 'get-[/path/:name]', rust: '("GET", ["path", name]) => { … }', body: true, note: 'Child of server. Shows something.' },
  { utility: 'post-[/path]', rust: '("POST", ["path"]) => { … }', body: true, note: 'Child of server. Changes something.' },
  { utility: 'catch-{problem}', rust: '|problem| { … }', body: true, note: 'Child of server. The page for everything that goes wrong.' },
  { utility: 'html, html-{name}', rust: 'return html; let name = html;', body: true, note: 'Its children are a real page. Braces show a value, escaped unless it is already Html, and a template holds code.' },
  { utility: 'import-[path]', rust: 'use path;', body: false, note: 'Top level only.' },
  { utility: 'module-{name}', rust: 'mod name;', body: true, note: 'Another file. With children, an inline module.' },
  { utility: 'export', rust: 'pub', body: false, note: 'Lets other files use it.' },
  { utility: 'test-{name}', rust: '#[test] fn name() { … }', body: true, note: 'Runs with tailwindrs test.' },
  { utility: 'alias-{Name}-{type}', rust: 'type Name = type;', body: false },
  { utility: 'global-{NAME}-{value}', rust: 'static NAME: T = value;', body: false, note: 'With changeable, static mut.' },
  { utility: 'expose', rust: '#[unsafe(no_mangle)] pub extern "C"', body: false, note: 'Lets JavaScript call a function in WebAssembly.' },
  { utility: 'attr-[attribute]', rust: '#[attribute]', body: false, note: 'Any Rust attribute.' },
  { utility: 'crate-[attribute]', rust: '#![attribute]', body: false, note: 'crate-[no_main] drops the need for app.' },
  { utility: 'extern-{crate}', rust: 'extern crate name;', body: false, note: 'Top level only.' },
  { utility: 'asm-["…"]', rust: 'core::arch::global_asm!("…");', body: false, note: 'Top level only.' },
]

const variantRows: { variant: string; cfg: string; rationale: string }[] = [
  { variant: 'debug:', cfg: 'debug_assertions', rationale: 'Debug builds.' },
  { variant: 'release:', cfg: 'not(debug_assertions)', rationale: 'Release builds.' },
  { variant: 'dark:', cfg: 'debug_assertions', rationale: 'Debugging happens at night.' },
  { variant: 'light:', cfg: 'not(debug_assertions)', rationale: 'Shipping happens in daylight.' },
  { variant: 'sm:', cfg: 'target_pointer_width = "16"', rationale: 'Small screens, small words.' },
  { variant: 'md:', cfg: 'target_pointer_width = "32"', rationale: 'Medium.' },
  { variant: 'lg:', cfg: 'target_pointer_width = "64"', rationale: 'Large. Most laptops.' },
  { variant: 'linux: macos: windows: ios: android: freebsd:', cfg: 'target_os = "…"', rationale: 'The platform.' },
  { variant: 'unix:', cfg: 'unix', rationale: 'Any Unix.' },
  { variant: 'wasm:', cfg: 'target_arch = "wasm32"', rationale: 'The browser, again.' },
  { variant: 'test:', cfg: 'test', rationale: 'Test builds.' },
  { variant: '[feature=name]:', cfg: 'feature = "name"', rationale: 'A Cargo feature.' },
  { variant: '[predicate]:', cfg: 'predicate', rationale: 'Any cfg predicate, verbatim.' },
]

const hello = `<div class="app">
  <div class="const-name-["world"]"></div>
  <div class="text-[Hello, {name}!]"></div>
</div>`

const functions = `<div class="function-gcd prop-a-number prop-b-number returns-number">
  <div class="if-[b == 0]">
    <div class="return-a"></div>
  </div>
  <div class="return-[gcd(b, a % b)]"></div>
</div>`

const chain = `<div class="each-n-[1 to 15]">
  <div class="if-[n % 15 == 0]"><div class="text-[FizzBuzz]"></div></div>
  <div class="else-if-[n % 3 == 0]"><div class="text-[Fizz]"></div></div>
  <div class="else-if-[n % 5 == 0]"><div class="text-[Buzz]"></div></div>
  <div class="else"><div class="text-{n}"></div></div>
</div>`

const matching = `<div class="switch-[code[pc]]">
  <div class="case-[b'+']">
    <div class="set-[tape[pointer]]-[tape[pointer].wrapping_add(1)]"></div>
  </div>
  <div class="case-[b'[' if tape[pointer] == 0]">
    <div class="set-pc-[jumps[&pc]]"></div>
  </div>
  <div class="default"></div>
</div>`

const variantSource = `<div class="app">
  <div class="dark:text-[a debug build]"></div>
  <div class="light:text-[a release build]"></div>
  <div class="lg:debug:group">
    <div class="text-[64-bit and debug]"></div>
  </div>
</div>`

const importantSource = `<div class="const-pointer-[&value as *const i32]"></div>
<div class="!const-read-[*pointer]"></div>`

const diagnosticSource = `<div class="app">
  <div class="txt-hello"></div>
</div>`

const diagnosticOutput = `error: unknown utility \`txt-hello\`
 --> main.html:2:15
  |
2 |   <div class="txt-hello"></div>
  |               ^^^^^^^^^
  = help: did you mean \`text-hello\`?`

const rustcOutput = `error[E0277]: cannot add \`&str\` to \`u8\`
 --> types.html:3 (target/tailwindrs/types.rs:2:17)
  |
2 |     let x = 1u8 + "two";
  |                 ^ no implementation for \`u8 + &str\``

const grammar = `class     = token *( 1*WSP token )
token     = *( variant ":" ) [ "!" ] utility
variant   = name / "[" arbitrary "]"
utility   = name *( "-" value )
value     = word / "[" arbitrary "]"
word      = 1*( ALPHA / DIGIT / "_" / "." / "*" / "&" / "'" / "(" / ")" )
arbitrary = *( balanced-brackets / string / char / other )`

function rustOf(source: string): string {
  return compile(source).rust
}

export default function Page() {
  const examples: PlaygroundExample[] = exampleFiles.map((example) => ({ ...example, source: readExample(example.name) }))

  return (
    <div className="spec-page">
      <Toc entries={toc} />
      <main className="spec">
        <header className="head">
          <p className="head-meta" aria-hidden="true">
            Utility-First Programming
          </p>
          <h1 id="title">TailwindRS</h1>
          <p className="subtitle">Utility classes that compile to Rust</p>
          <p className="status-line">
            Candidate Recommendation Snapshot, <time dateTime="2026-12-21">{published}</time>
          </p>
          <details className="head-details" open>
            <summary>More details about this document</summary>
            <dl>
              <dt>This version:</dt>
              <dd>
                <a href="https://github.com/mmarinovic/tailwindrs" target="_blank" rel="noopener noreferrer">
                  https://github.com/mmarinovic/tailwindrs
                </a>
              </dd>
              <dt>Implementation:</dt>
              <dd>
                <code>tailwindrs</code> 0.1.0, the reference compiler, written in TypeScript. It is running on this page.
              </dd>
              <dt>Editor:</dt>
              <dd>Marko Marinović (independent)</dd>
              <dt>Feedback:</dt>
              <dd>
                <a href="https://github.com/mmarinovic/tailwindrs/issues" target="_blank" rel="noopener noreferrer">
                  GitHub issues
                </a>
                . Please include the program and the expected Rust.
              </dd>
            </dl>
          </details>
          <p className="copyright">
            Copyright © 2026 Marko Marinović. Published under the MIT License. This is not a W3C document.
          </p>
          <hr />
        </header>

        <section id="abstract">
          <h2 className="no-num">Abstract</h2>
          <p>
            TailwindRS is a programming language whose programs are HTML documents and whose statements are utility classes. A conforming compiler translates
            the document to Rust. Variants such as <code>debug:</code> and <code>lg:</code> become conditional compilation. The result is compiled by{' '}
            <code>rustc</code> and runs at native speed.
          </p>
        </section>

        <section id="status">
          <h2 className="no-num">Status of This Document</h2>
          <p>
            <em>This section describes the status of this document at the time of its publication.</em>
          </p>
          <p>This document describes version 0.1.0 of the language, as implemented by the reference compiler linked above. It may change.</p>
        </section>

        <section>
          <Heading level={2} id="intro" number="1">
            Introduction
          </Heading>
          <p className="informative">This section is non-normative.</p>
          <p>
            Tailwind CSS replaced stylesheets with a list of classes on the element. TailwindRS does the same for programs, and compiles them to Rust.
          </p>
          <p>A TailwindRS program is an HTML document. Each element holds at most one statement, written as a utility class.</p>
          <Example number={1} title="Hello, world">
            <Code code={hello} lang="html" label="TailwindRS source" />
            <p className="example-caption">A conforming compiler produces the following Rust.</p>
            <Code code={rustOf(hello)} lang="rust" label="Generated Rust" />
          </Example>
          <section>
            <Heading level={3} id="why" number="1.1">
              Why it exists
            </Heading>
            <p>
              More and more people want to use Rust, and many of them come from the front end and have never written any. TailwindRS lets them start with what
              they know: HTML, utility classes and a few words from JavaScript. Rust still checks the program underneath, so mistakes with memory are caught
              before it runs. It is also meant to be fun.
            </p>
          </section>
          <section>
            <Heading level={3} id="goals" number="1.2">
              Design goals
            </Heading>
            <ol>
              <li>Everything is a div. The tag name carries no meaning, so no tag can be used wrongly.</li>
              <li>The words come from HTML, CSS and JavaScript. Nobody has to know Rust to read a program.</li>
              <li>One statement per element, as with one display per element.</li>
              <li>The generated Rust is the Rust a person would write, and compiles without warnings.</li>
              <li>Errors are as precise as rustc&apos;s, and point at the class that caused them.</li>
              <li>Programs are serious. Section 8 contains a Brainfuck interpreter and the Game of Life.</li>
            </ol>
          </section>
        </section>

        <section>
          <Heading level={2} id="conformance" number="2">
            Conformance
          </Heading>
          <p>
            As well as sections marked as non-normative, all examples and notes in this specification are non-normative. Everything else is normative.
          </p>
          <p>
            The key words <Rfc>MUST</Rfc>, <Rfc>MUST NOT</Rfc>, <Rfc>SHOULD</Rfc> and <Rfc>MAY</Rfc> are to be interpreted as described in [
            <a href="#biblio-rfc2119">RFC2119</a>] and [<a href="#biblio-rfc8174">RFC8174</a>] when, and only when, they appear in capitals.
          </p>
          <p>
            A <dfn>conforming compiler</dfn> accepts every document that this specification defines, rejects every other document with a diagnostic, and emits
            Rust that is equivalent to the mappings in sections 4 to 6.
          </p>
        </section>

        <section>
          <Heading level={2} id="documents" number="3">
            Documents
          </Heading>
          <section>
            <Heading level={3} id="elements" number="3.1">
              Elements
            </Heading>
            <p>
              Any element <Rfc>MAY</Rfc> carry a <code>class</code> attribute. The tag name has no meaning, except inside an <code>html</code> element, and authors <Rfc>SHOULD</Rfc> use <code>div</code>.
              Other attributes are ignored.
            </p>
            <p>
              An element without a <code>class</code> is <dfn>transparent</dfn>. Its children are processed as if they were children of its parent. This is
              useful for layout, which TailwindRS does not have.
            </p>
            <p>
              Text is not ignored. Each non-empty line of text becomes a Rust line comment at the same position. A program can explain itself in its own markup.
            </p>
          </section>
          <section>
            <Heading level={3} id="class-syntax" number="3.2">
              Class syntax
            </Heading>
            <p>A class attribute is a list of tokens. In ABNF [<a href="#biblio-rfc5234">RFC5234</a>]:</p>
            <Code code={grammar} lang="text" label="Class grammar" />
            <p>
              An <dfn>arbitrary value</dfn> is written in square brackets, exactly as in Tailwind. It holds an expression, described in the next section. Brackets nest. Brackets
              inside Rust string and character literals do not count, so <code>{"case-[b']']"}</code> is one token.
            </p>
            <Note>
              Unlike Tailwind, an arbitrary value <Rfc>MAY</Rfc> contain spaces and double quotes. The TailwindRS parser is bracket-aware and reads{' '}
              <code>{'class="run-[say("hi")]"'}</code> as one attribute. Browsers disagree. Browsers are not the target.
            </Note>
            <p>
              Inside a value, the entities <code>&amp;lt;</code>, <code>&amp;gt;</code>, <code>&amp;amp;</code> and <code>&amp;quot;</code> are decoded, for
              authors who want their programs to validate.
            </p>
          </section>
          <section>
            <Heading level={3} id="words" number="3.3">
              Types and expressions
            </Heading>
            <p>
              Types and expressions use familiar words, which the compiler translates. Anything else in brackets is passed to Rust as it is, so every Rust type,
              function and library is available.
            </p>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">TailwindRS</th>
                    <th scope="col">Rust</th>
                  </tr>
                </thead>
                <tbody>
                  {[...typeWords, ...expressionWords].map(([word, rust]) => (
                    <tr key={word}>
                      <td>
                        <code>{word}</code>
                      </td>
                      <td>
                        <code>{rust}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              In <code>text</code>, <code>inline</code> and <code>warn</code>, the value is the text itself, and braces hold expressions, as in JSX. Write{' '}
              <code>{'{{'}</code> for a brace.
            </p>
          </section>
          <section>
            <Heading level={3} id="items" number="3.4">
              Items and statements
            </Heading>
            <p>
              Top-level elements <Rfc>MUST</Rfc> be items, such as <code>function</code>, <code>object</code>, <code>import</code> or <code>const</code>. Elements inside a function body{' '}
              <Rfc>MUST</Rfc> be statements. A document <Rfc>MUST</Rfc> contain an element with the class <code>app</code>.
            </p>
            <p>
              An element <Rfc>MUST NOT</Rfc> carry two statements. Two statement utilities on one element are reported as a conflict, the way two{' '}
              <code>display</code> utilities would be.
            </p>
          </section>
        </section>

        <section>
          <Heading level={2} id="utilities" number="4">
            Utilities
          </Heading>
          <p>
            The complete set of utilities follows. A value in braces is a word or an arbitrary value. An ellipsis stands for the element&apos;s children.
          </p>
          <div className="table-wrap">
            <table className="data">
              <caption>
                <span className="fig-label">Table 1.</span> Utilities and the Rust they produce.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Utility</th>
                  <th scope="col">Rust</th>
                  <th scope="col">Body</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {utilityRows.map((row) => (
                  <tr key={row.utility}>
                    <td>
                      <code>{row.utility}</code>
                    </td>
                    <td>
                      <code>{row.rust}</code>
                    </td>
                    <td>{row.body ? 'Yes' : 'No'}</td>
                    <td>{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <section>
            <Heading level={3} id="functions" number="4.1">
              Functions
            </Heading>
            <p>
              A function is an element with <code>function-{'{name}'}</code>. Its inputs are <code>prop</code>, <code>reads</code> and <code>changes</code> classes on
              the same element, in order: one it owns, one it only looks at, and one it may change. <code>returns</code> gives the type of the result. Its body
              is its children.
            </p>
            <Example number={2} title="Euclid, in utility classes">
              <Code code={functions} lang="html" label="TailwindRS source" />
              <Code code={rustOf(`${functions}\n<div class="app"></div>`).replace(/\n\nfn main\(\) \{\n\}\n$/, '\n')} lang="rust" label="Generated Rust" />
            </Example>
          </section>
          <section>
            <Heading level={3} id="control-flow" number="4.2">
              Control flow
            </Heading>
            <p>
              An <code>else-if</code> or <code>else</code> element <Rfc>MUST</Rfc> be the next element sibling of an <code>if</code> or{' '}
              <code>else-if</code>. Together they form one chain and compile to one Rust <code>if</code> expression.
            </p>
            <Example number={3} title="FizzBuzz">
              <Code code={chain} lang="html" label="TailwindRS source" />
              <Code code={rustOf(`<div class="app">\n${chain}\n</div>`)} lang="rust" label="Generated Rust" />
            </Example>
          </section>
          <section>
            <Heading level={3} id="pattern-matching" number="4.3">
              Switch
            </Heading>
            <p>
              The children of a <code>switch</code> element <Rfc>MUST</Rfc> be <code>case</code> or <code>default</code> elements. A case pattern is any Rust pattern, guard included.
              An empty case compiles to an empty arm.
            </p>
            <Example number={4} title="From the Brainfuck interpreter">
              <Code code={matching} lang="html" label="TailwindRS source" />
            </Example>
          </section>
        </section>

        <section>
          <Heading level={2} id="variants" number="5">
            Variants
          </Heading>
          <p>
            In Tailwind, a variant applies a utility under a condition, such as a screen size or a colour scheme. In TailwindRS, a variant applies a statement
            under a compile-time condition. Each variant compiles to a Rust <code>#[cfg]</code> attribute on the statement or item.
          </p>
          <div className="table-wrap">
            <table className="data">
              <caption>
                <span className="fig-label">Table 2.</span> Variants and the configuration predicates they compile to.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Variant</th>
                  <th scope="col">Predicate</th>
                  <th scope="col">Rationale</th>
                </tr>
              </thead>
              <tbody>
                {variantRows.map((row) => (
                  <tr key={row.variant}>
                    <td>
                      <code>{row.variant}</code>
                    </td>
                    <td>
                      <code>{row.cfg}</code>
                    </td>
                    <td>{row.rationale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Variants stack. <code>lg:debug:</code> compiles to <code>all(target_pointer_width = &quot;64&quot;, debug_assertions)</code>. A variant on an{' '}
            <code>if</code> applies to the whole chain. A variant on an <code>else</code> is an error, because it would split the chain.
          </p>
          <Example number={5} title="Responsive Rust">
            <Code code={variantSource} lang="html" label="TailwindRS source" />
            <Code code={rustOf(variantSource)} lang="rust" label="Generated Rust" />
          </Example>
          <Note>
            The playground in section 8 has a profile switch. Run the variants example in debug, then in release, and watch the output change.
          </Note>
        </section>

        <section>
          <Heading level={2} id="important" number="6">
            The important modifier
          </Heading>
          <p>
            A utility prefixed with <code>!</code> is <dfn>important</dfn>. On a <code>const</code> or <code>state</code>, the value is evaluated in an <code>unsafe</code> block. On
            any other statement, the statement is wrapped in one. On a function, the function is declared <code>unsafe fn</code>.
          </p>
          <Example number={6} title="Reading through a raw pointer">
            <Code code={importantSource} lang="html" label="TailwindRS source" />
            <Code code={'let pointer = &value as *const i32;\nlet read = unsafe { *pointer };'} lang="rust" label="Generated Rust" />
          </Example>
          <Note kind="warning">
            Important statements skip the checks that make Rust safe. Use them as sparingly as <code>!important</code> in CSS.
          </Note>
        </section>

        <section>
          <Heading level={2} id="diagnostics" number="7">
            Diagnostics
          </Heading>
          <p>
            A conforming compiler <Rfc>MUST</Rfc> reject an invalid document with a diagnostic that names the file, line and column, and underlines the
            offending class. It <Rfc>SHOULD</Rfc> suggest a correction.
          </p>
          <Example number={7} title="A typo">
            <Code code={diagnosticSource} lang="html" label="TailwindRS source" />
            <Code code={diagnosticOutput} lang="text" label="Diagnostic" />
          </Example>
          <p>
            Errors that only Rust can find, such as type errors, are reported by <code>rustc</code>. The compiler keeps a map from each generated line to its
            source line and rewrites every location in rustc&apos;s output to point back at the HTML.
          </p>
          <Example number={8} title="A type error, mapped back to line 3 of the document">
            <Code code={rustcOutput} lang="text" label="Diagnostic" />
          </Example>
        </section>

        <section>
          <Heading level={2} id="playground" number="8">
            Interactive playground
          </Heading>
          <p className="informative">This section is non-normative, and interactive.</p>
          <p>
            Edit any program below. The Rust on the right is regenerated on every keystroke. Choose a profile and press Run to compile and execute it. The
            Brainfuck interpreter prints its instruction count to standard error in debug builds only.
          </p>
          <Playground examples={examples}>
            <span className="fig-label">Figure 1.</span> The reference implementation, running in this document. Compilation to Rust happens in the browser. Run
            sends the generated Rust to the official Rust Playground, which compiles it with <code>rustc</code> stable and runs it.
          </Playground>
        </section>

        <section>
          <Heading level={2} id="implementation" number="9">
            Implementation
          </Heading>
          <p>
            The reference implementation is about a thousand lines of TypeScript with no runtime dependencies. It has four stages: an HTML parser that
            understands brackets, a class tokenizer, a utility parser, and a Rust emitter that records a source map. A command-line interface,{' '}
            <code>tailwindrs</code>, compiles a document with the local <code>rustc</code>.
          </p>
          <Code code={'$ tailwindrs run examples/life.html\n$ tailwindrs build examples/brainfuck.html --release\n$ tailwindrs emit examples/hello.html > hello.rs\n$ tailwindrs run examples/divgeon --release'} lang="text" label="Command line" />
          <p>
            The test suite compiles every example with <code>rustc -D warnings</code>, runs it in debug and release builds, and compares the output byte for
            byte. It also covers every utility, every variant and every diagnostic in this document.
          </p>
        </section>

        <section>
          <Heading level={2} id="security" number="10">
            Security and privacy considerations
          </Heading>
          <p>
            A TailwindRS program can do anything a Rust program can do. Authors <Rfc>SHOULD NOT</Rfc> run programs they have not read, in any language.
          </p>
          <p>
            The playground sends the generated Rust to the Rust Playground at <code>play.rust-lang.org</code>, which compiles and runs it in a sandbox. Nothing
            else is sent, and nothing is stored. Shared links keep the program in the URL fragment, which browsers do not send to servers.
          </p>
        </section>

        <section id="references">
          <h2 className="no-num">References</h2>
          <h3 className="no-num">Normative references</h3>
          <dl className="biblio">
            <dt id="biblio-html">[HTML]</dt>
            <dd>
              <a href="https://html.spec.whatwg.org/multipage/" target="_blank" rel="noopener noreferrer">
                HTML Standard
              </a>
              . WHATWG. Living Standard.
            </dd>
            <dt id="biblio-rust">[RUST]</dt>
            <dd>
              <a href="https://doc.rust-lang.org/reference/" target="_blank" rel="noopener noreferrer">
                The Rust Reference
              </a>
              . The Rust Project. Edition 2024.
            </dd>
            <dt id="biblio-rfc2119">[RFC2119]</dt>
            <dd>
              S. Bradner.{' '}
              <a href="https://www.rfc-editor.org/rfc/rfc2119" target="_blank" rel="noopener noreferrer">
                Key words for use in RFCs to Indicate Requirement Levels
              </a>
              . March 1997. Best Current Practice.
            </dd>
            <dt id="biblio-rfc5234">[RFC5234]</dt>
            <dd>
              D. Crocker, P. Overell.{' '}
              <a href="https://www.rfc-editor.org/rfc/rfc5234" target="_blank" rel="noopener noreferrer">
                Augmented BNF for Syntax Specifications: ABNF
              </a>
              . January 2008. Internet Standard.
            </dd>
            <dt id="biblio-rfc8174">[RFC8174]</dt>
            <dd>
              B. Leiba.{' '}
              <a href="https://www.rfc-editor.org/rfc/rfc8174" target="_blank" rel="noopener noreferrer">
                Ambiguity of Uppercase vs Lowercase in RFC 2119 Key Words
              </a>
              . May 2017. Best Current Practice.
            </dd>
          </dl>
          <h3 className="no-num">Informative references</h3>
          <dl className="biblio">
            <dt id="biblio-tailwindcss">[TAILWINDCSS]</dt>
            <dd>
              <a href="https://tailwindcss.com/docs" target="_blank" rel="noopener noreferrer">
                Tailwind CSS documentation
              </a>
              . Tailwind Labs.
            </dd>
            <dt id="biblio-playground">[PLAYGROUND]</dt>
            <dd>
              <a href="https://play.rust-lang.org" target="_blank" rel="noopener noreferrer">
                The Rust Playground
              </a>
              . The Rust Project.
            </dd>
          </dl>
        </section>
      </main>
    </div>
  )
}
