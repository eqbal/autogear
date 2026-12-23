# Benchmark

The same tasks, done by Claude Code in three setups:

| Setup | Effort |
|---|---|
| `xhigh` | Always `xhigh`, no plugin |
| `medium` | Always `medium`, no plugin |
| `autogear` | Starts at `medium`, with autogear |

## Tasks

| Task | What Claude is asked to do | What the hidden check looks at |
|---|---|---|
| `small-edit` | Fix a year and a spelling mistake | The page, now and in a later year |
| `planted-review` | Review a commit with six planted bugs | Which bugs were found, and false alarms |
| `hard-bug` | Find out why some customers pay twice | Slow gateways, double clicks, retries |
| `design-sync` | Design and build offline sync for notes | 14 rules, such as edits made on two devices |
| `parallel-build` | Build three modules from a spec | 19 rules from the spec |

## How it is run

- Each run starts in a new folder. Claude never sees the check.
- Every setup uses the same exact model, version, permissions and budget.
- The setups take turns, so a slow hour touches all of them.
- Time is from start to finish of the whole session. Cost is the list price, with the label calls included.
- Each check fails on the untouched code and passes on a reference answer, which is in the `answer` folder. `planted-review` has no such folder, since its answer is a list.

```bash
node benchmark/run.mjs --runs 1                                      # everything once, about $7
node benchmark/run.mjs --tasks hard-bug --setups autogear --runs 1   # one task, one setup
```

It uses your own Claude Code login. Results go to `benchmark/results/`. The notes at the top of each file say what was special about those runs.

## What it does not show

- **Whether high effort gives better work.** All three setups solve these tasks, so they cannot tell a good answer from a great one.
- **Very long sessions.** The longest chat here has eight messages.
- **An exact saving.** Against `xhigh`, the three rounds of single tasks saved 44%, 22% and 11% of the cost. That is enough to see a direction, not a precise number.
- **Other languages.** All tasks are small JavaScript projects.

## One chat

Real work is rarely one message in a new chat. So we also gave Claude the five tasks in one chat, in one repository, with three short messages between them, such as "Commit that with a short message." That makes eight messages. We did this twice for each setup, on Opus 5.6. These are the averages for one chat:

| | Cost | Time | Checks passed |
|---|---|---|---|
| Always `xhigh` | $2.20 | 533 s | 100% |
| autogear | $1.45 | 311 s | 97.5% |
| Always `medium` | $1.38 | 296 s | 100% |

- Against `xhigh`, autogear cost 28% less in one round and 39% less in the other.
- It missed one check, in one round: the text of the footer in `small-edit`. That message ran at `medium`, the same effort as in the `medium` setup.
- It chose low for the review, high for the bug and the design, and medium for the rest. In one round it stayed at high for the commit after the bug fix.

```bash
node benchmark/one-chat.mjs --rounds 1   # all three setups, about $5
```

The results are in [`results/extra/`](results/extra).

## Switching models

autogear changes the effort and keeps the model. To see whether that is right, we ran the chat above in two more ways, with autogear setting the effort and `/model` moving some messages to Sonnet 5.6:

| | Cost | Time | Chats with a mistake |
|---|---|---|---|
| Opus for everything (autogear) | $1.44 | 311 s | 1 of 3 |
| Sonnet for the three modules only | $1.43 | 274 s | 0 of 2 |
| Sonnet for all five coding messages | $1.30 | 304 s | 2 of 2 |

Every mistake was the same failed check, the text of the footer in `small-edit`. We ran that task alone on Sonnet three more times, and it dropped the space in "© 2026 Acme" each time.

In a new chat there is no earlier text to read again, so the price of the model counts in full. One task in each new chat, at `medium`, without the plugin:

| Task | Opus 5.6 | Sonnet 5.6 |
|---|---|---|
| Three small modules | $0.61 | $0.32 |
| Design, then build | $0.79 | $0.36 |
| Hard bug | $0.29 | $0.17 |

Sonnet passed every check in these six runs. So these tasks do not show what Opus is better at.

```bash
node benchmark/one-chat.mjs --rounds 1 --setups build,switch                                       # about $3
node benchmark/run.mjs --runs 1 --setups medium --model claude-sonnet-5-6 --tasks hard-bug         # about $0.20
```

## Splitting work

We also built three small modules, much like `parallel-build`, with one Sonnet agent per module. We did this four times, on Opus 5.6 with Sonnet 5.6 agents.

| | Cost | Time |
|---|---|---|
| Three agents | $1.30 to $1.40 | 188 to 210 s |
| One chat (`parallel-build` at `medium` and with autogear) | $0.50 to $0.83 | 116 to 290 s |

The agents wrote far more text for the same job, about 54,000 tokens each time. That is why autogear only asks for agents when each piece is a large job.
