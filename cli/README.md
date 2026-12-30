# fwdtoai

**Forward an email. Ask your AI about it later.**

[FwdToAI](https://fwdtoai.email) saves the emails you forward as files in your own private GitHub repo, where Claude Code, Codex, Cursor and other AI agents can read them. This command sets it up for you.

```sh
npx fwdtoai@latest
```

It asks a few questions and does the rest. Press Enter to accept a suggested answer.

| Step | What happens | Who does it |
|---|---|---|
| 1 | Logs in to GitHub and Cloudflare, and helps you install what is missing | The command. You press Allow in the browser |
| 2 | Asks for a repo name and the addresses you forward from | You |
| 3 | Creates your private repo, installs the Worker and saves the settings | The command |
| 4 | Creates a GitHub token for that one repo | You. The page opens filled in |
| 5 | Turns on Email Routing for a spare domain and makes your address | The command |
| 6 | Waits for your first email, then connects your AI apps | Both |

Stopped halfway? Run it again. It carries on where you were.

## What you need

- [Node.js](https://nodejs.org) 22 or newer
- A [GitHub account](https://github.com/signup)
- A [Cloudflare account](https://dash.cloudflare.com/sign-up) with a spare domain on it. A domain that already gets email is never changed

## Commands

```sh
npx fwdtoai@latest            # set everything up, step by step
npx fwdtoai@latest check      # check that it works and see when the last email was saved
npx fwdtoai@latest connect    # let Claude, Cursor, Codex or VS Code read your emails
npx fwdtoai@latest update     # install the newest FwdToAI
npx fwdtoai@latest prompt     # print a setup prompt to paste into your AI agent
```

Keep the `@latest`. Without it, npx can run an old copy from your computer.

**For AI agents and scripts,** give the answers up front and it asks nothing. All options are in `--help`:

```sh
npx -y fwdtoai@latest --yes --senders you@gmail.com --address me@yourdomain.com
```

## Safe by design

- **It never sees your GitHub token.** You paste the token straight into Cloudflare's own tool.
- **It uses the logins you already have** in `gh` and `wrangler`. It remembers only your choices, such as the repo name, in `~/.fwdtoai`. It sends nothing to us.
- **It asks before it creates or installs anything,** unless you pass `--yes`.
- **It refuses a public repo.** Your emails stay private.
- **It keeps what is there.** A Worker you already have keeps its settings, and your AI apps keep theirs.
- **No dependencies.** Three short files you can read yourself.

## Problems

| What you see | What to do |
|---|---|
| `npx: command not found` | Install [Node.js](https://nodejs.org), open a new terminal and try again |
| "This is an older version" | Run `npx fwdtoai@latest` |
| Any network or cache error from npm | Run `npm cache verify`, then try again |
| The browser says it cannot reach `localhost:8976` | You are on another computer, such as over SSH. Run `npx wrangler login --device` in `~/.fwdtoai/code`, then start again |
| "You need to verify your email address" | Open [your Cloudflare profile](https://dash.cloudflare.com/profile) and verify it |
| No domain to choose | Add a spare domain to Cloudflare, or [buy one there](https://dash.cloudflare.com/?to=/:account/domains/register) |
| "GitHub refused the login in GH_TOKEN" | Run `unset GH_TOKEN GITHUB_TOKEN`, then try again |
| The email arrives but is not saved | The command shows the reason. After setup, look at your Worker's **Logs** in Cloudflare |
| `check` says no email has arrived | Forward one from an address you listed and wait a minute |
| An AI app says `spawn npx ENOENT` | Run `npx fwdtoai@latest connect` |

Still stuck? [Open an issue](https://github.com/grorapid-labs/fwdtoai/issues) or email [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20setup).

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com). Questions: [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20setup).
