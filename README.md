# Milestone Deadline Check

**Only 1 in 6 GitHub milestones is closed by its due date.** We measured 17,790 of them ([the Deadline Study](https://zavqera.com/deadlines)). This action tells you where your repository stands, and warns you before the next one slips.

On every run it:

- **flags overdue milestones** (and the ones whose work is done but were never closed),
- **warns about milestones due soon** (default: within 3 days),
- **scores your track record**: the share of past milestones closed by their due date, measured with the same rules as the study, next to the 16.4% benchmark,
- writes it all to the **job summary**, as **annotations**, and as **outputs** you can use in later steps,
- gives you a **README badge** with your score.

No dependencies, no external service: it reads your milestones with the workflow's own token, and nothing leaves GitHub.

## Quick start

`.github/workflows/deadlines.yml`:

```yaml
name: Deadlines
on:
  schedule:
    - cron: "17 8 * * 1-5"   # weekday mornings (UTC)
  milestone:
    types: [created, edited, closed, opened]
  workflow_dispatch:

permissions:
  issues: read   # milestones are part of the Issues API

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: abdalrhmanata-gif/milestone-deadline-check@v1.0.1
```

That's it. Open the run to see the report.

## What the report looks like

> ## Milestone deadlines
>
> ### Overdue (1)
>
> | Milestone | Due | Overdue by | Open / closed |
> |---|---|---|---|
> | v2.4 | 2026-12-01 | 9 days | 3 / 12 |
>
> ### Due soon (1)
>
> | Milestone | Due | Days left | Open / closed |
> |---|---|---|---|
> | v2.5 | 2026-12-12 | 2 | 5 / 1 |
>
> ### Track record
>
> **26.1%** of 165 milestones were closed by their due date — above the 16.4% measured across 17,790 public GitHub milestones.

## Inputs

| Input | Default | What it does |
|---|---|---|
| `warn-days` | `3` | Flag open milestones due within this many days. |
| `fail-on-overdue` | `false` | Fail the step when an open milestone is past its due day (useful as a release gate). |
| `summary` | `true` | Write the report to the job summary. |
| `repository` | current repo | Check another repository (`owner/name`). |
| `token` | `github.token` | Token used to read milestones. |

## Outputs

| Output | Example |
|---|---|
| `on-time-pct` | `26.1` (empty when nothing can be scored yet) |
| `scored` | `165` |
| `overdue` | `1` |
| `due-soon` | `1` |
| `badge-markdown` | `[![Deadlines met](https://img.shields.io/badge/...)](https://zavqera.com/deadlines?repo=owner/name)` |

Post to Slack, open an issue or anything else when something is overdue:

```yaml
      - id: deadlines
        uses: abdalrhmanata-gif/milestone-deadline-check@v1.0.1
      - if: steps.deadlines.outputs.overdue != '0'
        run: echo "${{ steps.deadlines.outputs.overdue }} milestone(s) overdue"
```

## How the score is measured

The same rules as the [Deadline Study](https://zavqera.com/deadlines):

- A milestone is scored once its due day ended **at least 7 days ago**, if it has a due date and at least one issue or pull request.
- **On time** = closed by the end of its due day (the whole day counts, in any time zone).
- The rest are **closed late**, **still open with work left**, or **work done, never closed**.
- GitHub keeps only a milestone's latest due date, so a moved date counts as the new date.

## Badge

The job summary includes your badge, or check any public repository at [zavqera.com/deadlines](https://zavqera.com/deadlines#check):

[![Deadlines met](https://img.shields.io/badge/deadlines%20met-26.1%25-yellow)](https://zavqera.com/deadlines)

## Privacy

The action calls only the GitHub API of the runner it runs on, with the token you give it. It sends nothing to ZAVQERA or anyone else. The badge is a static [shields.io](https://shields.io) image; the score in it is the number you copy.

## License

MIT. Made by [ZAVQERA](https://zavqera.com), the checklist app where every step has an owner, a date and proof.
