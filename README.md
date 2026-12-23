# autogear

**An automatic gearbox for Claude Code.** You just type. autogear works out what kind of task it is and sets the right effort for it, so you don't have to keep changing `/effort` and `/model`.

![You send a message. Haiku, a tiny and fast model, labels it, here as debug. Claude then works at the effort for that label: plan high, debug high, code medium, review low, parallel medium.](assets/how-it-works.png)

```
❯ uploads fail at random, no idea why
⚙ code → debug · Opus 5.6 · effort medium → high
⏺ Check the status code of a failed upload first…

❯ review this function
⚙ debug → review · Opus 5.6 · effort high → low
⏺ Pass an initial value to reduce…
```

## Install

In Claude Code, type:

```
/plugin install autogear --marketplace eqbal/autogear
```

Start a new session and work as usual. There is nothing to set up.

## Does it help?

We gave Claude the same five coding tasks in three ways: always at `xhigh`, always at `medium`, and with autogear. Hidden checks scored each result. All runs used Opus 5.6.

| | Cost | Time | Score |
|---|---|---|---|
| Always `xhigh` | $3.27 | 24 min | 98% |
| **autogear** | **$1.83** | **9 min** | **100%** |
| Always `medium` | $1.81 | 8 min | 98% |

**Against always `xhigh`, autogear cost 44% less and took 62% less time.** Nearly all of that came from the two biggest tasks. On small ones there was little difference.

**Always `medium` was just as cheap.** If you never leave `medium`, autogear will not save you money. What it adds is high effort for plans and hard bugs, without you having to think about it.

This is one run per task, so read it as an estimate and not a promise. Costs are list prices.

<details>
<summary>Each task</summary>

| Task | Always `xhigh` | autogear | Always `medium` |
|---|---|---|---|
| Small edit | $0.12, 16 s | $0.11, 14 s | $0.15, 23 s |
| Code review | $0.14, 22 s | $0.13, 19 s | $0.13, 20 s |
| Hard bug | $0.31, 57 s | $0.31, 53 s | $0.29, 48 s |
| Design, then build | $1.37, 753 s | $0.69, 174 s | $0.75, 179 s |
| Three small modules | $1.34, 589 s | $0.59, 290 s | $0.50, 213 s |

The tasks, the hidden checks and the raw results are in [`benchmark/`](benchmark). To run it yourself, use `node benchmark/run.mjs --runs 1`. It costs about $7.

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

## What you see

- **A line in the chat** each time something changes: the gear, the model and the effort.
- **A row under the prompt** with the current gear. When agents are running, it shows how many, and what they run on:

```
⚙ parallel · Opus 5.6 · medium  ⇉ 3 agents · Sonnet 5.6 · medium
```

## You stay in control

- **Change `/effort` yourself** and autogear pauses. Your choice wins.
- **`/autogear`** shows the table and the current gear.
- **`/autogear off`** and **`/autogear on`** stop and start it for this session.
- Slash commands and skills keep their own effort.
- If `CLAUDE_CODE_EFFORT_LEVEL` is set, autogear stays out of the way.

## How it works

1. You send a message.
2. Haiku, a small and fast model, reads it and answers with one word, such as `debug`. This takes about 0.7 seconds.
3. autogear sends your message to your usual model with the effort for that gear.

**Why change the effort and not the model?** Claude Code keeps your conversation in a cache, so it does not pay full price for it again on each message. Changing the effort keeps that cache. Changing the model throws it away. In our test, one message in a medium-sized chat cost $0.017 after an effort change and $0.088 after a model change.

If Haiku is slow or gives no clear answer, your message goes out in the `code` gear after 2.5 seconds at most.

## Good to know

- **Privacy.** Haiku gets the start and end of your message (up to 2,000 characters), through the same account as your chat. autogear saves none of it.
- **Cost.** One label costs about $0.00004, or one cent for 250 messages. The agent's description adds about 130 tokens to each session.
- **It can guess wrong.** Use `/autogear off` or set `/effort` when you want full control.
- **Agents are for large pieces only.** They cost more, because each one reads the project again and Claude checks its work. In our test, splitting three small modules cost about three times as much and was no faster, so Claude now builds pieces like that itself. We have not measured large ones yet.
- **It works message by message.** If you send a message while Claude is still working, it joins the current gear.
- **Resumed sessions** start in the `code` gear until your next message.

## Tests

**Picking the gear: about 95% right.** We wrote 139 example messages in 11 languages, with vague and misleading ones among them. We tuned the instructions on 72 of them. The score, 127 of 134, comes from the other 67, each labelled twice. All of them are in [`evals/labels.json`](evals/labels.json).

The live checks run real sessions and read the effort of each request as it goes out. They cover changing `/effort` and `/model`, skills, plan mode, compacting, resuming, messages sent while Claude works, Haiku being out of reach, and main chats on Opus, Sonnet and Haiku. Tested on Claude Code 2.1.355 on macOS.

```bash
claude plugin test .          # unit tests, free
node evals/labels.mjs final   # label score, less than a cent
node evals/live.mjs           # live checks, about $1
node evals/parallel.mjs       # splitting work, about $1
```

## Change the table

Fork this repo and edit `GEARS` in [`hooks/gears.ts`](hooks/gears.ts). The agent's model and effort are at the top of [`agents/implementer.md`](agents/implementer.md). To try your copy, run `claude --plugin-dir path/to/your/copy`.

## Uninstall

```
/plugin uninstall autogear@autogear
/plugin marketplace remove autogear
```

## License

[MIT](LICENSE)
