<div align="center">

<img src="assets/icon.svg" width="92" alt="">

# autogear

**An automatic gearbox for Claude Code.**<br>
You just type. It reads each message and sets the right effort for the task.

[![check](https://github.com/eqbal/autogear/actions/workflows/check.yml/badge.svg)](https://github.com/eqbal/autogear/actions/workflows/check.yml)
[![Claude Code 2.1.340 or later](https://img.shields.io/badge/Claude_Code-2.1.340+-D97757)](#install)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Install](#install) · [How it works](#how-it-works) · [Does it change the model?](#does-it-change-the-model) · [Does it help?](#does-it-help) · [You stay in control](#you-stay-in-control) · [Questions](#questions)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/demo.png">
  <img src="assets/demo.gif" width="800" alt="A Claude Code session. autogear is installed with one line. A typo fix runs at medium effort. A message about uploads that fail at random moves it from code to debug, medium to high. A review request moves it from debug to review, high to low.">
</picture>

<sub>A real session on Opus 5.6, with the waiting time and the code cut out.</sub>

</div>

High effort is great for a nasty bug and a waste on a typo. Claude Code lets you change it with `/effort`, but nobody does that for every message. autogear does it for you.

## Install

In Claude Code, type:

```
/plugin install autogear --marketplace eqbal/autogear
```

Press `y` to add the marketplace, then `Enter` to install it for yourself. It works from your next message, and there is nothing to set up.

You need Claude Code 2.1.340 or later, and one of these models: Opus, Sonnet or Haiku 5.5 or newer, or Fable 5.1 or newer.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.png">
  <img src="assets/how-it-works-light.png" alt="You send a message. Haiku, a tiny and fast model, labels it, here as debug. Claude then works at the effort for that label: plan high, debug high, code medium, review low, parallel medium.">
</picture>

A small, fast model (Haiku) reads your message and picks one of five gears. Claude then answers at the effort of that gear, in the same chat and on the same model.

| Gear | When | Effort | Runs on |
|---|---|---|---|
| `plan` | Architecture and planning | high | your chat |
| `debug` | Bugs with an unknown cause | high | your chat |
| `code` | Everything else | medium | your chat |
| `review` | Checking existing code | low | your chat |
| `parallel` | Several big, independent pieces | medium | your chat, plus one Sonnet agent per piece |

You always see what it does:

- **A line in the chat** each time the gear or the effort changes.
- **A row under the prompt**, in the terminal, with the current gear. It also counts the agents that are running:

```
⚙ parallel · Opus 5.6 · medium  ⇉ 3 agents · Sonnet 5.6 · medium
```

## Does it change the model?

**No. It changes the effort and keeps your model, because switching models in a running chat gained little or nothing.** The goal is the best result for each message, so we tested both. This is the same chat of eight messages on Opus 5.6, with autogear setting the effort each time:

| Coding is done by | Cost | Time | Chats with a mistake |
|---|---|---|---|
| **Your model, Opus (what autogear does)** | $1.44 | 311 s | 1 of 3 |
| Sonnet, for the one big coding job | $1.43 | 274 s | 0 of 2 |
| Sonnet, for every coding message | $1.30 | 304 s | 2 of 2 |

- **Switching has a price.** The new model has to read the whole chat again. For one big job, that ate the whole saving. It was a little faster, but two chats are too few to be sure.
- **Switching every time saved 10%, and made small mistakes.** Both chats failed the check of a footer edit. When we ran that edit alone, Sonnet wrote "© 2026Acme", without the space, 3 times out of 3.
- **Large parallel pieces are the exception.** They go to Sonnet agents, which start with an empty chat of their own.

**A new chat is different**, since there is nothing to read again. There, Sonnet 5.6 did our three biggest tasks for half the price of Opus 5.6, and passed the same checks. If you mostly build from clear instructions, start your chat on Sonnet. autogear works there too.

These are small tests, two or three chats each. [All the numbers](benchmark#switching-models).

## Does it help?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/results-dark.png">
  <img src="assets/results-light.png" alt="Cost of five tasks: always xhigh $2.74, autogear $1.99, always medium $1.95. Time for five tasks: always xhigh 14 minutes, autogear 8 minutes, always medium 7 minutes.">
</picture>

- **If you usually work at `xhigh`**, yes. The same five coding tasks cost 27% less and took 45% less time, and the work passed the same hidden checks.
- **If you usually work at `medium`**, it will not save you money. It gives plans and hard bugs more effort without you having to think about it. Our tasks were not hard enough to show whether that gives better work.
- **In one normal chat**, the result is much the same. With the same tasks as eight messages in one chat, autogear cost 34% less and took 42% less time than `xhigh`, over two rounds. It missed one small check in one of them, which `xhigh` and `medium` did not. [More about this test](benchmark#one-chat).
- **It varies.** Between rounds of the first test, the saving against `xhigh` went from 11% to 44% of the cost, and from 20% to 62% of the time.

<details>
<summary><b>All the numbers</b></summary>

<br>

Average of one round of five tasks, over three rounds on Opus 5.6, at list prices:

| | Cost | Time | Checks passed |
|---|---|---|---|
| Always `xhigh` | $2.74 | 14 min | 100% |
| **autogear** | **$1.99** | **8 min** | **100%** |
| Always `medium` | $1.95 | 7 min | 100% |

Each task:

| Task | Always `xhigh` | autogear | Always `medium` |
|---|---|---|---|
| Small edit | $0.12, 16 s | $0.11, 14 s | $0.13, 17 s |
| Code review | $0.14, 20 s | $0.13, 19 s | $0.13, 19 s |
| Hard bug | $0.31, 61 s | $0.30, 53 s | $0.29, 49 s |
| Design, then build | $1.14, 436 s | $0.74, 186 s | $0.79, 189 s |
| Three small modules | $1.03, 336 s | $0.71, 207 s | $0.61, 172 s |

The tasks, the hidden checks and every raw result are in [`benchmark/`](benchmark).

</details>

## You stay in control

| You do this | autogear does this |
|---|---|
| Type `/effort` with a level | Pauses. Your choice wins until you type `/autogear on` |
| Write `ultrathink` in a message | Leaves that message alone, then carries on |
| Type `/autogear` | Shows the table and the current gear |
| Type `/autogear off` or `/autogear on` | Stops or starts for this session |
| Use a slash command | Leaves its effort alone |
| Set `CLAUDE_CODE_EFFORT_LEVEL` | Stays out of the way |

## Questions

<details>
<summary><b>Why does it pause on older models?</b></summary>

<br>

Changing the effort keeps the cache, but only on newer models. We measured it:

| Models | After a change of effort |
|---|---|
| Opus 5.5 and 5.6, Sonnet 5.5 and 5.6, Haiku 5.5, Fable 5.1 and 5.2 | The cache is kept |
| Opus 4.7, 4.8 and 5, Sonnet 4.6 and 5 | The whole chat is paid for again |

On the second group autogear would cost you money, so it steps aside.

</details>

<details>
<summary><b>What does autogear itself cost?</b></summary>

<br>

Picking a gear costs about $0.00004, or one cent for 250 messages, and takes about 0.7 seconds. If Haiku is slow or gives no clear answer, your message goes out in the `code` gear after 2.5 seconds at most. The agent's description adds about 180 tokens to each session.

</details>

<details>
<summary><b>What happens to my messages?</b></summary>

<br>

Haiku gets the start and end of your message (up to 2,000 characters), through the same account as your chat. autogear saves none of it.

</details>

<details>
<summary><b>How often does it pick the wrong gear?</b></summary>

<br>

About 1 time in 20. We wrote 139 example messages in 11 languages, with vague and misleading ones among them, and tuned the instructions on 72 of them. On the other 67, each labelled twice, it got 127 of 134 right. All of them are in [`evals/labels.json`](evals/labels.json).

If it gets one of yours wrong, please [report the message](https://github.com/eqbal/autogear/issues/new?template=wrong-gear.yml).

</details>

<details>
<summary><b>When does it use agents?</b></summary>

<br>

Only for large, independent pieces. Agents cost more, because each one reads the project again and Claude checks its work. In our test, splitting three small modules [cost about twice as much](benchmark#splitting-work) and was no faster, so Claude builds pieces like that itself. We have not measured large ones yet.

</details>

<details>
<summary><b>What if I send a message while Claude is still working?</b></summary>

<br>

It joins the current gear. A resumed session starts in the `code` gear until your next message.

</details>

<details>
<summary><b>Can I change the table?</b></summary>

<br>

Yes. Fork this repo and edit `GEARS` in [`hooks/gears.ts`](hooks/gears.ts). Update the table in this README and the efforts in `tests/` to match, since the checks compare them. The agent's model and effort are at the top of [`agents/implementer.md`](agents/implementer.md). To try your copy, run `claude --plugin-dir path/to/your/copy`.

</details>

## Contributing

The most useful thing you can send is a message that got the wrong gear: [report it here](https://github.com/eqbal/autogear/issues/new?template=wrong-gear.yml).

For a code change, run the first two of these before you open a pull request:

```bash
claude plugin test .          # unit tests, free
node scripts/check-docs.mjs   # this README against the code and the results, free
node evals/labels.mjs final   # how often the gear is right, less than a cent
node evals/live.mjs           # real sessions, about $1.40
node evals/parallel.mjs       # splitting work, about $1
```

The live checks read the effort of each request as it goes out. They cover `/effort` and `/model`, skills, plan mode, compacting, resuming, Haiku being out of reach, older models, and chats on Opus, Sonnet and Haiku. They ran on Claude Code 2.1.355 on macOS. The unit tests also pass on 2.1.340, 2.1.352 and 2.1.357, and on Linux and Windows.

## Update and uninstall

To update, run this in your terminal, then start a new session:

```bash
claude plugin update autogear@autogear
```

To uninstall, type these in Claude Code:

```
/plugin uninstall autogear@autogear
/plugin marketplace remove autogear
```

## License

[MIT](LICENSE)
