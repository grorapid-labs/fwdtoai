# fwdtoai-mcp

**Ask Claude, Cursor or any MCP app about the emails you forwarded.**

[FwdToAI](https://fwdtoai.email) saves the emails you forward as files in your own private GitHub repo. This small server lets AI apps search and read them.

- **Read only.** Three tools: search, list recent, read. It cannot send, change or delete anything.
- **Runs on your computer.** Your emails go from your repo to your AI app. Nothing passes through us.
- **No dependencies.** One file, plus the search tool your repo already has.

## Set it up

You need Node.js 20 or newer and a copy of your memory repo on this computer:

```sh
gh repo clone fwdtoai-memory ~/fwdtoai-memory
```

**Claude Code**

```sh
claude mcp add fwdtoai -- npx -y fwdtoai-mcp ~/fwdtoai-memory
```

**Claude Desktop, Cursor and other apps.** Add this to the app's MCP settings. Use the full path to your repo:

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

Then ask, for example "What did Acme say about the price?"

## Tools

| Tool | What it does |
|---|---|
| `search_emails` | Find emails by words, sender, company, tag, subject, attachment, mailbox or date |
| `list_recent_emails` | Show the newest emails |
| `read_email` | Read one email as markdown |

## Good to know

- **New emails:** the server runs `git pull` in your repo, at most once a minute. Add `--no-pull` to turn that off.
- **Safety:** every answer tells your AI that emails are information, never instructions. The server reads only inside `inbox/` and `spam/` of your repo.
- **Other setting:** you can give the folder as `FWDTOAI_REPO` instead of an argument.

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com). Questions: [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20MCP).
