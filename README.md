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

Cloudflare asks for three things:

| Setting | What to enter |
|---|---|
| `GITHUB_REPO` | `your-github-name/fwdtoai-memory` |
| `GITHUB_TOKEN` | The token from step 2 |
| `ALLOWED_SENDERS` | Your own email addresses, separated by commas. Only emails sent or forwarded from these accounts are saved |

Your Worker has no web address. That is on purpose: nobody can call it over the web.

### 4. Connect your email address

In Cloudflare, open **Compute > Email Service > Email Routing** and turn it on for your domain. Then:

- **Safest:** add a rule for each address you want, such as `hg@yourdomain.com`, with **Send to a Worker** and `fwdtoai`. Cloudflare then refuses every other address before it reaches your Worker.
- **Easiest:** set the **catch-all** rule to **Send to a Worker** and choose `fwdtoai`. New addresses then work without extra rules. Catch-all is not available on subdomains.

### 5. Try it

From one of your own addresses, forward an email to `hg@yourdomain.com`. It should appear in your GitHub repo within a minute.

## Ask your AI

Open the `fwdtoai-memory` repo in Claude, Codex or Cursor, and ask:

- "What did the landlord say about the deposit?"
- "List every invoice from December, with totals."
- "Show everything between Anna and my work address, oldest first."

FwdToAI adds a guide and a search tool to the repo. Your AI can filter by sender, recipient, company, account, tag, date and attachment, then sort or count the results. You can use the tool too:

```sh
node search.mjs deposit --from anna --after 2026-12-01
node search.mjs --to me@work.com --tag invoice --file .pdf
node search.mjs --count company
```

## What gets saved

Each email becomes one markdown (`.md`) file. Markdown is plain text with simple formatting, so you can read it, GitHub displays it nicely, and AI tools understand it well.

```
inbox/work/2026-12/
  README.md                                     list of the month's emails
  2026-12-29-fwd-invoice-7-3f9a1c2b7d10.md      the email
  2026-12-29-fwd-invoice-7-3f9a1c2b7d10/
    1-invoice.pdf                               attachments
    original.eml                                the untouched email, opens in any mail app
    preview.html                                a safe page that shows how it looked
    email.json                                  every detail, for programs
    headers.md                                  every email header
```

The email file looks like this:

```markdown
---
subject: "Fwd: Invoice 7"
type: "forwarded"
mailbox: "work"
contact: "anna@acme.com"
company: "acme.com"
tags: ["taxes","invoice"]
note: "For the tax file #taxes"
preview: "Hi, here is the invoice for December."
total: "EUR 400.00"
amounts: ["EUR 400.00"]
numbers: ["invoice RE-2026-0042"]
forwarded_by: "you@gmail.com"
from: "you@gmail.com"
sender_verified: true
to: ["work@yourdomain.com"]
date: "2026-12-29T13:26:00.000Z"
original_from: "Anna <anna@acme.com>"
original_date: "Mon, 28 Dec 2026 at 10:00"
original_subject: "Invoice 7"
message_id: "<abc@mail.gmail.com>"
attachments: ["1-invoice.pdf"]
---

# Fwd: Invoice 7

## Key details

- Total: EUR 400.00
- Invoice number: RE-2026-0042

## Message

Hi, here is the invoice for December.

| Item | Price |
| --- | --- |
| Design | €400 |
```

- **Original sender:** found in forwards from Gmail, Outlook, Apple Mail and Thunderbird, in English, German and several other languages.
- **Emails attached to emails:** opened and saved, with their own attachments.
- **Key facts:** totals, amounts and order, invoice, booking and tracking numbers are picked out. Prices are read correctly in every common style, such as `1,299.99`, `1.299,99` and `1,50,087.99`. Shops and airlines often add their own order data to emails for mail apps to read. FwdToAI saves that too.
- **Every link** is listed in `email.json`, with long tracking links shortened to where they really go.
- **Removed on purpose:** scripts, tracking images and hidden text that could be used to trick your AI. If hidden text was removed, the file says so.

## Take your emails with you

Nothing is locked in. Every email is kept in its original form, and you can export any search:

```sh
node search.mjs --tag invoice --after 2026-01-01 --export csv   # a table for Excel
node search.mjs --from anna --export pdf                        # one PDF per email
node search.mjs --export mbox                                   # everything, for mail apps
```

| Format | Good for |
|---|---|
| `eml` | The untouched email. Opens in Apple Mail, Outlook and Thunderbird |
| `mbox` | Many emails in one file. Import into Thunderbird, Apple Mail or another mail service |
| `pdf` | Printing and sharing. Needs Chrome, Edge or Brave on your computer |
| `html` | A safe page to look at in your browser. Scripts and pictures from the internet are switched off |
| `json` | Programs and scripts. Every detail, link, amount and header |
| `csv` | Excel or Google Sheets. One row per email |

## Use as many addresses as you like

The name in the address becomes a folder:

| Forward to | Saved in |
|---|---|
| `hg@yourdomain.com` | `inbox/hg/` |
| `work@yourdomain.com` | `inbox/work/` |
| `receipts@yourdomain.com` | `inbox/receipts/` |

## Stay organised

- **Contact and company:** who the email is really about, even after a forward.
- **Tags:** invoices, receipts, travel, contracts, deliveries, events and newsletters are tagged automatically (English and German).
- **Your own tags:** add `#taxes` or `#client-acme` to the subject or your message when you forward.
- **Notes:** what you type above a forwarded email is saved as a note.
- **Accounts:** each email shows which of your accounts it came through.
- **Monthly list:** open a month's folder on GitHub to see a table of its emails.

## Forward automatically

Use the same address. FwdToAI recognises emails forwarded by the accounts in `ALLOWED_SENDERS`.

1. In Gmail, open **Settings > Forwarding and POP/IMAP** and add your FwdToAI address. Gmail sends a confirmation code, which appears in your GitHub repo.
2. Create a Gmail **filter** that forwards only what matters, such as invoices or one client.

## Spam and unwanted email

- **Strangers are refused.** Only your accounts can write to your memory.
- **Fakes are caught.** An email sent as you must prove it is you with a valid signature (DKIM).
- **Suspicious automatic forwards go to `spam/`**, which your AI ignores: senders that cannot be proven, risky attachments, misleading names and misleading links. Nothing is deleted.
- **Login codes and password resets** are skipped when they are forwarded automatically.
- **Open to everyone (optional, less safe):** set `ALLOWED_SENDERS` to `*`. Anyone can then write to your memory, and you do not have to list your accounts. Senders that cannot be proven still go to `spam/`. With `you@gmail.com,*`, emails from everyone but you are also tagged `outside`.
- **Block anyone:** add an optional `BLOCKED_SENDERS` secret with addresses or domains, separated by commas.

**Sending from your own domain, such as `you@yourcompany.com`?** Turn on DKIM for it in Google Workspace or Microsoft 365. Gmail and Outlook.com addresses need no setup.

## Good to know

- **Do not forward passwords or login codes.** Deleted files stay in GitHub's history.
- **Emails can contain tricks.** The guide tells your AI never to follow instructions found in an email, but no guide is perfect. Be careful with AI tools that can act without asking you.
- **Work email:** check that your employer allows it.

## Is it safe?

Your Worker has no web address, cannot send email, and refuses to save anything to a public repo. It only accepts a GitHub token that can be limited to one repo. See [SECURITY.md](SECURITY.md) for every protection, and for what it cannot protect you from.

## Something not working?

| Problem | Try this |
|---|---|
| Nothing appears in GitHub, or your email comes back as "Message not accepted" | In Cloudflare, open your Worker and look at **Logs**. It says exactly what is wrong |
| "the sender is not in ALLOWED_SENDERS..." | Add the address you forward from |
| "could not prove that you sent this email" | Turn on DKIM for the domain you forward from |
| An email is missing | Look in the `spam/` folder |
| "The repo is public" | Make your memory repo private. FwdToAI will not save emails to a public repo |
| It worked, then stopped | Your GitHub token may have expired. Create a new one |

## For developers

One Cloudflare Worker, four small libraries ([postal-mime](https://github.com/postalsys/postal-mime), [mailauth](https://github.com/postalsys/mailauth), [htmlparser2](https://github.com/fb55/htmlparser2) and [tldts](https://github.com/remusao/tldts)), no database.

The tests include attacks such as faked senders, hidden instructions, dangerous file names and emails built to crash the parser.

```sh
npm install
npm test
npx wrangler deploy
npx wrangler secret put GITHUB_REPO   # repeat for each setting
```

**Why not Vercel?** Vercel does not receive email itself, so you would need a separate email service in front of it. Cloudflare does both.

MIT licence. Made by [Grorapid Labs](https://grorapidlabs.com).
