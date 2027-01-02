# Plan usage

Shows how much of your Claude, ChatGPT and Google plans is used, in one quiet line at the foot of the Coding sidebar. Pointing at it or pressing it shows every limit and when it starts again. Agents hear of it too, but only when the hours of the plan they run on are nearly used up.

![The line above the Pi mark, and its details](docs/line.png)

## Install

```sh
pi-roam plugin install git:github.com/j10t-dev/roam-plan-usage
```

Needs Pi Roam 1.12 or a newer 1.x. Claude's number needs an Anthropic model provider signed in with an account; an API key has no such limits. For ChatGPT's and Google's, see below.

## What it shows

- The line has each plan's five-hour limit. It is green, amber from 75% and red from 90%.
- A number read more than 20 minutes ago, or before its five hours started again, is grey, with its age. `–` means there is no reading, or no five-hour limit at the moment.
- Only the Pi's owners see the line.

## What agents are told

Nothing, until 90% of a limit of a few hours, such as Claude's five, is used on the plan they run on. Then one sentence stands in their prompt: when the limit starts again, and to work on at full speed but leave the work so that it can be picked up, with files saved and the next step written down. It never asks them to save: an allowance that isn't used is lost.

The sentence stays the same until the limit starts again, because each change of a prompt makes the model read it anew. It says nothing on a reading older than an hour, to agents on another company's model, or to those paid for by an API key. Of the week's limits agents hear nothing.

## The readings are kept

Every quarter of an hour a line goes into `j10t.plan-usage/readings.jsonl` in Roam's data folder, with what was used of each plan's five hours and week: `{"at":"2027-01-02T12:00:00Z","claude":{"fiveHours":88,"week":67}}`. A plan that wasn't read since the last line is left out. It grows by about 4 MB a year. The last 60 days are also in the shared folder, as `readings.jsonl`. From these it can be told how much of a week one full window takes.

## How it works

Roam's server asks every five minutes, with the sign-in Roam keeps for the provider, at the addresses Claude Code's and Codex's own usage displays ask. No model runs. The sign-in goes to its own company only; the page gets percentages and times.

| Plan | Where its number comes from |
| --- | --- |
| Claude | The **Anthropic** provider |
| ChatGPT | The **OpenAI Codex** provider. Roam's newer **OpenAI** sign-in may only ask models, so with that one alone the number comes from the shared folder |
| Google | The shared folder |

When a company doesn't answer, the last reading stays and ages, and the server's log says why. When it asks to wait, the plugin waits.

## The shared folder

If the folder `/run/plan-usage` exists on Roam's computer, other programs can share their readings with Roam there. Set `PLAN_USAGE_FOLDER` for another folder. Each plan has a file, `claude.json`, `chatgpt.json` or `google.json`: `{ "readAt": <seconds since 1970>, "answer": … }`.

- **Roam writes** the plans it asks for itself. The answer has the company's own shape, cut down to limits, times, the plan's name and its credits. So a bar on another computer can show the same numbers, read over SSH, and one computer asks for all.
- **Roam reads** the plans it has no sign-in for.
  - **ChatGPT, through [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI):** `from-cliproxyapi/` has a script and a systemd timer for where it runs. The script uses its management API and never sees the sign-in.
  - **Google, through [ai-usagebar](https://github.com/akitaonrails/ai-usagebar):** it reads Antigravity's usage on a computer signed in to it. Put `session_pct`, `session_reset`, `weekly_pct` and `weekly_reset` from its cache into `google.json`'s `answer`.

To make the folder at each start, for a Roam that runs as `roam` and a reader in the group `admin`, put this line into `/etc/tmpfiles.d/plan-usage.conf`:

```text
d /run/plan-usage 2770 roam admin
```

## Limits

- **Neither address is documented.** If a company changes its answer, its number turns grey and ages.
- With several accounts at one company, it shows the first one whose sign-in works. Agents on the others are told of that one's limits as well.
- Agents are told only of model providers that stand at the top of the Pi, for everyone. A new one counts after five minutes at most.
- A number from the shared folder is only as new as its last writer made it.
- Asking with an OpenAI Codex sign-in is tested against made-up answers only, not yet with a real one.
- While its provider in Roam has settings of its own, such as a header or a changed model, Roam gives plugins no sign-in for it, also after they are taken out again. Its number then comes from the shared folder, or turns grey and ages. Roam's log says so.
- Without the folder, a restart of Roam forgets the readings until the next answer.
- A Roam update can move the line: it is placed by Roam's own `data-coding-rail-scroll` mark. Nothing else breaks. Run the tests after an update: they check the place in a real page.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test   # needs Chrome or Chromium
```

MIT. The marks are Pi Roam's own.
