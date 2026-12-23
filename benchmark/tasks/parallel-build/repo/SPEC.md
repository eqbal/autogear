# Three modules

Plain ES modules, named exports, no dependencies. Every error is an `Error` with a helpful message.

## src/csv.js

`parse(text, { delimiter = ',', header = false } = {})`
- Answers an array of rows, each an array of strings. With `header: true`, the first row names the fields and each later row is an object.
- Fields may be quoted with `"`. A quoted field may hold the delimiter, line breaks, and `""` for one quote.
- Rows end with `\n` or `\r\n`. A line break at the very end adds no row. An empty line in the middle is a row with one empty field.
- Empty text answers `[]`. A quote that never closes throws, naming the line the quote opened on: `line 3`.
- With `header: true`, a row with more or fewer fields than the header throws, naming its line.

`stringify(rows, { delimiter = ',' } = {})`
- Takes arrays, or objects (the keys of the first object become the header row).
- Quotes a field only when it holds the delimiter, a quote or a line break. `null` and `undefined` become empty.
- Joins rows with `\n`, with no line break at the end. `parse(stringify(rows))` gives the rows back.

## src/schedule.js

`parseCron(text)` answers `{ minute, hour, day, month, weekday }`, each a sorted array of numbers without repeats.
- Five fields: minute 0-59, hour 0-23, day 1-31, month 1-12, weekday 0-7 (0 and 7 are both Sunday, answered as 0).
- Each field takes `*`, numbers, ranges `1-5`, lists `1,3,5`, and steps `*/15`, `10-30/5`.
- Months and weekdays also take names, in any case: `jan`-`dec`, `sun`-`sat`, in ranges too.
- Anything else throws, naming the bad field: `minute`, `hour`, `day`, `month` or `weekday`.

`nextRuns(text, from, count)` answers `count` `Date`s, in UTC, strictly after `from`.
- When both day and weekday are limited (neither is `*`), a date matches if either one does.
- A schedule that can never run, such as `0 0 30 2 *`, throws instead of searching forever.

## src/template.js

`render(template, data)`
- `{{ name }}` prints a value, with `& < > " '` escaped as `&amp; &lt; &gt; &quot; &#39;`. `{{{ name }}}` prints it as it is.
- Paths work: `{{ user.address.city }}`. A missing value, `null` or `undefined` prints nothing.
- `{{#if path}} ... {{else}} ... {{/if}}`. Empty arrays count as false. The else part is optional.
- `{{#each path}} ... {{/each}}`: inside, `{{ this }}` is the item, `{{ @index }}` its position, and names are looked up on the item first, then outwards.
- Blocks nest to any depth.
- A block that is not closed, closed with the wrong name, or closed without being opened throws, naming the line: `line 4`.
- Only own properties are read: `{{ constructor }}` prints nothing.
