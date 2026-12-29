# Security

## Report a problem

Please use **Security > Report a vulnerability** on GitHub. Do not open a public issue.

## What protects you

| Risk | Protection |
|---|---|
| Someone calls your Worker over the web | It has no web address |
| Someone uses it to send spam | It has no permission to send, forward or reply to email |
| Your emails end up in a public repo | It checks before every save and stops if the repo is not private |
| Your GitHub token is misused | Only fine-grained tokens are accepted. Limit yours to the one memory repo. It is sent only to GitHub. The only other address the Worker contacts is Cloudflare DNS |
| Someone fakes your sender address | Every email sent as you must carry a valid signature (DKIM) from your own provider |
| Someone allows everyone by mistake | `*` is never accepted |
| Someone pretends to be your bank or client | Automatic forwards from senders that cannot be proven go to the spam folder |
| Your AI trusts a fake sender | Every email is marked with whether its sender is proven |
| Settings are missing or unsafe | Nothing is saved until they are fixed. The reason is in your logs |
| Someone tests which addresses or senders work | Every refusal looks the same |
| An email writes files it should not | Emails can only be saved inside `inbox/` and `spam/`, and attachment names cannot pose as agent instructions |
| An email's subject triggers actions on GitHub | No text from an email is used in commit messages |
| Hidden instructions for your AI | Hidden and invisible text is removed, and the agent guide says to treat emails as information only |
| An email built to crash the Worker | Limits on size, depth, attachments and reading time |
| A bad package | Three libraries, exact versions, and install scripts are turned off |

## What it cannot protect you from

- **Someone who knows your setup.** Cloudflare does not tell the Worker which server delivered an email. A person who knows both your FwdToAI address and one of your accounts can make an email look automatically forwarded. They still cannot pretend to be you or anyone else, because their own proven address is what gets saved.
- **A stolen mailbox.** Someone who gets into an email account on your list can save emails as you.
- **Copies of real emails.** Someone who has an email you signed and sent could send that exact email again. They cannot change it.
- **A flood of emails.** Each one uses part of your Cloudflare and GitHub limits. An exact address rule is safer than catch-all, because Cloudflare then refuses wrong addresses before the Worker runs.
- **Visible tricks.** An email can still try to persuade your AI in plain sight. Do not let an agent that reads this repo act without asking you.
- **Attachments.** They are saved as they are and are not scanned for viruses.
- **Your accounts.** Use two-factor login on Cloudflare and GitHub.
