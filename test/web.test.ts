import { describe, expect, test } from 'bun:test'
import { compile, CompileError, readProject, cargoManifest } from '../src/lib'

const library = (source: string) => compile(source, { requireMain: false }).rust
const page = (body: string) => library(`<div class="function-page returns-Html"><div class="html">${body}</div></div>`)
const lines = (body: string) => page(body).split('\n').slice(2, -3).map((line) => line.trim())
const server = (routes: string, settings = 'port-3000') => compile(`<div class="app"><div class="server ${settings}">${routes}</div></div>`).rust
const home = '<div class="get-[/]"><div class="return-["hi"]"/></div>'

function failure(run: () => unknown): CompileError {
  try {
    run()
  } catch (error) {
    if (error instanceof CompileError) return error
    throw error
  }
  throw new Error('expected a compile error')
}

describe('html', () => {
  test.each([
    ['<p class="text-lg group">Hi</p>', ['_html.raw("<p class=\\"text-lg group\\">Hi</p>");']],
    ['<p>{post.title}</p>', ['_html.raw("<p>");', '_html.show(&post.title);', '_html.raw("</p>");']],
    ['{a + b}{list.length}{price:.2}', ['_html.show(&(a + b));', '_html.show(&list.len());', '_html.show(&format_args!("{price:.2}"));']],
    ['{names.join("</p>")}', ['_html.show(&names.join("</p>"));']],
    ['{{ok}} &copy; &lt;', ['_html.raw("{ok} &copy; &lt;");']],
    ['<!doctype html><br/><i/><!-- gone -->', ['_html.raw("<!doctype html><br><i></i>");']],
    ['<a href="{url}" title="{t}">', ['_html.raw("<a href=\\"");', '_html.link(&url);', '_html.raw("\\" title=\\"");', '_html.show(&t);', '_html.raw("\\">x</a>");']],
    ['<a href="/posts/{id}">', ['_html.raw("<a href=\\"/posts/");', '_html.show(&id);', '_html.raw("\\">x</a>");']],
    ['<input value={f("a > b")} checked="{on}" required>', ['_html.raw("<input value=\\"");', '_html.show(&f("a > b"));', '_html.raw("\\"");', '_html.flag("checked", on);', '_html.raw(" required>");']],
    [`<p title='say "hi"' data-x="Say [hi">x</p>`, ['_html.raw("<p title=\\"say &quot;hi&quot;\\" data-x=\\"Say [hi\\">x</p>");']],
    ['<p>a   b\n\n   c</p>', ['_html.raw("<p>a b\\n");', '_html.raw("c</p>");']],
    ['<pre>a\n   b</pre>', ['_html.raw("<pre>\\n");', '_html.raw("a\\n");', '_html.raw("   b</pre>");']],
    ['<textarea>{body}</textarea>', ['_html.raw("<textarea>\\n");', '_html.show(&body);', '_html.raw("</textarea>");']],
  ])('%s', (source, expected) => {
    expect(lines(source.startsWith('<a ') ? `${source}x</a>` : source)).toEqual(expected)
  })

  test('code goes on a template, which leaves nothing in the page', () => {
    expect(page('<template class="each-n-[1 to 3]"><b>{n}</b></template>\n<template class="if-x">a</template>\n<template class="else">b</template>')).toContain(
      '    for n in 1..=3 {\n        _html.raw("<b>");\n        _html.show(&n);\n        _html.raw("</b>");\n    }\n    if x {\n        _html.raw("a");\n    } else {\n        _html.raw("b");\n    }\n',
    )
    expect(page('<template class="switch-x"><template class="case-1">a</template><template class="default">b</template></template>')).toContain('match x {\n        1 => {\n            _html.raw("a");')
  })

  test('with a name it is a value', () => {
    expect(library('<div class="function-f"><div class="html-content"><b>x</b></div></div>')).toContain('    let content = {\n        let mut _html = web::Html::new();\n        _html.raw("<b>x</b>");\n        _html\n    };\n')
  })

  test('the word html elsewhere changes nothing', () => {
    expect(compile('<div class="app"><div class="if-[x === "my html page"]">A &amp; {b<div class="text-hi"/></div></div>').rust).toContain('        // A & {b\n        println!("hi");')
  })

  test.each([
    ['<li class="each-post-[posts]">x</li>', '`each-post-[posts]` is code, but this `<li>` is part of the page', 'inside `html`, code goes on a `<template class="each-post-[posts]">` around it'],
    ['<template class="eahc-post-[posts]">x</template>', 'unknown utility `eahc-post-[posts]`', 'did you mean `each-post-[posts]`?'],
    ['<template class="text-hi"></template>', '`text` does nothing for a page', 'in a page, write the text itself; braces show a value'],
    ['<template class="else">x</template>', '`else` must follow an `if` or `else-if` sibling', undefined],
    ['<template class="switch-x"><b>x</b></template>', 'a `switch` may only contain `case` and `default` elements', undefined],
    ['<button onclick="{x}">x</button>', '`onclick` runs code, so it cannot hold a value', undefined],
    ['<script>let x</script>', '`<script>` cannot have anything in it here', undefined],
    ['{name', 'unclosed `{`', undefined],
    ['{ }', 'empty braces', undefined],
    [' ', 'this `html` is empty', undefined],
  ])('rejects %s', (source, message, help) => {
    const error = failure(() => page(source))
    expect(error.message).toBe(message)
    if (help) expect(error.help).toBe(help)
  })

  test('errors point into the page', () => {
    const source = '<div class="function-f"><div class="html">\n<li class="card each-x-[y]">z</li></div></div>'
    const error = failure(() => library(source))
    expect(source.slice(error.offset, error.offset + error.length)).toBe('each-x-[y]')
  })
})

describe('server', () => {
  test('becomes a match on the path', () => {
    const rust = server('<div class="get-[/posts/:id] prop-id-number prop-q-[text?]"><div class="html"><b>{id}</b></div></div><div class="post-[/posts] prop-title-text"><div class="return-[title]"/></div><div class="catch-problem"><div class="return-[problem.title()]"/></div>')
    expect(rust).toContain('web::serve(\n        "127.0.0.1",\n        3000,\n        |request| match (request.method(), &request.segments()[..]) {')
    expect(rust).toContain('("GET", ["posts", id]) => {\n                let id: i32 = web::Field::from_path(id)?;\n                let q: Option<String> = web::Field::from_request(request, "q")?;')
    expect(rust).toContain('return Ok(web::Response::from(_html));')
    expect(rust).toContain('let title: &str = &<String as web::Field>::from_request(request, "title")?;\n                return Ok(web::Response::from(title));')
    expect(rust).toContain('(_, ["posts", _]) => Err(web::wrong_method("GET")),')
    expect(rust).toContain('_ => Err(web::no_page()),\n        },\n        |problem| {\n            return Ok(web::Response::from(problem.title()));')
  })

  test('without a catch, the library explains', () => {
    expect(server(home, 'port-[port] host-[0.0.0.0]')).toContain('"0.0.0.0",\n        port,')
    expect(server(home)).toContain('        web::explain,\n    );')
  })

  test('a variant leaves a route out of some builds', () => {
    const rust = server(`${home}<div class="dark:get-[/debug]"><div class="return-["x"]"/></div>`)
    expect(rust).toContain('#[cfg(debug_assertions)]\n            ("GET", ["debug"]) => {')
    expect(rust).not.toContain('(_, ["debug"])')
  })

  test.each([
    ['', 'this `server` has no routes', undefined],
    ['<div class="gte-[/]"/>', 'unknown utility `gte-[/]`', 'did you mean `get-[/]`?'],
    ['<div class="get-[posts]"/>', 'a path starts with `/`', 'did you mean `/posts`?'],
    ['<div class="get-/posts/:id"/>', 'a path with a `:` goes in brackets', 'as in `get-[/posts/:id]`'],
    ['<div class="get-[/a?b]"/>', 'a path stops before the `?`', undefined],
    ['<div class="get-[/posts/:id]"><div class="return-id"/></div>', '`:id` needs a type', 'add `prop-id-number` or `prop-id-text` to the same div'],
    ['<div class="get-[/posts/:slug] prop-slgu-text"><div class="return-1"/></div>', '`:slug` needs a type', '`prop-slgu` is not in the path; did you mean `prop-slug`?'],
    ['<div class="get-[/a/:b] prop-b-text"><div class="return-b"/></div><div class="get-[/a/new]"><div class="return-1"/></div>', '`get-[/a/new]` is never reached', '`get-[/a/:b]` comes first and answers it; put this one above it'],
    [home + home, '`get-[/]` is never reached', '`get-[/]` comes first and answers it'],
    ['<div class="get-[/]"><div class="text-hi"/></div>', '`get-[/]` never answers the browser', '`text` writes to the terminal; to show something in the browser, use `html`'],
    ['<div class="get-[/]"/>', '`get-[/]` never answers the browser', undefined],
    ['<div class="get-[/]"><div class="return"/></div>', 'the browser is waiting for an answer', undefined],
    ['<div class="text-hi"/>', 'a `server` may only contain `get`, `post` and `catch` elements', undefined],
    ['<div class="catch-a"><div class="return-1"/></div><div class="catch-b"/>', 'a `server` has one `catch`', undefined],
  ])('rejects %s', (routes, message, help) => {
    const error = failure(() => server(routes))
    expect(error.message).toBe(message)
    if (help) expect(error.help).toBe(help)
  })

  test('its settings are checked', () => {
    expect(failure(() => server(home, '')).message).toBe('this `server` needs a `port`')
    expect(failure(() => server(home, 'port-99999')).message).toBe('`99999` is not a port')
    expect(failure(() => server(home, 'port-1 port-2')).message).toBe('a `server` has one `port`')
    expect(failure(() => compile(`<div class="app">${home}</div>`)).message).toBe('`get` must be a direct child of `server`')
    expect(failure(() => compile(home)).message).toBe('`get` must be a direct child of `server`')
  })
})

test('programs know when they need the web library', () => {
  expect(compile('<div class="app"/>').web).toBeUndefined()
  const source = `<div class="app"><div class="server port-1">${home}</div></div>`
  expect(compile(source).web).toEqual({ name: 'server', offset: source.indexOf('server'), length: 6 })
})

describe('project settings', () => {
  test('a dependency can ask for features', () => {
    const project = readProject('<div class="package-a dep-b-[1]-with-[x, y] dep-c-[2]-bare-with-[z]"/>')
    expect(cargoManifest(project)).toContain('"b" = { version = "1", features = ["x","y"] }\n"c" = { version = "2", default-features = false, features = ["z"] }')
    expect(() => readProject('<div class="package-a dep-b-[1]-with"/>')).toThrow('`dep` takes 2 values, found 3')
  })

  test('only a server survives its panics', () => {
    expect(cargoManifest(readProject('<div class="package-a"/>'))).toContain('panic = "abort"')
    expect(cargoManifest(readProject('<div class="package-a dep-web-[tailwindrs]"/>'))).not.toContain('panic')
  })
})
