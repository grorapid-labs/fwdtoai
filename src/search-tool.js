// Saved as search.mjs in the memory repo, so any AI agent can find emails quickly.
// Written without backticks because it is stored as text.
export const SEARCH_TOOL = String.raw`#!/usr/bin/env node
// Finds emails in this repo. No setup, no internet. Run: node search.mjs --help
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const HELP = [
  "node search.mjs [words] [filters]",
  "",
  "words               every word must appear in the email",
  "--from NAME         sender, original sender or contact",
  "--to NAME           anyone in To, Cc or Bcc, also of the original email",
  "--with NAME         anyone involved, in any role",
  "--company DOMAIN    such as acme.com",
  "--account EMAIL     which of your accounts it came through",
  "--mailbox NAME      which address received it, such as hg",
  "--tag TAG           such as invoice. Repeat it to require several",
  "--type TYPE         forwarded, auto-forwarded, direct",
  "--subject TEXT      words in the subject",
  "--file TEXT         attachment name or ending, such as .pdf",
  "--thread ID         every email of one conversation",
  "--after DATE        from this day on: 2026-12-01",
  "--before DATE       before this day",
  "--unproven          only senders that are not proven",
  "--spam              search the spam folder instead",
  "--sort FIELD        date (default), contact, company, subject, mailbox",
  "--asc               oldest or A first",
  "--limit N           default 20, 0 for all",
  "--count FIELD       totals by contact, company, tag, mailbox, account, type or month",
  "--json              all details, for scripts and agents",
].join("\n");

let options;
try {
  const text = { type: "string" }, flag = { type: "boolean" };
  options = parseArgs({ allowPositionals: true, options: {
    from: text, to: text, with: text, company: text, account: text, mailbox: text, tag: { type: "string", multiple: true }, type: text,
    subject: text, file: text, thread: text, after: text, before: text, sort: text, limit: text, count: text,
    unproven: flag, spam: flag, asc: flag, json: flag, help: flag } });
} catch (err) { console.error(err.message + "\n\n" + HELP); process.exit(2); }
const { values: o, positionals } = options;
if (o.help) { console.log(HELP); process.exit(0); }

const root = path.join(import.meta.dirname, o.spam ? "spam" : "inbox");
const files = fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).map(String)
  .filter((f) => /(^|[\\/])\d{4}-\d{2}-\d{2}-[^\\/]+\.md$/.test(f)) : [];

const low = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? "")).toLowerCase();
const has = (query, ...fields) => query === undefined || low(fields.map(low)).includes(query.toLowerCase());
const mails = [];
for (const file of files) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const end = text.indexOf("\n---\n");
  const m = { path: path.relative(import.meta.dirname, path.join(root, file)).split(path.sep).join("/") };
  for (const line of text.slice(4, end).split("\n")) {
    const at = line.indexOf(": ");
    try { m[line.slice(0, at)] = JSON.parse(line.slice(at + 2)); } catch { /* not a detail line */ }
  }
  const sender = [m.from, m.from_name, m.sender, m.original_from, m.contact, m.reply_to];
  const receiver = [m.to, m.cc, m.bcc, m.original_to, m.original_cc];
  const day = low(m.date).slice(0, 10);
  const body = low(text);
  if (has(o.from, ...sender) && has(o.to, ...receiver) && has(o.with, ...sender, ...receiver, m.forwarded_by)
    && has(o.company, m.company) && has(o.account, m.forwarded_by) && has(o.subject, m.subject) && has(o.file, m.attachments)
    && (!o.mailbox || low(m.mailbox) === o.mailbox.toLowerCase()) && (!o.type || low(m.type) === o.type.toLowerCase())
    && (o.tag ?? []).every((t) => (m.tags ?? []).includes(t.toLowerCase().replace(/^#/, "")))
    && (!o.thread || [m.thread, m.message_id, m.in_reply_to].concat(m.references ?? []).includes(o.thread))
    && (!o.after || day >= o.after) && (!o.before || day < o.before) && (!o.unproven || m.sender_verified === false)
    && positionals.every((w) => body.includes(w.toLowerCase()))) mails.push(m);
}

if (o.count) {
  const field = { tag: "tags", account: "forwarded_by" }[o.count] ?? o.count;
  const totals = new Map();
  for (const m of mails) for (const v of [].concat(o.count === "month" ? low(m.date).slice(0, 7) : m[field] ?? "(none)")) totals.set(v, (totals.get(v) ?? 0) + 1);
  const rows = [...totals].sort((a, b) => b[1] - a[1]);
  console.log(o.json ? JSON.stringify(Object.fromEntries(rows), null, 2) : rows.map(([k, n]) => String(n).padStart(6) + "  " + k).join("\n") || "Nothing found");
  process.exit(0);
}

const sort = o.sort ?? "date";
const up = o.asc || (o.asc === undefined && sort !== "date");
mails.sort((a, b) => (low(a[sort]).localeCompare(low(b[sort])) || low(a.date).localeCompare(low(b.date))) * (up ? 1 : -1));
const limit = Number(o.limit ?? 20) || Infinity;
const shown = mails.slice(0, limit);
if (o.json) console.log(JSON.stringify({ found: mails.length, shown: shown.length, emails: shown }, null, 2));
else {
  for (const m of shown) {
    console.log(low(m.date).slice(0, 16).replace("t", " ") + "  " + (m.contact ?? m.from) + "  " + (m.subject ?? "(no subject)")
      + (m.tags ? "  [" + m.tags.join(", ") + "]" : "") + (m.attachments ? "  " + m.attachments.length + " file(s)" : "") + (m.sender_verified ? "" : "  (sender not proven)") + "\n  " + m.path);
  }
  console.log(mails.length + " found" + (shown.length < mails.length ? ", " + shown.length + " shown. Use --limit 0 for all" : ""));
}
`;
