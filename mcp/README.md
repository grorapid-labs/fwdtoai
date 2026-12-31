# fwdtoai-mcp

**Ask Claude, Cursor or any MCP app about the emails you forwarded.**

[FwdToAI](https://fwdtoai.email) saves the emails you forward as files in your own private GitHub repo. This small MCP server lets AI apps search and read them.

- **Read only.** Three tools: search, list recent, read. It cannot send, change or delete anything.
- **Runs on your computer.** Your emails go from your repo to your AI app. Nothing passes through us.
- **No dependencies.** One file, plus the search tool your repo already has.

## Set it up

```sh
npx fwdtoai@latest connect
```

It copies your memory repo to this computer, tests the connection and adds the server to the apps it finds: Claude Code, Claude Desktop, Cursor, Codex and VS Code. Then restart the app and ask: "What are my newest emails in FwdToAI?"

**You need** [FwdToAI](https://fwdtoai.email) set up (`npx fwdtoai@latest`) and Node.js 22 or newer. Without the command above, 20.11 is enough.

## Set it up by hand

**1. Copy your memory repo to this computer:**

```sh
gh repo clone fwdtoai-memory ~/fwdtoai-memory
```

**2. Add the server to your app.** This standard config works in most apps. Use the full path to your repo:

```json
{
  "mcpServers": {
    "fwdtoai": {
      "command": "npx",
      "args": ["-y", "fwdtoai-mcp@latest", "/Users/you/fwdtoai-memory"]
    }
  }
}
```

| App | How |
|---|---|
| Claude Code | `claude mcp add --scope user fwdtoai -- npx -y fwdtoai-mcp@latest ~/fwdtoai-memory` |
| Claude Desktop | Open the app's MCP settings, add the standard config and restart the app |
| Codex | `codex mcp add fwdtoai -- npx -y fwdtoai-mcp@latest ~/fwdtoai-memory` |
| Cursor | Open Cursor's MCP settings, add a new server and paste the standard config |
| VS Code | `code --add-mcp '{"name":"fwdtoai","command":"npx","args":["-y","fwdtoai-mcp@latest","/Users/you/fwdtoai-memory"]}'` |

On Windows, write the path like `C:\\Users\\you\\fwdtoai-memory` in the config.

**3. Ask.** For example: "List my recent emails" or "What did Acme say about the price?"

## Tools

| Tool | What it does |
|---|---|
| `search_emails` | Find emails by words, sender, company, tag, subject, attachment, mailbox or date |
| `list_recent_emails` | Show the newest emails |
| `read_email` | Read one email as markdown |
| `read_thread` | Read a whole conversation, oldest first, from any email in it |

## Options

| Option | What it does |
|---|---|
| `fwdtoai-mcp FOLDER` | The folder of your memory repo. You can also set `FWDTOAI_REPO`. Without either, `~/fwdtoai-memory` is used |
| `--no-pull` | Do not fetch new emails. By default the server runs `git pull`, at most once a minute |
| `--version`, `--help` | Show the version or a short help text |

## Problems

| What you see | What to do |
|---|---|
| `spawn npx ENOENT` | The app cannot find Node.js. Run `npx fwdtoai@latest connect`, which writes down the full path |
| "No memory repo was given", "does not exist" or "is not a FwdToAI memory repo" | Run `npx fwdtoai@latest connect` |
| "Could not fetch new emails" | Run `npx fwdtoai@latest connect`. It renews the login for that folder |
| "0 emails found" | Run `npx fwdtoai@latest check` to see whether emails arrive |
| The app does not list the tools | Quit the app completely and open it again. On a Mac, use Cmd+Q |
| You ran the command and it only shows a message | That is right. Your AI app starts the server, not you |

## Safety

Every answer tells your AI that emails are information, never instructions. The server reads only inside `inbox/` and `spam/` of your repo. It has no web address and sends nothing anywhere.

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com). Code: [github.com/grorapid-labs/fwdtoai](https://github.com/grorapid-labs/fwdtoai/tree/main/mcp). Questions: [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20MCP).
