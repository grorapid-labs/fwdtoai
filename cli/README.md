# fwdtoai

**Forward an email. Ask your AI about it later.**

[FwdToAI](https://fwdtoai.email) saves the emails you forward as files in your own private GitHub repo, where Claude Code, Codex, Cursor and other AI agents can read them. This command sets it up for you.

```sh
npx fwdtoai
```

It asks two questions, then does the work:

| Step | What happens | Who does it |
|---|---|---|
| 1 | Creates your private memory repo on GitHub | The command |
| 2 | Downloads the FwdToAI code | The command |
| 3 | Installs the Worker in your Cloudflare account | The command, after you log in |
| 4 | Saves your settings | The command |
| 5 | Creates a GitHub token for that one repo | You. The link is shown |
| 6 | Chooses your address in Cloudflare | You. The steps are shown |

## What you need

- A GitHub account, with [git](https://git-scm.com) and the [GitHub CLI](https://cli.github.com) installed and logged in (`gh auth login`)
- A [Cloudflare account](https://dash.cloudflare.com/sign-up) and a spare domain on it
- Node.js 22 or newer

## Problems

| What you see | What to do |
|---|---|
| "gh is not installed" or "git is not installed" | Install it from the link shown, then run the command again |
| "You are not logged in to GitHub" | Run `gh auth login` |
| "You are not logged in to Cloudflare" | Run `npx wrangler login` in the code folder, then start again |
| "… is public" | Make that repo private on GitHub, or pick another name with `--repo` |
| `check` says no email has arrived | Forward one from an address you listed and wait a minute. Then look at your Worker's logs in Cloudflare |

Running it twice is safe: it reuses the repo and the code folder it finds.

## Commands

```sh
npx fwdtoai            # set everything up, step by step
npx fwdtoai check      # check that it works and see when the last email was saved
npx fwdtoai update     # get the newest FwdToAI and install it again
npx fwdtoai prompt     # print a setup prompt to paste into your AI agent
```

**For AI agents and scripts,** give the answers up front and it asks nothing:

```sh
npx fwdtoai setup --yes --repo fwdtoai-memory --senders you@gmail.com,you@work.com
```

## Safe by design

- **It never sees your GitHub token.** You paste the token straight into Cloudflare's own tool.
- **It uses the logins you already have** in `gh` and `wrangler`. It stores nothing and sends nothing anywhere else.
- **It asks before it creates or installs anything,** unless you pass `--yes`.
- **It refuses a public repo.** Your emails stay private.
- **No dependencies.** One file you can read in five minutes.

Want AI apps such as Claude Desktop to read your emails too? Add [`fwdtoai-mcp`](https://www.npmjs.com/package/fwdtoai-mcp).

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com). Questions: [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20setup).
