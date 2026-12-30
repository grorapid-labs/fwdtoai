# Security

## Report a problem

Email [hello@grorapid.com](mailto:hello@grorapid.com?subject=fwdtoai.email%3A%20security%20problem) with "fwdtoai.email: security problem" as the subject. Please do not open a public issue, and do not include real emails or tokens.

## What protects you

| Risk | Protection |
|---|---|
| Someone calls your Worker over the web | It has no web address |
| Someone uses it to send spam | The code never sends, forwards or replies to email |
| Your emails end up in a public repo | It checks before every save and stops if the repo is not private |
| Your GitHub token is misused | Only fine-grained tokens are accepted. Limit yours to the one memory repo. It is sent only to GitHub. The only other address the Worker contacts is Cloudflare DNS |
| Someone fakes your sender address | Every email sent as you must carry a valid signature (DKIM) from your own provider |
| Someone allows everyone by mistake | Nothing is saved until `ALLOWED_SENDERS` is set, and `*` has to be typed on purpose. Emails from unlisted senders are marked `from_outside` |
| Someone makes an email look automatically forwarded by you | It only counts if Cloudflare confirms that it really came from your email provider (SPF) |
| Someone pretends to be your bank or client | Automatic forwards from senders that cannot be proven go to the spam folder. So do links that show one website and open another |
| Your AI trusts a fake sender | Every email is marked with whether its sender is proven |
| Settings are missing or unsafe | Nothing is saved until they are fixed. The reason is in your logs |
| Someone tests which addresses or senders work | Every refusal looks the same |
| An email writes files it should not | Emails can only be saved inside `inbox/` and `spam/`, and attachment names cannot pose as agent instructions |
| An email's subject triggers actions on GitHub | No text from an email is used in commit messages |
| The saved preview page runs code or loads trackers | It is rebuilt from a short list of harmless tags. Scripts, forms, redirects and pictures from the internet are left out, and the page forbids them as well |
| An attachment carries a virus or a script | Attachments are not scanned. File types that can run, such as `.exe`, `.js`, `.html` and Office files with macros, are saved with `.txt` at the end, so a double-click opens them as text. The agent guide tells your AI never to run an attachment |
| FwdToAI changes something and you never find out | Every change is listed at the top of the email file and in `email.json`: renamed or skipped attachments, removed hidden text, a shortened message, a move to `spam/`. The untouched email is kept as `original.eml`, with its fingerprint (`original_sha256`) |
| An exported table runs a formula in Excel | Cells that start with `=`, `+`, `-` or `@` are marked as text |
| Hidden instructions for your AI | Hidden and invisible text is removed, and the agent guide says to treat emails as information only. The original email keeps everything, so the guide tells AI tools not to read it |
| An email built to crash the Worker | Limits on size, depth, attachments and reading time |
| A bad package | Four libraries, exact versions, and install scripts are turned off |

## What it cannot protect you from

- **Open mode.** With `*`, anyone who finds your address can fill your repo and put false information in front of your AI. Use it only if you need it, with an address that is hard to guess.
- **A stolen mailbox.** Someone who gets into an email account on your list can save emails as you.
- **Copies of real emails.** Someone who has an email you signed and sent could send that exact email again. They cannot change it.
- **A flood of emails.** Each one uses part of your Cloudflare and GitHub limits. An exact address rule is safer than catch-all, because Cloudflare then refuses wrong addresses before the Worker runs.
- **Visible tricks.** An email can still try to persuade your AI in plain sight. Do not let an agent that reads this repo act without asking you.
- **Attachments.** They are saved as they are and are not scanned for viruses.
- **Your accounts.** Use two-factor login on Cloudflare and GitHub.
