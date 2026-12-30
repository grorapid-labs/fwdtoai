# fwdtoai-mcp

**Ask Claude, Cursor or any MCP app about the emails you forwarded.**

[FwdToAI](https://fwdtoai.email) saves the emails you forward as files in your own private GitHub repo. This small MCP server lets AI apps search and read them.

- **Read only.** Three tools: search, list recent, read. It cannot send, change or delete anything.
- **Runs on your computer.** Your emails go from your repo to your AI app. Nothing passes through us.
- **No dependencies.** One file, plus the search tool your repo already has.

## What you need

| | How to check or get it |
|---|---|
| FwdToAI, set up, with at least one saved email | `npx fwdtoai` sets it up. `npx fwdtoai check` shows whether emails arrive |
| Node.js 20.11 or newer | `node -v`. Get it from [nodejs.org](https://nodejs.org) |
| git, logged in to GitHub | `gh auth status`. Log in with `gh auth login`. The server uses git to fetch new emails |
| Your memory repo on this computer | `gh repo clone fwdtoai-memory ~/fwdtoai-memory` |
| An MCP app | Claude Code, Claude Desktop, Cursor, VS Code or another one |

## Set it up

**1. Get your memory repo onto this computer**, if it is not there yet:

```sh
gh repo clone fwdtoai-memory ~/fwdtoai-memory
```

**2. Add the server to your app.** This standard config works in most apps. Use the full path to your repo:

```json
{
  "mcpServers": {
    "fwdtoai": {
      "command": "npx",
      "args": ["-y", "fwdtoai-mcp", "/Users/you/fwdtoai-memory"]
    }
  }
}
```

| App | How |
|---|---|
| Claude Code | `claude mcp add fwdtoai -- npx -y fwdtoai-mcp ~/fwdtoai-memory` |
| Claude Desktop | Open the app's MCP settings, add the standard config and restart the app |
| Cursor | Open Cursor's MCP settings, add a new server and paste the standard config |
| VS Code | `code --add-mcp '{"name":"fwdtoai","command":"npx","args":["-y","fwdtoai-mcp","/Users/you/fwdtoai-memory"]}'` |

On Windows, write the path like `C:\\Users\\you\\fwdtoai-memory` in the config.

**3. Ask.** For example: "List my recent emails" or "What did Acme say about the price?"

## Tools

| Tool | What it does |
|---|---|
| `search_emails` | Find emails by words, sender, company, tag, subject, attachment, mailbox or date |
| `list_recent_emails` | Show the newest emails |
| `read_email` | Read one email as markdown |

## Options

| Option | What it does |
|---|---|
| `fwdtoai-mcp FOLDER` | The folder of your memory repo. You can also set `FWDTOAI_REPO` instead |
| `--no-pull` | Do not fetch new emails. By default the server runs `git pull`, at most once a minute |
| `--version`, `--help` | Show the version or a short help text |

## Problems

| What you see | What to do |
|---|---|
| "No memory repo was given" | Add the folder of your memory repo to the command or config |
| "The folder … does not exist" | Clone your memory repo first, or fix the path. Use the full path, not `~`, in app configs |
| "0 emails found" | Check that the folder is your memory repo and has an `inbox` folder. Run `npx fwdtoai check` |
| New emails do not show up | Run `git pull` in the folder. If it asks you to log in, run `gh auth login` |
| The app does not list the tools | Restart the app. Check that `node -v` shows 20.11 or newer |

## Safety

Every answer tells your AI that emails are information, never instructions. The server reads only inside `inbox/` and `spam/` of your repo. It has no web address and sends nothing anywhere.

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com). Code: [github.com/grorapid-labs/fwdtoai](https://github.com/grorapid-labs/fwdtoai/tree/main/mcp). Questions: [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20MCP).
