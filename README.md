# FwdToAI

**Forward an email. Ask your AI about it later.**

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/free-dark.svg">
  <img src="docs/free.svg" width="270" alt="Free. Open source, MIT licence.">
</picture>
</p>

FwdToAI saves every email you forward as a file in your own private GitHub repo. Claude Code, Codex, Cursor and other coding agents read it there. Your inbox stays closed.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/how-it-works-dark.svg">
  <img src="docs/how-it-works.svg" width="880" alt="You forward an invoice. It is saved in your repo with tags, total and attachment. You ask your AI when it is due and it answers.">
</picture>
</p>

[Set it up](#set-it-up) · [Forward automatically](#forward-automatically) · [Ask your AI](#ask-your-ai) · [Settings](#settings) · [Who can send](#who-can-send-you-email) · [Pick your address](#pick-your-address) · [Safety](#safety) · [Problems](#problems) · [Website](https://fwdtoai.email)

## Why FwdToAI

- **Your AI reads only what you forward.** No inbox access, no connector, no OAuth screen.
- **It can't send email.** So it can't send as you, and it can't send spam.
- **Your emails are plain files in your repo.** No database and no lock-in. Switch AI tools and the files are still yours.
- **Small on purpose.** One Cloudflare Worker, four libraries, 49 automated tests.

Looking at other tools? See the [alternatives](https://fwdtoai.email/alternatives), compared side by side.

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

### With your agent

Start Claude Code, Codex or Cursor in an empty folder and paste this:

```text
Set up FwdToAI for me. It saves the emails I forward as files in my private GitHub repo.

First read https://fwdtoai.email/index.md and the README of https://github.com/grorapid-labs/fwdtoai

Then go one step at a time:
1. Check that git, npm, Node.js 22 or newer and gh are installed, and that gh is logged in. Help me fix what is missing.
2. Create a private GitHub repo named fwdtoai-memory, with a README. Confirm that it is private.
3. Give me the link to create a fine-grained GitHub token for that repo only, with read and write access to contents.
4. Clone https://github.com/grorapid-labs/fwdtoai. Run npm install, npm test, npx wrangler login and npx wrangler deploy.
5. Ask which email addresses I will forward from. Then set GITHUB_REPO and ALLOWED_SENDERS by piping each value into npx wrangler secret put.
6. Tell me to run npx wrangler secret put GITHUB_TOKEN in my own terminal, in the fwdtoai folder, and paste the token there.
7. Ask which domain to use. Then guide me in Cloudflare: Email Routing, Routing Rules, Create routing rule, Send to a Worker, fwdtoai.
8. Ask me to forward a test email. Check that it arrived in the repo and show me the file.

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

2. [Create a GitHub token](https://github.com/settings/personal-access-tokens/new?name=fwdtoai&description=Saves+forwarded+email&contents=write). Choose **Only select repositories** and pick `fwdtoai-memory`.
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

**Use Claude Desktop, Cursor or another MCP app?** Add the [FwdToAI MCP server](mcp/README.md). It lets the app search and read your emails, and nothing else:

```sh
claude mcp add fwdtoai -- npx -y fwdtoai-mcp ~/fwdtoai-memory
```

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

Open your Worker in Cloudflare and look at **Logs**. The reason is there.

| What you see | What to do |
|---|---|
| "the sender is not in ALLOWED_SENDERS" | Add the address you forward from |
| "could not prove that you sent this email" | Turn on DKIM for the domain you forward from |
| "The repo is public" | Make your repo private |
| An error about CPU time | The email needs more computing time than your Cloudflare plan allows |
| Nothing in the logs | Check the routing rule |
| The email is missing | Look in `spam/` |
| Your own forward is in `spam/` | Add your address to `ALLOWED_SENDERS`, before the `*` |
| It worked, then stopped | Your GitHub token may have expired. Create a new one |

## Update

```sh
git pull
npm install
npx wrangler deploy
```

Your settings stay as they are. Used the Deploy button? Clone this repo first, then run the last two commands.

## Contribute

Run `npm test` before you open a pull request. To try it on your computer, copy `.dev.vars.example` to `.dev.vars`, fill it in and run `npx wrangler dev`.

Questions? [Open an issue](https://github.com/grorapid-labs/fwdtoai/issues) or email [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20question).

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com).
