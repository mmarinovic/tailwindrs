export interface Lesson {
  id: string
  title: string
  text: string[]
  source: string
  output: string
}

export const lessons: Lesson[] = [
  {
    id: 'app',
    title: 'Your first program',
    text: ['Every program starts in `app`. Each div does one thing, and the divs run from top to bottom.', '`text` shows a line of text.'],
    source: `<div class="app">
  <div class="text-[Hello from a div!]"></div>
</div>`,
    output: 'Hello from a div!\n',
  },
  {
    id: 'values',
    title: 'Values',
    text: ['`const` is a value that stays the same. `state` is a value that can change, and `set` changes it.', 'Short values go after the dash. Anything with spaces, dashes or symbols goes in square brackets, as in Tailwind.'],
    source: `<div class="app">
  <div class="const-player-["Ada"]"></div>
  <div class="state-score-0"></div>
  <div class="set-score-[score + 10]"></div>
  <div class="text-[{player} has {score} points]"></div>
</div>`,
    output: 'Ada has 10 points\n',
  },
  {
    id: 'text',
    title: 'Text',
    text: ['Braces put a value into the text, as in JSX. Any expression works inside them.', 'A colon adds formatting: `:.2` keeps two decimals. `inline` shows text without starting a new line, and `warn` writes to the error output.'],
    source: `<div class="app">
  <div class="const-price-[19.5]"></div>
  <div class="const-amount-[3.0]"></div>
  <div class="text-[{amount} shirts cost {price * amount:.2} euros]"></div>
</div>`,
    output: '3 shirts cost 58.50 euros\n',
  },
  {
    id: 'if',
    title: 'If and else',
    text: ['`if`, `else-if` and `else` are divs next to each other. What happens goes inside them.', '`===` and `!==` work as you expect. So do `&&`, `||` and `!`.'],
    source: `<div class="app">
  <div class="const-lives-1"></div>
  <div class="if-[lives === 0]">
    <div class="text-[Game over]"></div>
  </div>
  <div class="else-if-[lives === 1]">
    <div class="text-[Last life!]"></div>
  </div>
  <div class="else">
    <div class="text-[Keep going]"></div>
  </div>
</div>`,
    output: 'Last life!\n',
  },
  {
    id: 'loops',
    title: 'Lists and loops',
    text: ['`each` goes through a list, and `1 to 3` counts from 1 to 3.', '`repeat-3` does something three times, `while` runs as long as something is true, and `forever` runs until a `break`.'],
    source: `<div class="app">
  <div class="each-color-[["red", "green"]]">
    <div class="text-[bg-{color}-500]"></div>
  </div>
  <div class="each-n-[1 to 3]">
    <div class="inline-[{n}... ]"></div>
  </div>
  <div class="text-[go!]"></div>
</div>`,
    output: 'bg-red-500\nbg-green-500\n1... 2... 3... go!\n',
  },
  {
    id: 'functions',
    title: 'Functions and props',
    text: ['A function takes props and `returns` a result. Every prop has a name and a type.', 'A function can call itself or any other function in the file.'],
    source: `<div class="function-greeting prop-name-text prop-age-number returns-text">
  <div class="if-[age < 18]">
    <div class="return-[\`Hey \${name}!\`]"></div>
  </div>
  <div class="return-[\`Good evening, \${name}.\`]"></div>
</div>

<div class="app">
  <div class="text-[{greeting("Ada", 36)}]"></div>
</div>`,
    output: 'Good evening, Ada.\n',
  },
  {
    id: 'lending',
    title: 'Lending',
    text: [
      'This is the one idea that is new if you come from JavaScript. In Rust every value has one owner, and that is how it keeps memory safe.',
      'A `prop` takes a list for good. `reads` only borrows it to look at, and `changes` borrows it to change it. When you call the function, write `&cart` to lend and `&mut cart` to lend for changes.',
    ],
    source: `<div class="function-add changes-cart-[number[]] prop-price-number">
  <div class="run-[cart.push(price)]"></div>
</div>

<div class="function-total reads-cart-[number[]] returns-number">
  <div class="return-[cart.iter().sum()]"></div>
</div>

<div class="app">
  <div class="state-cart-[vec![20, 5]]"></div>
  <div class="run-[add(&mut cart, 10)]"></div>
  <div class="text-[{cart.length} items, {total(&cart)} euros]"></div>
</div>`,
    output: '3 items, 35 euros\n',
  },
  {
    id: 'objects',
    title: 'Objects and methods',
    text: ['An `object` lists what it `has`. Its `methods` use `this`, like a class in JavaScript.', '`reads-this` is a method that only looks at the object, and `changes-this` is one that changes it.'],
    source: `<div class="object-Counter">
  <div class="has-count-number"></div>
</div>

<div class="methods-Counter">
  <div class="function-click changes-this">
    <div class="set-this.count-[this.count + 1]"></div>
  </div>
  <div class="function-label reads-this returns-text">
    <div class="return-[\`Clicked \${this.count} times\`]"></div>
  </div>
</div>

<div class="app">
  <div class="state-counter-[Counter { count: 0 }]"></div>
  <div class="repeat-2">
    <div class="run-[counter.click()]"></div>
  </div>
  <div class="text-[{counter.label()}]"></div>
</div>`,
    output: 'Clicked 2 times\n',
  },
  {
    id: 'options',
    title: 'Options and switch',
    text: ['`options` is a value that is one of a few choices, like the options of a select. A choice can carry data.', '`switch` picks what to do. You never need a `break`, and Rust tells you when you forget a choice. `default` covers everything else.'],
    source: `<div class="options-Shape">
  <div class="option-[Circle(number)]"></div>
  <div class="option-[Box(number, number)]"></div>
</div>

<div class="function-describe prop-shape-Shape">
  <div class="switch-shape">
    <div class="case-[Shape::Circle(size)]">
      <div class="text-[rounded-full, {size} wide]"></div>
    </div>
    <div class="case-[Shape::Box(width, height)]">
      <div class="text-[w-{width} h-{height}]"></div>
    </div>
  </div>
</div>

<div class="app">
  <div class="run-[describe(Shape::Circle(8))]"></div>
  <div class="run-[describe(Shape::Box(4, 2))]"></div>
</div>`,
    output: 'rounded-full, 8 wide\nw-4 h-2\n',
  },
  {
    id: 'variants',
    title: 'dark: and lg:',
    text: ['In Tailwind, `dark:` and `lg:` change how a page looks. Here they change what goes into the program.', '`dark:` is for debug builds and `light:` for release builds. `sm:`, `md:` and `lg:` stand for 16, 32 and 64-bit computers. `macos:`, `windows:`, `linux:` and `wasm:` work too.'],
    source: `<div class="app">
  <div class="dark:text-[Still debugging]"></div>
  <div class="light:text-[Ready to ship]"></div>
</div>`,
    output: 'Still debugging\n',
  },
]

export const files = `<!-- src/shop.html -->
<div class="function-price export returns-number">
  <div class="return-20"></div>
</div>

<div class="test-price_is_fair">
  <div class="run-[assert!(price() < 100)]"></div>
</div>

<!-- src/main.html -->
<div class="module-shop"></div>
<div class="import-[shop::price]"></div>

<div class="app">
  <div class="text-[{price()} euros]"></div>
</div>`

export const serverProject = `<div class="app">
  <div class="state-visitors-0"></div>

  <div class="server port-3000">
    <div class="get-[/]">
      <div class="set-visitors-[visitors + 1]"></div>
      <div class="html">
        <h1>Visitor {visitors}</h1>
        <template class="if-[visitors === 1]">
          <p>You are the first one here.</p>
        </template>
        <a href="/hello/Ada">Say hello</a>
      </div>
    </div>

    <div class="get-[/hello/:name] prop-name-text">
      <div class="html">
        <h1>Hello, {name}!</h1>
      </div>
    </div>
  </div>
</div>`
