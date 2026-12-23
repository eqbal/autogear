# autogear

[![check](https://github.com/eqbal/autogear/actions/workflows/check.yml/badge.svg)](https://github.com/eqbal/autogear/actions/workflows/check.yml)
[![Claude Code 2.1.340 or later](https://img.shields.io/badge/Claude_Code-2.1.340+-D97757)](#install)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**An automatic gearbox for Claude Code.** You just type. autogear works out what kind of task it is and sets the right effort for it, so you don't have to keep changing `/effort` and `/model`.

![You send a message. Haiku, a tiny and fast model, labels it, here as debug. Claude then works at the effort for that label: plan high, debug high, code medium, review low, parallel medium.](assets/how-it-works.png)

## Install

In Claude Code, type:

```
/plugin install autogear --marketplace eqbal/autogear
```

Press `y` to add the marketplace, then `Enter` to install it for yourself. It works from your next message, and there is nothing to set up.

You need Claude Code 2.1.340 or later, and one of these models: Opus, Sonnet or Haiku 5.5 or newer, or Fable 5.1 or newer. On older models autogear steps aside, because there [each change of effort costs too much](#how-it-works).

## What you see

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screen-dark.png">
  <img src="assets/screen-light.png" width="720" alt="A Claude Code session. After a message about failing uploads, a line reads: code to debug, Opus 5.6, effort medium to high. After a review request: debug to review, effort high to low. The current gear is under the prompt.">
</picture>

- **A line in the chat** each time something changes: the gear, the model and the effort.
- **A row under the prompt**, in the terminal, with the current gear. When agents are running, it shows how many, and what they run on:

```
⚙ parallel · Opus 5.6 · medium  ⇉ 3 agents · Sonnet 5.6 · medium
```

## Does it help?

We gave Claude the same five coding tasks in three ways: always at `xhigh`, always at `medium`, and with autogear. We did that three times, on Opus 5.6, and scored every result with hidden checks. These are the averages for one round of five tasks:

| | Cost | Time | Checks passed |
|---|---|---|---|
| Always `xhigh` | $2.74 | 14 min | 100% |
| **autogear** | **$1.99** | **8 min** | **100%** |
| Always `medium` | $1.95 | 7 min | 100% |

**If you usually work at `xhigh`:** autogear cost 27% less and took 45% less time, and the work passed the same checks. It varied a lot between rounds, from 11% to 44% less money and from 20% to 62% less time. Most of the saving came from the two biggest tasks.

**If you usually work at `medium`:** autogear will not save you money. It gives plans and hard bugs more effort without you having to think about it. Our tasks were not hard enough to show whether that gives better work.

Costs are list prices.

<details>
<summary>Each task</summary>

| Task | Always `xhigh` | autogear | Always `medium` |
|---|---|---|---|
| Small edit | $0.12, 16 s | $0.11, 14 s | $0.13, 17 s |
| Code review | $0.14, 20 s | $0.13, 19 s | $0.13, 19 s |
| Hard bug | $0.31, 61 s | $0.30, 53 s | $0.29, 49 s |
| Design, then build | $1.14, 436 s | $0.74, 186 s | $0.79, 189 s |
| Three small modules | $1.03, 336 s | $0.71, 207 s | $0.61, 172 s |

The tasks, the hidden checks, how we ran them and every raw result are in [`benchmark/`](benchmark).

</details>

## The gears

| Gear | When | Effort | Runs on |
|---|---|---|---|
| `plan` | Architecture and planning | high | your chat |
| `debug` | Bugs with an unknown cause | high | your chat |
| `code` | Everything else | medium | your chat |
| `review` | Checking existing code | low | your chat |
| `parallel` | Several big, independent pieces | medium | your chat, plus one Sonnet agent per piece |

Your chat stays on the model you chose. The table was made with Opus in mind, and it also works on Sonnet and Haiku.

## You stay in control

- **Type `/effort` with a level** and autogear pauses. Your choice wins until you type `/autogear on`.
- **Write `ultrathink`** in a message and that message keeps the extra effort. autogear carries on after it.
- **`/autogear`** shows the table and the current gear.
- **`/autogear off`** and **`/autogear on`** stop and start it for this session.
- Slash commands keep their own effort.
- If `CLAUDE_CODE_EFFORT_LEVEL` is set, autogear stays out of the way.

## How it works

1. You send a message.
2. Haiku, a small and fast model, reads it and answers with one word, such as `debug`. This takes about 0.7 seconds.
3. autogear sends your message to your usual model with the effort for that gear.

**Why change the effort and not the model?** Claude Code keeps your conversation in a cache, so it does not pay full price for it again on each message. Changing the model throws that cache away. At list prices, moving a 100,000-token chat from Opus 5.6 to Sonnet 5.6 for one message only pays off if the answer is tens of thousands of tokens long. That almost never happens, so autogear leaves your model alone.

Changing the effort keeps the cache, but only on newer models. We measured it:

| Models | After a change of effort |
|---|---|
| Opus 5.5 and 5.6, Sonnet 5.5 and 5.6, Haiku 5.5, Fable 5.1 and 5.2 | The cache is kept |
| Opus 4.7, 4.8 and 5, Sonnet 4.6 and 5 | The whole chat is paid for again |

That is why autogear steps aside on older models.

If Haiku is slow or gives no clear answer, your message goes out in the `code` gear after 2.5 seconds at most.

## Good to know

- **Privacy.** Haiku gets the start and end of your message (up to 2,000 characters), through the same account as your chat. autogear saves none of it.
- **Cost.** One label costs about $0.00004, or one cent for 250 messages. The agent's description adds about 180 tokens to each session.
- **It can guess wrong**, about 1 time in 20. Use `/autogear off` or set `/effort` when you want full control, and please [report the message](https://github.com/eqbal/autogear/issues/new?template=wrong-gear.yml).
- **Agents are for large pieces only.** They cost more, because each one reads the project again and Claude checks its work. In our test, splitting three small modules [cost about twice as much](benchmark#splitting-work) and was no faster, so Claude now builds pieces like that itself. We have not measured large ones yet.
- **It works message by message.** If you send a message while Claude is still working, it joins the current gear.
- **Resumed sessions** start in the `code` gear until your next message.

## Tests

**Picking the gear: about 95% right.** We wrote 139 example messages in 11 languages, with vague and misleading ones among them. We tuned the instructions on 72 of them. The score, 127 of 134, comes from the other 67, each labelled twice. All of them are in [`evals/labels.json`](evals/labels.json).

The live checks run real sessions and read the effort of each request as it goes out. They cover changing `/effort` and `/model`, skills, plan mode, compacting, resuming, messages sent while Claude works, Haiku being out of reach, older models, and main chats on Opus, Sonnet and Haiku. They ran on Claude Code 2.1.355 on macOS. The unit tests also pass on 2.1.340, 2.1.352 and 2.1.357, and on Linux and Windows.

```bash
claude plugin test .          # unit tests, free
node evals/labels.mjs final   # label score, less than a cent
node evals/live.mjs           # live checks, about $1.40
node evals/parallel.mjs       # splitting work, about $1
```

## Change the table

Fork this repo and edit `GEARS` in [`hooks/gears.ts`](hooks/gears.ts). Update the table in this README and the efforts in `tests/` to match, since the checks compare them. The agent's model and effort are at the top of [`agents/implementer.md`](agents/implementer.md). To try your copy, run `claude --plugin-dir path/to/your/copy`.

## Contributing

The most useful thing you can send is a message that got the wrong gear: [report it here](https://github.com/eqbal/autogear/issues/new?template=wrong-gear.yml). For a code change, run `claude plugin test .` and `node scripts/check-docs.mjs` before you open a pull request.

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
