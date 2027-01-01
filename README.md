# Plan usage

Shows how much of your Claude, ChatGPT and Google plans is used, in one quiet line at the foot of the Coding sidebar. Pointing at it or pressing it shows every limit and when it starts again.

![The line above the Pi mark, and its details](docs/line.png)

## Install

```sh
pi-roam plugin install git:github.com/j10t-dev/roam-plan-usage
```

Needs Pi Roam 1.12 or a newer 1.x, and an Anthropic or OpenAI model provider signed in with an account. An API key has no such limits.

## What it shows

- The line has each plan's five-hour limit. It is green, amber from 75% and red from 90%.
- A number read more than 15 minutes ago is grey, with its age. `–` means there is no reading.
- Only the Pi's owners see it.

## How it works

Roam's server asks Anthropic and OpenAI every five minutes, with the sign-in Roam keeps for the provider, at the addresses Claude Code's and Codex's own usage displays ask. No model runs. The sign-in goes to its own company only; the page gets percentages and times.

When a company doesn't answer, the last reading stays and ages, and the server's log says why. When it asks to wait, the plugin waits.

## The same numbers in a bar on another computer

If the folder `/run/plan-usage` exists on Roam's computer, the plugin writes `claude.json` and `chatgpt.json` there: `{ "readAt": <seconds since 1970>, "answer": … }`. The answer has the company's own shape, cut down to limits, times, the plan's name and its credits. A bar elsewhere can read them over SSH, so that one computer asks for all. Set `PLAN_USAGE_FOLDER` for another folder.

Google's number comes only through this folder, because Roam has no sign-in whose Antigravity usage can be asked. [ai-usagebar](https://github.com/akitaonrails/ai-usagebar) reads it where Antigravity is signed in. Put its `session_pct`, `session_reset`, `weekly_pct` and `weekly_reset` into `google.json`, in the same wrapping.

To make the folder at each start, for a Roam that runs as `roam` and a reader in the group `admin`, put this line into `/etc/tmpfiles.d/plan-usage.conf`:

```text
d /run/plan-usage 2770 roam admin
```

## Limits

- **Neither address is documented.** If a company changes its answer, its number goes grey and then old.
- With several accounts at one company, it shows the first one signed in.
- Google's number is only as new as the other computer's last visit.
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
