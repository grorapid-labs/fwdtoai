# FwdToAI

**Forward an email. Ask your AI about it later.**

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/free-dark.svg">
  <img src="docs/free.svg" width="270" alt="Free. Open source, MIT licence.">
</picture>
</p>

[![fwdtoai on npm](https://img.shields.io/npm/v/fwdtoai?label=fwdtoai&color=14171c)](https://www.npmjs.com/package/fwdtoai)
[![fwdtoai-mcp on npm](https://img.shields.io/npm/v/fwdtoai-mcp?label=fwdtoai-mcp&color=14171c)](https://www.npmjs.com/package/fwdtoai-mcp)
[![MIT licence](https://img.shields.io/badge/licence-MIT-14171c)](LICENSE)

FwdToAI saves every email you forward as a file in your own private GitHub repo. Claude Code, Codex, Cursor and other coding agents read it there. Your inbox stays closed.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/how-it-works-dark.svg">
  <img src="docs/how-it-works.svg" width="880" alt="You forward an invoice. It is saved in your repo with tags, total and attachment. You ask your AI when it is due and it answers.">
</picture>
</p>

[Quick start](#quick-start) · [Set it up](#set-it-up) · [MCP](#use-it-in-claude-desktop-cursor-and-other-mcp-apps) · [Forward automatically](#forward-automatically) · [Ask your AI](#ask-your-ai) · [Settings](#settings) · [Who can send](#who-can-send-you-email) · [Pick your address](#pick-your-address) · [Safety](#safety) · [Problems](#problems) · [Website](https://fwdtoai.email)

## Quick start

```sh
npx fwdtoai@latest
```

One command creates your private repo, installs FwdToAI in your Cloudflare account, makes your address and waits for your first email. It asks a few questions and opens each page you need.

**You need:** [Node.js](https://nodejs.org) 22 or newer, a [GitHub account](https://github.com/signup), a [Cloudflare account](https://dash.cloudflare.com/sign-up) and a spare domain on it. The command helps you with the rest, such as git and the GitHub CLI.

Already set up? Let Claude, Cursor, Codex and VS Code read your emails:

```sh
npx fwdtoai@latest connect
```

## Why FwdToAI

- **Your AI reads only what you forward.** No inbox access, no connector, no OAuth screen.
- **It can't send email.** So it can't send as you, and it can't send spam.
- **Your emails are plain files in your repo.** No database and no lock-in. Switch AI tools and the files are still yours.
- **Small on purpose.** One Cloudflare Worker, four libraries, 74 automated tests.

Looking at other tools? See the [alternatives](https://fwdtoai.email/alternatives), compared side by side.

## What is in this repo

| Part | Where | What it does |
|---|---|---|
| The Worker | [`src/`](src) | Receives your email and saves it to your repo. Runs in your Cloudflare account |
| [`fwdtoai`](https://www.npmjs.com/package/fwdtoai) | [`cli/`](cli) | Sets everything up: `npx fwdtoai@latest`. Also checks, updates and connects your AI apps |
| [`fwdtoai-mcp`](https://www.npmjs.com/package/fwdtoai-mcp) | [`mcp/`](mcp) | Lets MCP apps search and read your emails. Read only |

## Two repos: ours and yours

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/two-repos-dark.svg">
  <img src="docs/two-repos.svg" width="880" alt="Our code: grorapid-labs/fwdtoai, public, install it once. Your email: your-name/fwdtoai-memory, private, open it in your AI.">
</picture>
</p>

Your email never goes into this repo. FwdToAI refuses to save email to a public one.

## Set it up

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/setup-dark.svg">
  <img src="docs/setup.svg" width="880" alt="1. Create a private repo for your email, on GitHub, done by your agent. 2. Create a token for that repo, on GitHub, done by you. 3. Install FwdToAI, on Cloudflare, done by your agent. 4. Choose your address, on Cloudflare, done by you. 5. Forward a test email, from your mailbox, done by you.">
</picture>
</p>

**You need** a [GitHub account](https://github.com/signup), a [Cloudflare account](https://dash.cloudflare.com/sign-up) and a domain on Cloudflare.

> [!WARNING]
> Use a spare domain. If the domain already gets email, setup will stop that email from arriving.

### With one command

```sh
npx fwdtoai@latest
```

- **Creates** your private repo, installs FwdToAI in your Cloudflare account and makes your address.
- **Leaves you one step in the browser:** the GitHub token. The page opens with everything filled in, and you paste the token straight into Cloudflare's own tool.
- **Waits for your first email.** If it is refused, you see why and can fix it there.
- **Never touches a domain that already gets email.**

You can stop at any time. Run it again and it carries on. More in [cli/README.md](cli/README.md).

### With your agent

Paste this into Claude Code, Codex or Cursor:

```text
Set up FwdToAI for me. It saves the emails I forward as files in my private GitHub repo.

1. Ask me two things: which email addresses I will forward from, and which spare domain in my Cloudflare account to use.
2. Run this with my answers: npx -y fwdtoai@latest --yes --senders you@gmail.com --address me@yourdomain.com
   It creates the private repo, installs the Worker in my Cloudflare account and creates the address.
3. If it stops, tell me what it says and help me fix it. Then run the same command again. It carries on where it stopped.
4. At the end it prints what is left, such as the GitHub token. Give me that link and that command. I paste the token in my own terminal.
5. Ask me to forward a test email. Then run: npx -y fwdtoai@latest check
6. Ask whether my AI apps on this computer may read the emails. If yes, run: npx -y fwdtoai@latest connect --yes

Rules:
- Never ask for the token in this chat, and never write it to a file.
- Never turn on Email Routing for a domain that already receives email. That would stop my normal email.
- If a step fails twice, stop and ask me.
```

Stuck? Set it up by hand, or [open an issue](https://github.com/grorapid-labs/fwdtoai/issues) and we'll help.

### By hand

You need git, npm, Node.js 22 or newer and the [GitHub CLI](https://cli.github.com).

1. Create your private repo and install FwdToAI:

   ```sh
   gh repo create fwdtoai-memory --private --add-readme

   git clone https://github.com/grorapid-labs/fwdtoai
   cd fwdtoai
   npm install
   npx wrangler login
   npx wrangler deploy
   ```

2. [Create a GitHub token](https://github.com/settings/personal-access-tokens/new?name=fwdtoai&description=Saves+forwarded+email&expires_in=366&contents=write). Choose **Only select repositories** and pick `fwdtoai-memory`.
3. Add your settings. Each command asks for the value:

   ```sh
   npx wrangler secret put GITHUB_REPO       # your-name/fwdtoai-memory
   npx wrangler secret put GITHUB_TOKEN      # the token from step 2
   npx wrangler secret put ALLOWED_SENDERS   # you@gmail.com,you@work.com
   ```

4. In Cloudflare, open **Compute > Email Service > Email Routing** and turn it on for your spare domain.
5. Open **Routing Rules** and click **Create routing rule**. Enter an address such as `me@yourdomain.com`, choose **Send to a Worker**, then `fwdtoai`.
6. Forward an email to that address. A file should appear in `inbox/me/` in your repo, usually within a minute.

<details>
<summary>Set it up in the browser instead</summary>

1. [Create your private repo](https://github.com/new?name=fwdtoai-memory&visibility=private). Choose **Private** and turn on **Add README**.
2. Create the token from step 2 above.
3. Click the button and fill in the three settings. Then do steps 4 to 6.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/grorapid-labs/fwdtoai)

</details>

## Forward automatically

Optional. You can also forward by hand from any mail app.

| | Gmail | Outlook.com |
|---|---|---|
| 1 | Open [Gmail settings](https://mail.google.com/mail/u/0/#settings/fwdandpop), click **Add a forwarding address** and enter your FwdToAI address | Open [Outlook settings](https://outlook.live.com/mail/0/options/mail/forwarding), select **Enable forwarding** and enter your FwdToAI address |
| 2 | Open the confirmation email in your repo and click its link | Select **Keep a copy of forwarded messages** and save |
| 3 | [Create a filter](https://mail.google.com/mail/u/0/#create-filter), such as `invoice`, and choose **Forward it** | Turn on two-step verification if Microsoft asks for it |

Work account? The steps are the same, but your company may block forwarding.

## Ask your AI

Open **your** repo, not this one:

```sh
gh repo clone fwdtoai-memory
cd fwdtoai-memory
claude        # or codex, or open the folder in Cursor
```

Then ask, for example "What price did we agree with Acme?" Run `git pull` first if you forwarded something new.

**Add a note or tag:** what you type above an email becomes its note. A word such as `#tax` becomes a tag.

**Search or export it yourself:**

```sh
node search.mjs deposit --from anna --after 2026-12-01
node search.mjs --tag invoice --export csv    # or pdf, mbox, eml, html, json
node search.mjs --help
```

<details>
<summary>What is saved for each email</summary>

```
inbox/me/2026-12/
  README.md                      list of this month's emails
  2026-12-29-fwd-invoice-118-35187a6362c4.md
  2026-12-29-fwd-invoice-118-35187a6362c4/
    1-invoice-118.pdf            attachments, up to 5 MB per email
    email.json                   every detail, for programs
    original.eml                 the untouched email, up to 10 MB
    preview.html                 how the email looked
    headers.md                   every email header
```

Your repo also gets `AGENTS.md`, `CLAUDE.md` and `search.mjs`, so your AI knows how to find things.

Tags, totals and invoice numbers are picked out automatically. This works best in English and German and can be wrong, so check the email.

</details>

## Use it in Claude Desktop, Cursor and other MCP apps

Coding agents can open your repo directly. Other AI apps connect through [`fwdtoai-mcp`](mcp/README.md), a small MCP server that runs on your computer. It can search and read your emails, and nothing else.

```sh
npx fwdtoai@latest connect
```

It copies your repo to your computer, tests the connection and adds the server to Claude Code, Claude Desktop, Cursor, Codex or VS Code. Your other settings stay as they are.

<details>
<summary>Add it by hand</summary>

Copy your repo with `gh repo clone fwdtoai-memory ~/fwdtoai-memory`. Then add this to your app, with the full path to your repo:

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

In Claude Code, run `claude mcp add --scope user fwdtoai -- npx -y fwdtoai-mcp@latest ~/fwdtoai-memory`.

If the app says `spawn npx ENOENT`, it cannot find Node.js. Use the full path that `which npx` prints, or run the command above, which does this for you.

</details>

| Tool | What it does |
|---|---|
| `search_emails` | Find emails by words, sender, company, tag, subject, attachment, mailbox or date |
| `list_recent_emails` | Show the newest emails |
| `read_email` | Read one email as markdown |
| `read_thread` | Read a whole conversation, oldest first |

**You need** Node.js 20.11 or newer, and git logged in to GitHub (`gh auth login`), because the server fetches new emails with `git pull`, at most once a minute. More in [mcp/README.md](mcp/README.md).

### Email conversations

Ask "What did we agree with Anna?" and your AI reads the whole conversation, oldest first.

- **Any email will do.** FwdToAI follows the links between replies, so one email leads to all of them.
- **The same subject is not enough.** Such emails are listed as possibly related, never mixed in.
- **You see who wrote each one**, and whether the sender is proven.
- **To save every reply, forward automatically.** If you forward only the last email, the earlier ones are there only as quoted text. See [Forward automatically](#forward-automatically).

Coding agents use `node search.mjs --thread <path of any email>`.

### Duplicate emails

Saved the same email twice, for example automatically and by hand? It is shown and counted once, so a €400 invoice stays €400.

- **Every file stays.** The result names the other copies.
- **Your own forward comes first**, because it has your note and tags.
- **Unsure cases are pointed out, not merged.** The same invoice number could also be a reminder or a correction.

Coding agents can add `--all` to see every copy.

## Settings

Change one with `npx wrangler secret put NAME`.

| Setting | What to enter |
|---|---|
| `GITHUB_REPO` | `your-name/fwdtoai-memory` |
| `GITHUB_TOKEN` | The token for that repo |
| `ALLOWED_SENDERS` | The addresses you forward from, separated by commas |
| `BLOCKED_SENDERS` | Optional. Addresses or domains to refuse |

### Who can send you email

`ALLOWED_SENDERS` decides this. Always list your own addresses.

| You enter | Who gets in | Spam check |
|---|---|---|
| `you@gmail.com,you@work.com` | Only you | Skipped for emails you forward by hand |
| `you@gmail.com,*` | You and everyone else | Skipped for yours, done for everyone else |
| `*` | Everyone | Done for your emails too, so some land in `spam/` |

With `*`, anyone who knows the address can add emails, so it is less safe. Automatic forwards are always checked, because someone else wrote them.

### Pick your address

You choose the address when you create the routing rule in Cloudflare. Make it easy to remember or hard to guess.

| Style | Example | Good when |
|---|---|---|
| Easy to remember | `me@yourdomain.com` | Only your own addresses are allowed. This is the default |
| Hard to guess | `inbox-x7k2m9@yourdomain.com` | You accept email from everyone with `*`. Keep the catch-all rule off |

- **Want more than one?** Add another rule. `work@yourdomain.com` gets its own folder, `inbox/work/`.
- **Want to change it?** Add a new rule and delete the old one. No code change, nothing to install again.

## Safety

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/what-gets-in-dark.svg">
  <img src="docs/what-gets-in.svg" width="880" alt="You forward an email by hand: saved. Your mailbox forwards one automatically: saved. An automatic forward looks suspicious: spam folder. A login code is forwarded automatically: not saved. A stranger, or someone faking your address: refused.">
</picture>
</p>

- **Your AI could still be tricked by an email.** FwdToAI removes hidden text and tells your AI not to follow instructions in emails. That lowers the risk but does not remove it.
- **Every change is written down.** If FwdToAI renames an attachment, removes hidden text or moves an email to `spam/`, the email file says so under "Changed when saved". The untouched email stays in `original.eml`.
- **Attachments are not checked for viruses.** Files that can run, such as `.exe` or `.html`, are saved with `.txt` at the end so they open as text. Treat every attachment like one from a stranger.
- **Do not forward passwords or login codes by hand.** They would be saved.
- **Deleted files stay in Git history.** To remove everything, delete your repo.

More in [SECURITY.md](SECURITY.md).

## Free and open source

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/free-dark.svg">
  <img src="docs/free.svg" width="270" alt="Free. Open source, MIT licence.">
</picture>
</p>

FwdToAI costs nothing. It runs in your own Cloudflare account and saves to your own GitHub repo, so we never see your email.

## Works with

- **Mailboxes:** Gmail, Google Workspace, Outlook.com, Microsoft 365, and any mail app that can forward
- **AI agents:** Claude Code, Codex, Cursor, and anything else that can open a repo
- **MCP apps:** Claude Desktop, Cursor and others, through [`fwdtoai-mcp`](mcp/README.md)
- **Emails** up to 15 MB, with up to 5 MB of attachments saved

## Problems

Run `npx fwdtoai@latest check` to see whether emails arrive. If they don't, open your Worker in Cloudflare and look at **Logs**. The reason is there.

| What you see | What to do |
|---|---|
| "the sender is not in ALLOWED_SENDERS" | Add the address you forward from |
| "could not prove that you sent this email" | Turn on DKIM for the domain you forward from |
| "The repo is public" | Make your repo private |
| An error about CPU time | The email needs more computing time than your Cloudflare plan allows |
| Nothing in the logs | Check the routing rule |
| The email is missing | Look in `spam/` |
| Your own forward is in `spam/` | Add your address to `ALLOWED_SENDERS`, before the `*` |
| It worked, then stopped | Your GitHub token may have expired. GitHub tokens last 30 days unless you choose longer. Create a new one with step 2 of [By hand](#by-hand) and save it with `npx wrangler secret put GITHUB_TOKEN` |

## Update

```sh
git pull
npm install
npx wrangler deploy
```

Your settings stay as they are. Set up with the command? Run `npx fwdtoai@latest update` instead. Used the Deploy button? Clone this repo first, then run the last two commands.

## Contribute

Run `npm test` before you open a pull request. To try it on your computer, copy `.dev.vars.example` to `.dev.vars`, fill it in and run `npx wrangler dev`.

Questions? [Open an issue](https://github.com/grorapid-labs/fwdtoai/issues) or email [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20question).

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com).
