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
- **Long sessions.** Each run is one message in a new chat.
- **An exact saving.** Against `xhigh`, the three rounds saved 44%, 22% and 11% of the cost. That is enough to see a direction, not a precise number.
- **Other languages.** All tasks are small JavaScript projects.

## Splitting work

We also built three small modules, much like `parallel-build`, with one Sonnet agent per module. We did this four times, on Opus 5.6 with Sonnet 5.6 agents.

| | Cost | Time |
|---|---|---|
| Three agents | $1.30 to $1.40 | 188 to 210 s |
| One chat (`parallel-build` at `medium` and with autogear) | $0.50 to $0.83 | 116 to 290 s |

The agents wrote far more text for the same job, about 54,000 tokens each time. That is why autogear only asks for agents when each piece is a large job.
