# TailwindRS 🦀🎨

[![TailwindRS: a program made of divs next to the Rust it becomes](public/og.png)](https://tailwindrs.xyz)

> Write Rust with HTML and Tailwind classes.

[Website](https://tailwindrs.xyz) · [Syntax guide](https://tailwindrs.xyz/syntax) · [Playground](https://tailwindrs.xyz/#playground)

## What is this?

TailwindRS is a programming language where the code is Tailwind-style classes. You write divs, and it compiles them to Rust.

This is a whole program:

```html
<div class="app">
  <div class="const-name-["world"]"></div>
  <div class="text-[Hello, {name}!]"></div>
</div>
```

And this is the Rust it becomes:

```rust
fn main() {
    let name = "world";
    println!("Hello, {name}!");
}
```

## Why?

More and more people want to use Rust, and a lot of them are front-end developers who have never written a line of it. TailwindRS lets them write safe, fast Rust programs with what they already know: HTML, classes and a few words from JavaScript.

You write `state`, `each` and `text`. Rust checks everything underneath, so you get its safety without learning its syntax first.

## What can you build with it?

### A 3D shooter

![DIVGEON, a 3D shooter whose whole source code is Tailwind classes](assets/divgeon.gif)

That is **DIVGEON**, a 3D shooter. Its source code is Tailwind classes. The walls are divs. The enemies are divs somebody forgot to close. The gun is `cursor-pointer`. The boss is `z-[9999]`, so it renders in front of the walls. In the browser it is endless: the page keeps loading more elements, faster and faster, and you play for your best score.

### An operating system

The shooter needed something to run on.

![TailwindOS centering a window, bouncing it, opening DIVGEON and crashing](assets/tailwindos.gif)

That is **TailwindOS**, an operating system. It is a real 32-bit kernel with a heap, interrupts, windows and a shell, and every command is a class. Type `center` and it centers a div. Type `open divgeon` and you can play the shooter inside it. Type `crash` and it does that too.

### A web server

[`examples/blog`](examples/blog) is a blog with a database. You can write, edit and delete posts, and they are still there after a restart. The routes are divs, the pages are divs, and the posts are mostly about divs.

```bash
bun bin/tailwindrs.ts run examples/blog
```

## Features

- 🧑‍🎨 **Words you know** - `state`, `const`, `each`, `switch`, `export`, `this`
- 🦀 **Blazingly fast** - It's Rust underneath
- 🌙 **`dark:` mode** - Compiles only in debug builds, because debugging happens at night
- ☀️ **`light:` mode** - Release builds. Somebody shipped before sunset
- 📱 **Responsive** - `sm:`, `md:` and `lg:` target 16, 32 and 64-bit CPUs
- ❗ **`!important`** - Means `unsafe`. It always did
- 🧱 **Objects, options, methods, modules** - All divs
- 🌐 **Web servers** - `get-[/]` is a page. It is also a div
- 🔍 **Good errors** - "did you mean `text-hello`?", pointing at your exact class
- 🎮 **Runs DIVGEON** - The only benchmark that matters
- 🖥️ **Runs without an operating system** - By being one

## Getting started

You need [Bun](https://bun.sh) and [Rust](https://rustup.rs).

```bash
git clone https://github.com/mmarinovic/tailwindrs.git
cd tailwindrs
bun install

# Watch a bot play DIVGEON in your terminal (it wants about 80 columns and true colour)
bun bin/tailwindrs.ts run examples/divgeon --release

# Start your own project
bun bin/tailwindrs.ts new my-app
bun bin/tailwindrs.ts run my-app
```

To play both demos and use the playground on your own computer, start the website and open http://localhost:3000:

```bash
bun dev
```

## A cheat sheet

| Class | Rust |
|---|---|
| `const-name-["Ada"]` | `let name = "Ada";` |
| `state-lives-3` | `let mut lives = 3;` |
| `set-lives-[lives - 1]` | `lives = lives - 1;` |
| `text-[{lives} lives left]` | `println!("{lives} lives left");` |
| `if-[lives === 0]` | `if lives == 0 { … }` |
| `each-n-[1 to 15]` | `for n in 1..=15 { … }` |
| `function-greet prop-name-text` | `fn greet(name: &str) { … }` |
| `object-Enemy can-copy` | `#[derive(Clone, Copy)] struct Enemy { … }` |
| `dark:text-[still up?]` | `#[cfg(debug_assertions)] println!("still up?");` |
| `!run-[launch()]` | `unsafe { launch(); }` |

The [syntax guide](https://tailwindrs.xyz/syntax) teaches all of it with examples you can run. The [reference](docs/reference.md) has every detail.

## A full project: DIVGEON

```
divgeon/
├── tailwind.config.html     # Cargo.toml, but a div
└── src/
    ├── main.html            # the terminal version
    ├── lib.html             # the parts everybody shares
    ├── web.html             # the WebAssembly version
    ├── math.html            # sines, for when there is no std
    ├── prelude.html
    ├── game.html            # rules, shots, winning, losing
    ├── game/
    │   └── endless.html     # waves, points and streaks
    ├── pilot.html           # the bot. It pathfinds. In divs
    ├── world.html
    ├── world/
    │   ├── enemies.html     # six elements that want to meet you
    │   ├── levels.html      # the maps are in a class attribute
    │   └── player.html
    ├── render.html          # the raycaster
    ├── render/
    │   ├── hud.html         # a font, in octal, in divs
    │   ├── palette.html     # slate-950 and friends
    │   ├── sprites.html     # pixel art in a class attribute
    │   └── textures.html
    └── tests.html           # the tests are divs too
```

One of those tests has the bot play the whole game and fails if it can't win.

## A full project: TailwindOS

```
tailwindos/
├── tailwind.config.html     # depends on the game, as an OS should
└── src/
    ├── main.html            # boot log, main loop, blue screen
    ├── boot.html            # assembly, in a class attribute
    ├── cpu.html             # interrupts
    ├── memory.html          # malloc is a div
    ├── serial.html
    ├── input.html
    ├── screen.html          # finds a display on the PCI bus
    ├── theme.html
    ├── desktop.html
    ├── desktop/
    │   └── window.html
    ├── apps.html
    └── apps/
        ├── divgeon.html     # the game, in a window
        ├── elements.html    # an inspector, for the div you are in
        ├── files.html
        └── terminal.html    # `center` lives here
```

`bun bin/tailwindrs.ts build examples/tailwindos --release` makes a Multiboot kernel, after `rustup target add i686-unknown-linux-gnu`. The website boots it on [v86](https://github.com/copy/v86), an emulated PC. A test boots it too, types `center`, opens and closes DIVGEON, and then crashes it on purpose.

## A full project: a blog

```
blog/
├── tailwind.config.html     # a web server and SQLite
└── src/
    ├── main.html            # every address the blog answers
    ├── posts.html           # the database
    ├── views.html           # the pages. HTML, in HTML
    ├── samples.html         # something to read on day one
    ├── tests.html
    └── style.css            # actual CSS
```

This is how a route looks. The `?` shows a 404 page when there is no such post:

```html
<div class="server port-3000">
  <div class="get-[/posts/:id] prop-id-i64">
    <div class="const-post-[posts.find(id)?]"></div>
    <div class="html">
      <h1>{post.title}</h1>
      <template class="each-line-[post.body.lines()]">
        <p>{line}</p>
      </template>
    </div>
  </div>
</div>
```

Inside `html`, a div is finally just a div: the tags are real and the classes are CSS. Braces show a value, escaped unless it is already `Html`, and a `<template>` holds code. The server itself is [written in TailwindRS](lib/web/src) too.

The blog has no login, so anybody who can open it can delete your posts. By default that is only you, because it listens on your own computer. The [reference](docs/reference.md#web-servers) has the rest.

## Smaller examples

| Example | What it does |
|---|---|
| [`cart.html`](examples/cart.html) | A shopping cart, and a good place to start |
| [`brainfuck.html`](examples/brainfuck.html) | A Brainfuck interpreter |
| [`life.html`](examples/life.html) | Conway's Game of Life |
| [`variants.html`](examples/variants.html) | Prints something else in every build |
| [`fizzbuzz.html`](examples/fizzbuzz.html) | You're hired |

## License

MIT - Do whatever you want with it

The website runs TailwindOS on [v86](https://github.com/copy/v86) (BSD-2-Clause) with [SeaBIOS](https://www.seabios.org) and Bochs VGABios (LGPL). Their licences are in [`public/v86`](public/v86).

TailwindRS is not affiliated with Tailwind Labs.
