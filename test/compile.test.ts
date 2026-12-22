import { describe, expect, test } from 'bun:test'
import { cargoManifest, compile, CompileError, formatError, readProject, remapDiagnostics } from '../src/lib'
import { parseUtility, tokenizeClass } from '../src/lib/classes'
import { parseHtml } from '../src/lib/html'

const main = (body: string) => `<div class="app">\n${body}\n</div>\n`
const rust = (source: string) => compile(source).rust
const library = (source: string) => compile(source, { requireMain: false }).rust

function failure(source: string): CompileError {
  try {
    compile(source)
  } catch (error) {
    if (error instanceof CompileError) return error
    throw error
  }
  throw new Error('expected a compile error')
}

describe('class tokenizer', () => {
  test('splits on whitespace outside brackets', () => {
    const tokens = tokenizeClass('const-x-[a + b]  export\ttype-[u8[]]', 10)
    expect(tokens.map((token) => token.text)).toEqual(['const-x-[a + b]', 'export', 'type-[u8[]]'])
    expect(tokens.map((token) => token.offset)).toEqual([10, 27, 34])
  })

  test('brackets inside string and char literals do not close the value', () => {
    const tokens = tokenizeClass(`case-[b']'] text-["[{x}]"] set-c-[']']`, 0)
    expect(tokens.map((token) => token.text)).toEqual([`case-[b']']`, 'text-["[{x}]"]', `set-c-[']']`])
  })

  test('nested brackets stay together', () => {
    expect(tokenizeClass('const-g-[[[false; W]; H]]', 0).map((token) => token.text)).toEqual(['const-g-[[[false; W]; H]]'])
  })

  test('reports an unclosed bracket at its position', () => {
    expect(() => tokenizeClass('const-x-[1 + 2', 5)).toThrow(CompileError)
  })
})

describe('utility parser', () => {
  test('reads variants, important and values', () => {
    const utility = parseUtility({ text: 'lg:debug:!const-x-[a::b()]', offset: 0 })
    expect(utility.variants).toEqual(['lg', 'debug'])
    expect(utility.important).toBe(true)
    expect(utility.name).toBe('const')
    expect(utility.args.map((arg) => arg.text)).toEqual(['x', 'a::b()'])
  })

  test('prefers the longest utility name', () => {
    expect(parseUtility({ text: 'else-if-[x]', offset: 0 }).name).toBe('else-if')
    expect(parseUtility({ text: 'export', offset: 0 }).name).toBe('export')
    expect(parseUtility({ text: 'return-x', offset: 0 }).name).toBe('return')
    expect(parseUtility({ text: 'returns-u8', offset: 0 }).name).toBe('returns')
  })

  test('decodes HTML entities inside values', () => {
    expect(parseUtility({ text: 'if-[a &lt; b &amp;&amp; c]', offset: 0 }).args[0].text).toBe('a < b && c')
  })

  test('path separators are not variants', () => {
    const utility = parseUtility({ text: 'run-std::process::exit(0)', offset: 0 })
    expect(utility.variants).toEqual([])
    expect(utility.args[0].text).toBe('std::process::exit(0)')
  })

  test('arbitrary variants keep their brackets', () => {
    expect(parseUtility({ text: '[feature=fast]:text-x', offset: 0 }).variants).toEqual(['[feature=fast]'])
  })
})

describe('html parser', () => {
  test('quotes inside brackets do not end the attribute', () => {
    const [element] = parseHtml('<div class="run-[say("hi")]"></div>')
    expect(element.kind === 'element' && element.classValue).toBe('run-[say("hi")]')
  })

  test('skips comments and doctypes, keeps text', () => {
    const nodes = parseHtml('<!doctype html><!-- note --><p class="x">hello</p>')
    expect(nodes).toHaveLength(1)
    const [p] = nodes
    expect(p.kind === 'element' && p.children[0]).toMatchObject({ kind: 'text', text: 'hello' })
  })

  test('self-closing and void elements have no children', () => {
    const nodes = parseHtml('<div class="a" /><br><span class="b"></span>')
    expect(nodes.map((node) => node.kind === 'element' && node.tag)).toEqual(['div', 'br', 'span'])
  })

  test('mismatched closing tags are errors', () => {
    expect(() => parseHtml('<div><span></div>')).toThrow('expected `</span>`, found `</div>`')
    expect(() => parseHtml('<div>')).toThrow('is never closed')
    expect(() => parseHtml('</div>')).toThrow('has no opening tag')
    expect(() => parseHtml('<div>a < b</div>')).toThrow('stray `<`')
  })
})

describe('compiler', () => {
  test('compiles hello world', () => {
    expect(rust(main('<div class="const-name-["world"]"></div><div class="text-[Hello, {name}!]"></div>'))).toBe(
      'fn main() {\n    let name = "world";\n    println!("Hello, {name}!");\n}\n',
    )
  })

  test.each([
    ['text-hello', 'println!("hello");'],
    ['text', 'println!();'],
    ['text-{n}', 'println!("{n}");'],
    ['text-[Hello, {name}!]', 'println!("Hello, {name}!");'],
    ['text-["Hello, {name}!"]', 'println!("Hello, {name}!");'],
    ['text-[{a + b} of {list.length}]', 'println!("{} of {}", a + b, list.len());'],
    ['text-[{this.name}]', 'println!("{}", self.name);'],
    ['text-[{price:.2} {items:?} {a::b():>4}]', 'println!("{price:.2} {items:?} {:>4}", a::b());'],
    ['text-[She said "hi", {{ok}}]', 'println!("She said \\"hi\\", {{ok}}");'],
    ['text-[{names.join(", ")}]', 'println!("{}", names.join(", "));'],
    ["text-[Don't stop]", 'println!("Don\'t stop");'],
    ['inline-[{a}]', 'print!("{a}");'],
    ['warn-[careful]', 'eprintln!("careful");'],
  ])('%s shows text', (source, expected) => {
    expect(rust(main(`<div class="${source}"/>`))).toContain(`    ${expected}\n`)
  })

  test.each([
    ['set-x-[a === b && c !== d]', 'x = a == b && c != d;'],
    ['set-this.lives-[this.list.length]', 'self.lives = self.list.len();'],
    ['set-x-["this === that"]', 'x = "this === that";'],
    ['set-x-[`Hi ${name}, {n + 1}`]', 'x = format!("Hi {name}, {}", n + 1);'],
    ['run-[list.push(this)]', 'list.push(self);'],
    ['const-x-hi type-text', 'let x: String = hi;'],
    ['state-x-["hi"] type-text', 'let mut x: String = String::from("hi");'],
    ['const-list-[vec![]] type-[number[]]', 'let list: Vec<i32> = vec![];'],
    ['const-x-y type-[text?]', 'let x: Option<String> = y;'],
    ['const-x-y type-[Map<text, number[][]>]', 'let x: Map<String, Vec<Vec<i32>>> = y;'],
    ['const-x-y type-[(number, boolean)[]]', 'let x: Vec<(i32, bool)> = y;'],
    ['const-x-y type-[[decimal; 3]]', 'let x: [f64; 3] = y;'],
    ['const-x-y type-[(text, u8[]?)]', 'let x: (String, Option<Vec<u8>>) = y;'],
  ])('%s reads like JavaScript', (source, expected) => {
    expect(rust(main(`<div class="${source}"/>`))).toContain(`    ${expected}\n`)
  })

  test('props are owned, read or changed', () => {
    expect(library('<div class="function-add prop-label-text reads-list-[number[]] reads-shop-Shop changes-total-number returns-text"><div class="return-["done"]"/></div>')).toBe(
      'fn add(label: &str, list: &[i32], shop: &Shop, total: &mut i32) -> String {\n    return String::from("done");\n}\n',
    )
  })

  test('each counts, repeat repeats', () => {
    expect(rust(main('<div class="each-n-[1 to 3]"/><div class="repeat-3"/>'))).toContain('for n in 1..=3 {\n    }\n    for _ in 0..3 {\n    }')
    expect(rust(main('<div class="each-s-[["a to b", "c"]]"/>'))).toContain('for s in ["a to b", "c"] {')
  })

  test('plain constants know their type', () => {
    expect(library('<div class="const-A-1"/><div class="const-B-[1.5]"/><div class="const-C-true"/><div class="const-D-["hi"]"/>')).toBe(
      'const A: i32 = 1;\nconst B: f64 = 1.5;\nconst C: bool = true;\nconst D: &str = "hi";\n',
    )
  })

  test('functions take arguments, return types and pub', () => {
    const source = '<div class="export function-add prop-a-number prop-b-number returns-number"><div class="return-[a + b]"></div></div>' + main('')
    expect(rust(source)).toContain('pub fn add(a: i32, b: i32) -> i32 {\n    return a + b;\n}')
  })

  test('let accepts mut and a type', () => {
    expect(rust(main('<div class="state-v-[Vec::new()] type-[u8[]]"></div>'))).toContain('let mut v: Vec<u8> = Vec::new();')
  })

  test('if, else-if and else form one chain', () => {
    const output = rust(
      main(`
      <div class="if-[x > 0]"><div class="text-[pos]"></div></div>
      <div class="else-if-[x < 0]"><div class="text-[neg]"></div></div>
      <div class="else"><div class="text-[zero]"></div></div>`),
    )
    expect(output).toContain('if x > 0 {\n        println!("pos");\n    } else if x < 0 {\n        println!("neg");\n    } else {\n        println!("zero");\n    }')
  })

  test('loops, match and blocks nest', () => {
    const output = rust(
      main(`
      <div class="each-i-[0..3]"><div class="while-[true]"><div class="break"></div></div></div>
      <div class="forever"><div class="break-[42]"></div></div>
      <div class="switch-x"><div class="case-[1 | 2]"><div class="continue"></div></div><div class="default"></div></div>
      <div class="group"><div class="run-[f()]"></div></div>`),
    )
    expect(output).toContain('for i in 0..3 {\n        while true {\n            break;\n        }\n    }')
    expect(output).toContain('loop {\n        break 42;\n    }')
    expect(output).toContain('match x {\n        1 | 2 => {\n            continue;\n        }\n        _ => {\n        }\n    }')
    expect(output).toContain('{\n        f();\n    }')
  })

  test('elements without classes are transparent', () => {
    expect(rust(main('<section><div><div class="text-{x}"></div></div></section>'))).toContain('    println!("{x}");')
  })

  test('text becomes comments', () => {
    expect(rust(main('Explain this.\n  And this.\n<div class="text-{x}"></div>'))).toContain('    // Explain this.\n    // And this.\n')
  })

  test('use and const are items', () => {
    const output = rust('<div class="import-[std::fmt::Write]"></div><div class="export const-LIMIT-[1 << 10] type-usize"></div>' + main(''))
    expect(output.startsWith('use std::fmt::Write;\npub const LIMIT: usize = 1 << 10;\n')).toBe(true)
  })
})

const cfg = (variant: string) => rust(main(`<div class="${variant}:text-{x}"></div>`)).split('\n')[1].trim()

describe('items', () => {
  test.each([
    ['<div class="module-render export"/>', 'pub mod render;\n'],
    ['<div class="module-a"><div class="const-X-1 type-u8 export"/></div>', 'mod a {\n    pub const X: u8 = 1;\n}\n'],
    ['<div class="alias-Art-[&[u8]] export"/>', 'pub type Art = &[u8];\n'],
    ['<div class="global-COUNT-0 changeable type-u32"/>', 'static mut COUNT: u32 = 0;\n'],
    ['<div class="object-Point export can-copy"><div class="has-x-f32 export"/><div class="has-y-f32"/></div>', '#[derive(Clone, Copy)]\npub struct Point {\n    pub x: f32,\n    y: f32,\n}\n'],
    ['<div class="options-Shape"><div class="option-Dot"/><div class="option-[Circle(f32)]"/></div>', 'enum Shape {\n    Dot,\n    Circle(f32),\n}\n'],
    ['<div class="methods-Point"><div class="function-reset changes-this prop-to-f32"><div class="set-[this.x]-to"/></div></div>', 'impl Point {\n    fn reset(&mut self, to: f32) {\n        self.x = to;\n    }\n}\n'],
    ['<div class="function-tick expose prop-n-u32"/>', '#[unsafe(no_mangle)]\npub extern "C" fn tick(n: u32) {\n}\n'],
    ['<div class="test-works"/>', '#[test]\nfn works() {\n}\n'],
    ['<div class="test:module-tests"/>', '#[cfg(test)]\nmod tests;\n'],
  ])('%p', (source, expected) => {
    expect(library(source)).toBe(expected)
  })

  test('let takes patterns', () => {
    expect(rust(main('<div class="const-[(a, b)]-[pair]"></div>'))).toContain('let (a, b) = pair;')
  })

  test.each([
    ['<div class="has-x-u8"/>', '`has` belongs in an `object`'],
    [main('<div class="option-A"/>'), '`option` belongs in an `options`'],
    ['<div class="object-A"><div class="option-B"/></div>', 'an `object` may only contain `has` elements'],
    ['<div class="methods-A"><div class="object-B"/></div>', '`methods` may only contain `function` and `const` elements'],
    ['<div class="function-a prop-x"/>', '`prop-x` needs a type'],
    ['<div class="global-A-[f()]"/>', 'this `global` needs a `type-{type}`'],
  ])('rejects %p', (source, message) => {
    expect(failure(source).message).toBe(message)
  })
})

describe('project settings', () => {
  test('become a Cargo manifest', () => {
    const project = readProject('<div class="package-shop version-[1.2.0]"><div class="lib-cdylib dep-rand-[0.9]"/></div>')
    expect(project).toEqual({ name: 'shop', version: '1.2.0', crateTypes: ['cdylib'], dependencies: [{ name: 'rand', source: '0.9', bare: false }], features: [], flags: [] })
    expect(cargoManifest(project)).toContain('[package]\nname = "shop"\nversion = "1.2.0"\nedition = "2024"\n\n[lib]\ncrate-type = ["cdylib"]\n\n[dependencies]\n"rand" = { version = "0.9" }\n')
  })

  test.each([
    ['<div class="version-[1.0.0]"/>', 'no `package-{name}` found'],
    ['<div class="pakage-shop"/>', 'unknown setting `pakage-shop`'],
    ['<div class="package-Shop"/>', '`Shop` is not a package name'],
    ['<div class="package-shop dep-rand"/>', '`dep` takes 2 values, found 1'],
  ])('rejects %p', (source, message) => {
    expect(() => readProject(source)).toThrow(message)
  })
})

describe('variants', () => {
  test.each([
    ['debug', '#[cfg(debug_assertions)]'],
    ['dark', '#[cfg(debug_assertions)]'],
    ['release', '#[cfg(not(debug_assertions))]'],
    ['light', '#[cfg(not(debug_assertions))]'],
    ['test', '#[cfg(test)]'],
    ['unix', '#[cfg(unix)]'],
    ['wasm', '#[cfg(target_arch = "wasm32")]'],
    ['sm', '#[cfg(target_pointer_width = "16")]'],
    ['md', '#[cfg(target_pointer_width = "32")]'],
    ['lg', '#[cfg(target_pointer_width = "64")]'],
    ['linux', '#[cfg(target_os = "linux")]'],
    ['macos', '#[cfg(target_os = "macos")]'],
    ['windows', '#[cfg(target_os = "windows")]'],
    ['[feature=fast]', '#[cfg(feature = "fast")]'],
    ['[panic = "abort"]', '#[cfg(panic = "abort")]'],
  ])('%s: compiles to %s', (variant, expected) => {
    expect(cfg(variant)).toBe(expected)
  })

  test('stacked variants are combined with all()', () => {
    expect(cfg('lg:debug')).toBe('#[cfg(all(target_pointer_width = "64", debug_assertions))]')
  })

  test('a variant on if covers the whole chain', () => {
    const output = rust(main('<div class="debug:if-x"><div class="text-{a}"></div></div><div class="else"><div class="text-{b}"></div></div>'))
    expect(output).toContain('    #[cfg(debug_assertions)]\n    if x {')
    expect(output).toContain('} else {')
  })

  test('variants on functions', () => {
    expect(rust('<div class="test:function-helper"></div>' + main(''))).toContain('#[cfg(test)]\nfn helper() {\n}')
  })
})

describe('important', () => {
  test('on let it wraps the value', () => {
    expect(rust(main('<div class="!const-v-[*p]"></div>'))).toContain('let v = unsafe { *p };')
  })

  test('on statements it wraps them in an unsafe block', () => {
    expect(rust(main('<div class="!run-[f()]"></div>'))).toContain('    unsafe {\n        f();\n    }')
  })

  test('on functions it makes them unsafe', () => {
    expect(rust('<div class="!function-danger"></div>' + main(''))).toContain('unsafe fn danger() {')
  })
})

describe('errors', () => {
  test.each([
    [main('<div class="cosnt-x-1"></div>'), 'unknown utility `cosnt-x-1`', 'did you mean `const-x-1`?'],
    [main('<div class="let-x-1"></div>'), '`let` is a Rust word', 'in TailwindRS it is `const-{name}-{value}`, or `state-{name}-{value}` if it changes'],
    [main('<div class="const-x-1 export"></div>'), '`export` has no effect inside a function', undefined],
    ['<div class="module-a"><div class="app"/></div>', '`app` belongs at the top of the file', undefined],
    [main('<div class="hover:text-{x}"></div>'), 'unknown variant `hover:`', undefined],
    [main('<div class="degub:text-{x}"></div>'), 'unknown variant `degub:`', 'did you mean `debug:`?'],
    [main('<div class="const-x-1 text-{x}"></div>'), '`const-x-1` and `text-{x}` apply the same property', undefined],
    [main('<div class="changeable"></div>'), '`changeable` modifies a statement, but this element has none', undefined],
    [main('<div class="text-{x} changeable"></div>'), '`changeable` has no effect on `text`', '`text` takes no modifiers'],
    [main('<div class="const-x"></div>'), '`const` takes 2 values, found 1', undefined],
    [main('<div class="else"></div>'), '`else` must follow an `if` or `else-if` sibling', undefined],
    [main('<div class="if-x"></div><div class="else"></div><div class="else"></div>'), 'nothing can follow `else`', undefined],
    [main('<div class="case-1"></div>'), '`case` must be a direct child of `switch`', undefined],
    [main('<div class="switch-x"><div class="text-{x}"></div></div>'), 'a `switch` may only contain `case` and `default` elements', undefined],
    [main('<div class="function-inner"></div>'), '`function` belongs at the top level', undefined],
    ['<div class="text-{x}"></div>', '`text` must be inside a function', undefined],
    ['<div class="function-helper"></div>', 'no `app` found', undefined],
    [main('<div class="text-{x}"><div class="text-{y}"></div></div>'), '`text` cannot contain elements', undefined],
    ['<div class="const-X-[f()]"></div>' + main(''), 'this `const` needs a `type-{type}`', undefined],
    [main('<div class="const-9x-1"></div>'), 'expected a name, found `9x`', undefined],
    [main('<div class="!"></div>'), '`!` on its own does nothing', undefined],
    [main('<div class="if-x"></div><div class="debug:else"></div>'), 'variants and `!` on an `else` would split the chain', undefined],
    [main('<div class="const-x-1 debug:type-number"></div>'), 'variants and `!` go on the statement, not its modifiers', undefined],
    [main('<div class="const-x-a[0]"></div>'), 'an arbitrary value must start its own segment', undefined],
    [main('<div class="const-x-1-"></div>'), 'trailing `-`', undefined],
  ])('%#: %p', (source, message, help) => {
    const error = failure(source)
    expect(error.message).toBe(message)
    if (help) expect(error.help).toBe(help)
  })

  test('formats like rustc, pointing at the utility', () => {
    const source = main('  <div class="cosnt-x-1"></div>')
    expect(formatError(failure(source), source, 'app.html')).toBe(
      [
        'error: unknown utility `cosnt-x-1`',
        ' --> app.html:2:15',
        '  |',
        '2 |   <div class="cosnt-x-1"></div>',
        '  |               ^^^^^^^^^',
        '  = help: did you mean `const-x-1`?',
      ].join('\n'),
    )
  })
})

describe('bare metal', () => {
  test('crate attributes, extern crates and assembly', () => {
    const source = '<div class="crate-[no_std]"/><div class="crate-[no_main]"/><div class="extern-alloc"/><div class="asm-["hlt"]"/>'
    const output = rust(source)
    expect(output).toContain('#![no_std]\n')
    expect(output).toContain('#![no_main]\n')
    expect(output).toContain('extern crate alloc;\n')
    expect(output).toContain('core::arch::global_asm!("hlt");\n')
  })

  test('a variant on a crate attribute makes it conditional', () => {
    expect(compile('<div class="[feature=std]:crate-[no_std]"/>', { requireMain: false }).rust).toBe('#![cfg_attr(feature = "std", no_std)]\n')
  })

  test('without `no_main`, a program still needs `app`', () => {
    expect(failure('<div class="crate-[no_std]"/>').message).toBe('no `app` found')
  })

  test('`crate` is only for the top of a file', () => {
    expect(failure('<div class="module-inner"><div class="crate-[no_std]"/></div>').message).toBe('`crate` belongs at the top of the file')
  })
})

describe('interfaces', () => {
  test('an empty method is a signature, a method with a body is a default', () => {
    const output = compile('<div class="interface-App export"><div class="function-name reads-this returns-u8"/><div class="function-click reads-this"><div class="return"/></div></div>', { requireMain: false }).rust
    expect(output).toContain('pub trait App {\n')
    expect(output).toContain('    fn name(&self) -> u8;\n')
    expect(output).toContain('    fn click(&self) {\n        return;\n    }\n')
  })

  test('only `function` and `const` go inside', () => {
    expect(failure('<div class="interface-App"><div class="object-X"/></div>').message).toBe('an `interface` may only contain `function` and `const` elements')
  })
})

describe('project settings', () => {
  test('features, targets, paths and bare dependencies reach Cargo', () => {
    const project = readProject('<div class="package-os target-[i686-unknown-linux-gnu] flag-[-Clinker=rust-lld]"><div class="feature-std dep-game-[../game]-bare dep-libm-[0.2]"/></div>')
    expect(project.target).toBe('i686-unknown-linux-gnu')
    expect(project.flags).toEqual(['-Clinker=rust-lld'])
    const manifest = cargoManifest(project)
    expect(manifest).toContain('"game" = { path = "../game", default-features = false }')
    expect(manifest).toContain('"libm" = { version = "0.2" }')
    expect(manifest).toContain('[features]\ndefault = ["std"]\nstd = []')
  })

  test('a third value on a dependency must be `bare`', () => {
    expect(() => readProject('<div class="package-os dep-game-[1]-naked"/>')).toThrow('`dep` takes 2 values, found 3')
  })
})

describe('source map', () => {
  test('every generated line points at its source line', () => {
    const source = '<div class="app">\n\n  <div class="const-x-1"></div>\n  <div class="text-{x}"></div>\n</div>\n'
    const result = compile(source)
    expect(result.rust.split('\n').slice(0, 4)).toEqual(['fn main() {', '    let x = 1;', '    println!("{x}");', '}'])
    expect(result.sourceLines).toEqual([1, 3, 4, 0])
  })

  test('a value that spans lines keeps the map in step', () => {
    const result = compile('<div class="app">\n  <div class="const-x-[[\n    1,\n  ]]"/>\n  <div class="run-[f(x)]"/>\n</div>\n')
    expect(result.rust).toBe('fn main() {\n    let x = [\n    1,\n  ];\n    f(x);\n}\n')
    expect(result.sourceLines).toEqual([1, 2, 3, 4, 5, 0])
  })

  test('remaps rustc and playground paths, leaves others alone', () => {
    const lines = [1, 3, 4, 0]
    const stderr = ' --> src/main.rs:2:9\n --> /rustlib/core/src/ops.rs:3:9\n --> src/main.rs:4:1'
    expect(remapDiagnostics(stderr, lines, 'app.html')).toBe(' --> app.html:3 (src/main.rs:2:9)\n --> /rustlib/core/src/ops.rs:3:9\n --> src/main.rs:4:1')
    expect(remapDiagnostics(' --> target/tailwindrs/app.rs:3:5', lines, 'app.html', 'app.rs')).toBe(' --> app.html:4 (target/tailwindrs/app.rs:3:5)')
  })
})
