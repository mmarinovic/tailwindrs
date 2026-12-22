# TailwindRS reference

Every utility, setting and error. For an introduction, see the [README](../README.md).

## The CLI

```
tailwindrs new <name>                                 start a project
tailwindrs emit <file.html | project>                 print the generated Rust
tailwindrs build <file.html | project> [--release]    compile to a native binary
tailwindrs run <file.html | project> [--release] [-- args]
tailwindrs test <project>                             run the project's tests
```

`build` also takes `-o path` for a single file, and `--wasm` for a project.

`build` and `run` write the Rust to `target/tailwindrs/<name>.rs` and call `rustc --edition 2024`. Without `--release`, the build keeps debug assertions, so `debug:` variants are compiled in. With `--release`, they are compiled out.

Exit codes: `0` on success, `1` for a compile error, `2` for a usage error. A program that runs keeps its own exit code.

## Projects

A project is a directory with a `tailwind.config.html` and a `src` directory. Every `src/**/*.html` file becomes the Rust module at the same path, and Cargo builds the result.

```html
<div class="package-divgeon version-[1.0.0]">
  <div class="lib-cdylib lib-rlib dep-rand-[0.9]"></div>
</div>
```

| Setting | `Cargo.toml` |
|---|---|
| `package-{name}` | `name`. Required. |
| `version-[1.0.0]` | `version` |
| `lib-{type}` | A `crate-type` for `src/lib.html`. Repeatable. |
| `dep-{crate}-[version]` | A dependency. Repeatable. |
| `dep-{crate}-[../path]` | A dependency on another folder. If it is a TailwindRS project, it is compiled first. |
| `dep-{crate}-[…]-bare` | The same, with `default-features = false`. |
| `feature-{name}` | A Cargo feature, on by default. Repeatable. |
| `target-[triple]` | Always build for this target. `run` and `test` refuse, because your computer is a different one. |
| `flag-[flag]` | A flag for `rustc`. Repeatable. |

The generated crate is in `target/tailwindrs` inside the project. `--wasm` builds the library for `wasm32-unknown-unknown`, which needs `rustup target add wasm32-unknown-unknown`. A project with a `target` needs that target installed the same way.

## The language

### Everything is a div

Any element can carry a `class`. The tag name means nothing, so use `div`. An element holds at most one statement. Its children are its body.

```html
<div class="function-gcd prop-a-u64 prop-b-u64 returns-u64">
  <div class="if-[b == 0]">
    <div class="return-a"></div>
  </div>
  <div class="return-[gcd(b, a % b)]"></div>
</div>
```

```rust
fn gcd(a: u64, b: u64) -> u64 {
    if b == 0 {
        return a;
    }
    return gcd(b, a % b);
}
```

Three more rules:

- An element without a `class` is transparent. Its children are treated as children of its parent.
- Text becomes comments. Each non-empty line of text turns into a `//` line at the same position.
- HTML comments, doctypes and other attributes are ignored.

### Class syntax

A class is a list of tokens separated by whitespace. A token is optional variants, an optional `!`, and a utility. A utility is a name and values separated by `-`.

```abnf
class     = token *( 1*WSP token )
token     = *( variant ":" ) [ "!" ] utility
variant   = name / "[" arbitrary "]"
utility   = name *( "-" value )
value     = word / "[" arbitrary "]"
```

A value is either a word, such as `x`, `u64` or `42`, or an arbitrary value in square brackets. An arbitrary value holds an expression.

| You write | You get |
|---|---|
| `const-x-42` | `let x = 42;` |
| `const-total-[a + b * 2]` | `let total = a + b * 2;` |
| `set-[grid[y][x]]-true` | `grid[y][x] = true;` |
| `each-[(x, y)]-[points.iter()]` | `for (x, y) in points.iter() {` |
| `case-[b']']` | `b']' => {` |

Brackets nest, and brackets inside Rust string and char literals do not count. The parser is bracket-aware, so double quotes inside brackets do not end the attribute. `class="run-[say("hi")]"` is one attribute. Browsers disagree. Browsers are not the target.

If you want your programs to be valid HTML, write `&quot;`, `&lt;`, `&gt;` and `&amp;`. They are decoded.

### Types and expressions

Types and expressions use words you know from JavaScript and TypeScript:

| You write | You get |
|---|---|
| `text` | `String, or &str as a prop` |
| `number` | `i32` |
| `decimal` | `f64` |
| `boolean` | `bool` |
| `number[]` | `Vec<i32>` |
| `text?` | `Option<String>` |
| `a === b, a !== b` | `a == b, a != b` |
| `this.score` | `self.score` |
| `list.length` | `list.len()` |
| `` `Hi ${name}` `` | `format!("Hi {name}")` |

Anything else in brackets reaches Rust as it is, so every Rust type, function and library is there when you want it.

In `text`, `inline` and `warn`, the value is the text itself, and braces hold expressions, as in JSX: `text-[{cart.length} items]`. Format options work too: `text-[{price:.2}]`. Write `{{` for a brace, and put the text in double quotes if it starts or ends with a space or has a lone bracket or quote in it.

A function that `returns-text` can return plain text in double quotes. Anywhere else, text in backticks is a `text` value, and text in double quotes is a Rust `&str`.

### Lending

Rust wants to know who owns a value. A `prop` hands the value over, `reads` lends it to be looked at, and `changes` lends it to be changed. When you call the function, `&cart` lends and `&mut cart` lends for changes:

```html
<div class="function-add_item changes-cart-Cart prop-price-number">
  <div class="run-[cart.prices.push(price)]"></div>
</div>
```

```rust
fn add_item(cart: &mut Cart, price: i32) {
    cart.prices.push(price);
}
```

### Items and statements

The top level holds items: `app`, `function`, `test`, `import`, `const`, `global`, `alias`, `object`, `options`, `methods`, `interface`, `module`, `crate`, `extern` and `asm`. Function bodies hold statements. Every program needs an `app`, unless it says `crate-[no_main]`; the other files of a project don't.

## Utility reference

| Class | Rust | Body | Notes |
|---|---|---|---|
| `app` | `fn main() { … }` | yes | Where the program starts. |
| `function-{name}` | `fn name() { … }` | yes | Top level, or inside methods. |
| `prop-{name}-{type}` | `name: type` |  | An input of a function. Repeatable, in order. |
| `reads-{name}-{type}` | `name: &type` |  | An input the function only looks at. reads-this is &self. |
| `changes-{name}-{type}` | `name: &mut type` |  | An input the function may change. changes-this is &mut self. |
| `returns-{type}` | `-> type` |  | What a function gives back. |
| `const-{name}-{value}` | `let name = value;` |  | A value that never changes. At the top level it is a Rust const. |
| `state-{name}-{value}` | `let mut name = value;` |  | A value that can change. |
| `set-{name}-{value}` | `name = value;` |  | Changes a state. |
| `type-{type}` | `: type` |  | Goes with const, state and global. Often optional. |
| `text-[Hi`, `{name}!]` | `println!("Hi, {name}!");` |  | Shows a line of text. Braces hold any expression. |
| `inline-[…]` | `print!("…");` |  | The same, without a new line. |
| `warn-[…]` | `eprintln!("…");` |  | The same, to the error output. |
| `run-[expression]` | `expression;` |  | Calls something. |
| `if-{condition}` | `if condition { … }` | yes |  |
| `else-if-{condition}` | `} else if condition { … }` | yes | Next sibling of if or else-if. |
| `else` | `} else { … }` | yes | Next sibling of if or else-if. |
| `each-{item}-[list]` | `for item in list { … }` | yes | each-n-[1 to 10] counts, and includes the 10. |
| `repeat-{times}` | `for _ in 0..times { … }` | yes |  |
| `while-{condition}` | `while condition { … }` | yes |  |
| `forever` | `loop { … }` | yes |  |
| `switch-{value}` | `match value { … }` | yes | Children are case and default. |
| `case-{pattern}` | `pattern => { … }` | yes | Child of switch. No break needed. |
| `default` | `_ => { … }` | yes | Child of switch. |
| `break`, `break-{value}` | `break; break value;` |  | Stops a loop. |
| `continue` | `continue;` |  |  |
| `return`, `return-{value}` | `return; return value;` |  |  |
| `group` | `{ … }` | yes | Useful with variants. |
| `object-{Name}` | `struct Name { … }` | yes | Children are has elements. |
| `has-{name}-{type}` | `name: type,` |  | Child of object. |
| `options-{Name}` | `enum Name { … }` | yes | One of several choices. Children are option elements. |
| `option-{Name}` | `Name,` |  | Child of options. Data goes in brackets: option-[Circle(number)]. |
| `methods-{Name}` | `impl Name { … }` | yes | Children are function and const. Also methods-[Interface for Name]. |
| `interface-{Name}` | `trait Name { … }` | yes | A function without children is a signature. |
| `can-{ability}` | `#[derive(…)]` |  | Goes with object and options: copy, clone, compare, print, default, or a Rust name. |
| `import-[path]` | `use path;` |  | Top level only. |
| `module-{name}` | `mod name;` | yes | Another file. With children, an inline module. |
| `export` | `pub` |  | Lets other files use it. |
| `test-{name}` | `#[test] fn name() { … }` | yes | Runs with tailwindrs test. |
| `alias-{Name}-{type}` | `type Name = type;` |  |  |
| `global-{NAME}-{value}` | `static NAME: T = value;` |  | With changeable, static mut. |
| `expose` | `#[unsafe(no_mangle)] pub extern "C"` |  | Lets JavaScript call a function in WebAssembly. |
| `attr-[attribute]` | `#[attribute]` |  | Any Rust attribute. |
| `crate-[attribute]` | `#![attribute]` |  | crate-[no_main] drops the need for app. |
| `extern-{crate}` | `extern crate name;` |  | Top level only. |
| `asm-["…"]` | `core::arch::global_asm!("…");` |  | Top level only. |

Modifiers sit on the same element as their statement:

```html
<div class="state-buffer-[Vec::new()] type-[u8[]]"></div>
```

```rust
let mut buffer: Vec<u8> = Vec::new();
```

## Variants

In Tailwind, a variant applies a utility under a condition, like a screen size. In TailwindRS, a variant applies a statement under a compile-time condition. Every variant becomes a `#[cfg]` attribute.

| Variant | Compiles to | Rationale |
|---|---|---|
| `debug:` | `#[cfg(debug_assertions)]` | Debug builds. |
| `release:` | `#[cfg(not(debug_assertions))]` | Release builds. |
| `dark:` | `#[cfg(debug_assertions)]` | Debugging happens at night. |
| `light:` | `#[cfg(not(debug_assertions))]` | Shipping happens in daylight. |
| `sm:` | `#[cfg(target_pointer_width = "16")]` | Small screens, small words. |
| `md:` | `#[cfg(target_pointer_width = "32")]` | |
| `lg:` | `#[cfg(target_pointer_width = "64")]` | Most laptops. |
| `linux:` `macos:` `windows:` `ios:` `android:` `freebsd:` | `#[cfg(target_os = "…")]` | |
| `unix:` | `#[cfg(unix)]` | |
| `wasm:` | `#[cfg(target_arch = "wasm32")]` | |
| `test:` | `#[cfg(test)]` | |
| `[feature=name]:` | `#[cfg(feature = "name")]` | A Cargo feature. |
| `[predicate]:` | `#[cfg(predicate)]` | Any cfg predicate, verbatim. |

Variants stack. `lg:debug:group` compiles to `#[cfg(all(target_pointer_width = "64", debug_assertions))]` on a block. A variant on an `if` covers the whole `if`, `else-if`, `else` chain. A variant on an `else` is an error, because it would split the chain.

The same program prints different things in different builds:

```
$ tailwindrs run examples/variants.html
dark mode: a debug build, with assertions on
lg: a 64-bit target
running on macOS
usize is 8 bytes wide
read 42 through a raw pointer

$ tailwindrs run examples/variants.html --release
light mode: a release build, optimised
lg: a 64-bit target
running on macOS
read 42 through a raw pointer
```

## The important modifier

A utility prefixed with `!` is important. In CSS, that means something has gone wrong. In TailwindRS, it means `unsafe`.

| Where | Effect |
|---|---|
| `!const-x-[*pointer]` | `let x = unsafe { *pointer };` |
| `!run-[ffi_call()]` | `unsafe { ffi_call(); }` |
| `!function-danger` | `unsafe fn danger() { … }` |

## Diagnostics

Errors look like `rustc` errors and point at the exact class:

```
error: unknown utility `txt-x`
 --> bad.html:2:15
  |
2 |   <div class="txt-x"></div>
  |               ^^^^^
  = help: did you mean `text-x`?
```

The compiler catches structural mistakes before Rust sees them. Some examples:

- Two statements on one element: ``error: `const-x-1` and `text-x` apply the same property``.
- A modifier in the wrong place: ``error: `changeable` has no effect on `text` ``.
- An `else` that does not follow an `if`.
- A `case` outside a `switch`, or a statement inside a `switch`.
- A Rust word: ``error: `let` is a Rust word`` with ``help: in TailwindRS it is `const-{name}-{value}`, or `state-{name}-{value}` if it changes``.
- A statement at the top level, or a `function` inside a function.
- A misspelled variant: ``error: unknown variant `degub:` `` with ``help: did you mean `debug:`?``.
- Unclosed brackets, unclosed tags and mismatched closing tags.

Type errors and borrow errors come from `rustc`. The compiler keeps a source map from every generated line to its HTML line, and rewrites rustc's locations to point at the document:

```
error[E0277]: cannot add `&str` to `u8`
   --> types.html:3 (target/tailwindrs/types.rs:2:17)
    |
  2 |     let x = 1u8 + "two";
    |                 ^ no implementation for `u8 + &str`
```

## The website

`bun dev` serves the site at http://localhost:3000: the introduction, both demos and the playground on `/`, the syntax guide on `/syntax`, and the specification on `/docs`. The playground compiles to Rust in the browser on every keystroke. Run sends the program to the server, which compiles it again and forwards the Rust to the official [Rust Playground](https://play.rust-lang.org). The output, and any `rustc` errors mapped back to your HTML, come back to the page.

The profile switch picks a debug or release build, so you can watch the variants change the output. Copy link puts the program in the URL fragment, which is never sent to a server.

The run endpoint is `POST /api/run` with `{ "source": "<html>", "mode": "debug" | "release" }`. Programs are capped at 64 KiB.

## How it works

```
document ──▶ HTML parser ──▶ class tokenizer ──▶ utility parser ──▶ Rust emitter ──▶ rustc
             (bracket-aware)                     (variants, !,       (source map)
                                                  values)
```

| File | Role |
|---|---|
| [`src/lib/html.ts`](../src/lib/html.ts) | A small HTML parser. Knows about brackets inside attribute values, comments, void and self-closing elements. Reports unclosed and mismatched tags. |
| [`src/lib/scan.ts`](../src/lib/scan.ts) | Finds the end of a bracketed value, skipping Rust string and char literals. |
| [`src/lib/classes.ts`](../src/lib/classes.ts) | Splits a class into tokens, a token into variants, `!` and a utility, and a utility into values. Suggests corrections for typos. |
| [`src/lib/values.ts`](../src/lib/values.ts) | Translates types, expressions and text with braces to Rust. |
| [`src/lib/compile.ts`](../src/lib/compile.ts) | Checks structure, maps utilities and variants to Rust, and records which source line produced each Rust line. Also rewrites rustc diagnostics. |
| [`src/lib/errors.ts`](../src/lib/errors.ts) | The `CompileError` type and the rustc-style formatter. |
| [`bin/tailwindrs.ts`](../bin/tailwindrs.ts) | The CLI. |
| [`src/app`](../src/app) | The website, the specification and the run endpoint. Next.js. |
| [`src/content`](../src/content) | The lessons of the syntax guide. A test compiles and runs every one. |
| [`src/demos`](../src/demos) | Runs DIVGEON and TailwindOS in the page. Their binaries are in `public/demos`. |

The compiler has no runtime dependencies. The site uses Next.js and React and nothing else.

## Development

```sh
bun test           # the compiler, the CLI, and every example through rustc, DIVGEON included
bun run lint       # oxlint
bun run typecheck  # tsc
bun run build      # the site
bun run demos      # rebuild the binaries in public/demos
```

The example tests need `rustc` on your path and are skipped without it. The TailwindOS test boots the kernel in an emulator and also needs `rustup target add i686-unknown-linux-gnu`. `bun run demos` needs that target and `wasm32-unknown-unknown`.

## Limitations

- No `const fn`, generic functions or lifetimes in function signatures.
- TailwindRS translates a few familiar words inside brackets and checks the structure around them. It does not check the expressions themselves. That is `rustc`'s job, and it is better at it.
- A function body ends with explicit `return`, not a tail expression.
- Items cannot nest inside functions. Closures are fine inside expressions.
- The HTML parser is not an HTML5 parser. It handles what programs need and rejects the rest with an error.

