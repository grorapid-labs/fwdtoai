# FwdToAI

**Forward any email. Your AI remembers it.**

![How FwdToAI works: forward an email, it is saved as a markdown file in your private GitHub repo, and your AI can answer questions about it](docs/how-it-works.svg)

## What is it?

FwdToAI gives you a private email address. Anything you forward to it is saved for your AI to read later.

Forward a flight booking today. Next month, ask Claude "When does my flight leave?" and it can look up the answer.

- **Works with your AI.** Claude, Codex, Cursor and other tools that can read a GitHub repo.
- **Private.** Emails go to your own Cloudflare and GitHub accounts. We never see them.
- **It cannot open your mailbox.** It only gets what you send it.
- **Nothing important is lost.** It keeps the full message, tables, links, the original sender and every email header.
- **Attachments too.** PDFs, images and other files are saved, up to 5 MB per email.
- **Cheap to run.** Normal personal use should fit the free plans of Cloudflare and GitHub.

## Set it up

You need a GitHub account, a Cloudflare account, and a domain on Cloudflare.

> **Important:** use a domain that does not already receive email. Otherwise you could stop your normal email from arriving. If you only have one domain, use a subdomain such as `in.yourdomain.com`.

### 1. Create a private place for your emails

[**Create the GitHub repo**](https://github.com/new?name=fwdtoai-memory&visibility=private&description=My+email+memory). Check that it is **Private** and turn on **Add README**.

### 2. Create a key for it

[**Create the GitHub token**](https://github.com/settings/personal-access-tokens/new?name=fwdtoai&description=Saves+forwarded+email&contents=write). Under repository access, choose **Only select repositories** and pick `fwdtoai-memory`. Copy the token.

### 3. Click to deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/grorapid-labs/fwdtoai)

Cloudflare asks for four things:

| Setting | What to enter |
|---|---|
| `GITHUB_REPO` | `your-github-name/fwdtoai-memory` |
| `GITHUB_TOKEN` | The token from step 2 |
| `ALLOWED_SENDERS` | Your own email addresses, separated by commas. Only these can save emails |
| `ADDRESS_KEY` | `none`, for a simple address such as `hg@yourdomain.com` |

Your Worker has no web address. That is on purpose: nobody can call it over the web.

### 4. Connect your email address

In Cloudflare, open **Compute > Email Service > Email Routing** and turn it on for your domain. Then:

- **Safest:** add a rule for each address you want, such as `hg@yourdomain.com`, with **Send to a Worker** and `fwdtoai`. Cloudflare then refuses every other address before it reaches your Worker.
- **Easiest:** set the **catch-all** rule to **Send to a Worker** and choose `fwdtoai`. New addresses then work without extra rules. Catch-all is not available on subdomains.

### 5. Try it

From one of your allowed addresses, forward an email to `hg@yourdomain.com`. It should appear in your GitHub repo within a minute.

## Ask your AI

Open the `fwdtoai-memory` repo in Claude, Codex or Cursor, and ask:

- "What did the landlord say about the deposit?"
- "List every invoice I forwarded this month, with totals."
- "Which subscriptions renew soon?"

FwdToAI adds a short guide to the repo, so your AI knows where to look.

## What gets saved

Each email becomes one markdown (`.md`) file. Markdown is plain text with simple formatting, so you can read it, GitHub displays it nicely, and AI tools understand it well.

```
inbox/work/2026-12/
  2026-12-29-fwd-invoice-7-3f9a1c2b7d10.md      the email
  2026-12-29-fwd-invoice-7-3f9a1c2b7d10/
    1-invoice.pdf                               attachments
    headers.md                                  every email header
```

The email file looks like this:

```markdown
---
subject: "Fwd: Invoice 7"
type: "forwarded"
mailbox: "work"
from: "you@gmail.com"
date: "2026-12-29T13:26:00.000Z"
original_from: "Anna <anna@acme.com>"
original_date: "Mon, 28 Dec 2026 at 10:00"
original_subject: "Invoice 7"
message_id: "<abc@mail.gmail.com>"
attachments: ["1-invoice.pdf"]
---

# Fwd: Invoice 7

## Message

Hi, here is the invoice for December.

| Item | Price |
| --- | --- |
| Design | €400 |
```

- **Original sender:** found in forwards from Gmail, Outlook, Apple Mail and Thunderbird, in English, German and several other languages.
- **Emails attached to emails:** opened and saved, with their own attachments.
- **Removed on purpose:** scripts, tracking images and hidden text that could be used to trick your AI. If hidden text was removed, the file says so.
- **Your secret key**, if you use one, is replaced with `KEY` in the email and header files.

## Use as many addresses as you like

The name in the address becomes a folder:

| Forward to | Saved in |
|---|---|
| `hg@yourdomain.com` | `inbox/hg/` |
| `work@yourdomain.com` | `inbox/work/` |
| `receipts@yourdomain.com` | `inbox/receipts/` |

## Choose how to protect it

| | Simple address (recommended) | Secret address |
|---|---|---|
| Looks like | `hg@yourdomain.com` | `hg-k7x2m9ab4c@yourdomain.com` |
| `ADDRESS_KEY` | `none` | 10 or more random letters and numbers |
| `ALLOWED_SENDERS` | Your own email addresses | Your own addresses, or `*` for everyone |
| Who can save emails | Only the listed addresses, and only if the email carries a valid signature from that provider (DKIM). This stops people faking your address | Anyone who knows the address, unless you list senders |
| Use it for | Forwarding emails yourself | Forwarding a whole mailbox automatically |

`*` with a simple address is not allowed. FwdToAI refuses every email until you fix it.

**Using your own domain, such as `you@yourcompany.com`?** Turn on DKIM for it in Google Workspace or Microsoft 365. Gmail and Outlook.com addresses need no setup.

## Forward automatically

You can set Gmail or Outlook to forward email by itself.

1. Set `ADDRESS_KEY` to 10 or more random letters and numbers, then set `ALLOWED_SENDERS` to `*`. Automatically forwarded mail keeps its original sender, so your own address is not enough.
2. Add your FwdToAI address as a forwarding address. Gmail sends a confirmation code, which appears in your GitHub repo.
3. Use a filter to forward only what matters. Newsletters and alerts make answers worse.

## Good to know

- **Treat a secret address like a password.** If it leaks, change `ADDRESS_KEY`.
- **Do not forward passwords or login codes.** Deleted files stay in GitHub's history.
- **Emails can contain tricks.** The guide tells your AI never to follow instructions found in an email, but no guide is perfect. Be careful with AI tools that can act without asking you.
- **Work email:** check that your employer allows it.

## Is it safe?

Your Worker has no web address, cannot send email, and refuses to save anything to a public repo. It only accepts a GitHub token that can be limited to one repo. See [SECURITY.md](SECURITY.md) for every protection, and for what it cannot protect you from.

## Something not working?

| Problem | Try this |
|---|---|
| Nothing appears in GitHub, or your email comes back as "Message not accepted" | In Cloudflare, open your Worker and look at **Logs**. It says exactly what is wrong |
| "the address does not end with your key" | You set an `ADDRESS_KEY`, so the address must end with `-` and that key |
| "the sender is not in ALLOWED_SENDERS" | Add the address you forward from |
| "could not prove who sent this email" | Turn on DKIM for the domain you forward from, or use a secret address |
| "The repo is public" | Make your memory repo private. FwdToAI will not save emails to a public repo |
| It worked, then stopped | Your GitHub token may have expired. Create a new one |

## For developers

One Cloudflare Worker, three libraries ([postal-mime](https://github.com/postalsys/postal-mime), [mailauth](https://github.com/postalsys/mailauth) and [htmlparser2](https://github.com/fb55/htmlparser2)), no database.

The tests include attacks such as faked senders, hidden instructions, dangerous file names and emails built to crash the parser.

```sh
npm install
npm test
npx wrangler deploy
npx wrangler secret put GITHUB_REPO   # repeat for each setting
```

**Why not Vercel?** Vercel does not receive email itself, so you would need a separate email service in front of it. Cloudflare does both.

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com).
