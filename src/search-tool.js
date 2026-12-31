// Saved as search.mjs in the memory repo, so any AI agent can find emails quickly.
// Written without backticks because it is stored as text.
export const SEARCH_TOOL = String.raw`#!/usr/bin/env node
// Finds emails in this repo and exports them. No setup, no internet. Run: node search.mjs --help
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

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
  "--number TEXT       order, invoice, booking or tracking number",
  "--min N, --max N    total amount between these values",
  "--currency CODE     such as EUR",
  "--all               also show the copies of emails that were saved more than once",
  "--thread EMAIL      the whole conversation, oldest first. Give the path or message ID of any email in it",
  "--after DATE        from this day on: 2026-12-01",
  "--before DATE       before this day",
  "--unproven          only senders that are not proven",
  "--spam              search the spam folder instead",
  "--sort FIELD        date (default), total, contact, company, subject, mailbox",
  "--asc               oldest or A first",
  "--limit N           default 20, 0 for all",
  "--count FIELD       totals by contact, company, tag, mailbox, account, type or month",
  "--json              all details, for scripts and agents",
  "",
  "Take the results with you:",
  "--export FORMAT     json, csv (for Excel), mbox or eml (for mail apps), html or pdf",
  "--out PATH          where to save. Default: the export folder",
].join("\n");

let options;
try {
  const text = { type: "string" }, flag = { type: "boolean" };
  options = parseArgs({ allowPositionals: true, options: {
    from: text, to: text, with: text, company: text, account: text, mailbox: text, tag: { type: "string", multiple: true }, type: text,
    subject: text, file: text, thread: text, after: text, before: text, sort: text, limit: text, count: text, number: text, min: text, max: text, currency: text, export: text, out: text,
    unproven: flag, all: flag, spam: flag, asc: flag, json: flag, help: flag } });
} catch (err) { console.error(err.message + "\n\n" + HELP); process.exit(2); }
const { values: o, positionals } = options;
if (o.help) { console.log(HELP); process.exit(0); }

// The folder of the memory repo. FWDTOAI_REPO lets another program, such as the MCP server, point here.
const home = process.env.FWDTOAI_REPO || import.meta.dirname;
const root = path.join(home, o.spam ? "spam" : "inbox");
const files = fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).map(String)
  .filter((f) => /(^|[\\/])\d{4}-\d{2}-\d{2}-[^\\/]+\.md$/.test(f)) : [];

const low = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? "")).toLowerCase();
const has = (query, ...fields) => query === undefined || low(fields.map(low)).includes(query.toLowerCase());
// "EUR 1,299.99" -> { currency: "EUR", value: 1299.99 }
const money = (total) => { const [currency, value] = String(total ?? "").split(" "); return { currency: currency ?? "", value: value ? Number(value.replace(/,/g, "")) : NaN }; };
const all = [], fits = new Set();
for (const file of files) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const end = text.indexOf("\n---\n");
  const m = { path: path.relative(home, path.join(root, file)).split(path.sep).join("/") };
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
    && has(o.number, m.numbers) && (!o.currency || money(m.total).currency === o.currency.toUpperCase())
    && (o.min === undefined || money(m.total).value >= Number(o.min)) && (o.max === undefined || money(m.total).value <= Number(o.max))
    && (!o.after || day >= o.after) && (!o.before || day < o.before) && (!o.unproven || m.sender_verified === false)
    && positionals.every((w) => body.includes(w.toLowerCase()))) fits.add(m);
  all.push(m);
}

// The subject without Re:, Fwd:, AW: and the like.
const topic = (m) => { let s = low(m.subject).trim(), before; do { before = s; s = s.replace(/^(\[[^\]]{1,40}\]|(re|aw|antw|sv|vs|ref|rif|res|odp|fwd?|wg|tr|rv|enc|vl|doorst)\s*(\[\d+\]|\(\d+\))?\s*:)\s*/, ""); } while (s !== before); return s; };
// A conversation is found by the IDs that emails carry about each other, followed in both directions until nothing new turns up.
// Anyone can write such IDs. So an email whose sender is not proven can be part of a conversation, but cannot join two of them.
const chain = (m) => [m.thread, m.in_reply_to].concat(m.references ?? []).filter(Boolean);
const thread = new Set();
let related = [];
if (o.thread) {
  const wanted = o.thread.replace(/\\/g, "/").replace(/^\.\//, "");
  let start = all.filter((m) => m.path === wanted || m.message_id === wanted);
  if (start.some((m) => m.sender_verified === true)) start = start.filter((m) => m.sender_verified === true); // a fake can copy an ID
  const ids = new Set(start.length ? [] : [wanted]);
  const add = (m) => {
    thread.add(m);
    if (m.sender_verified === true) for (const id of [m.message_id, ...chain(m)]) { if (id) ids.add(id); }
    else if (start.includes(m)) ids.add(m.in_reply_to || (m.references ?? []).at(-1) || m.thread || m.message_id); // one link, so it leads to one conversation
  };
  start.forEach(add);
  for (let size = -1; size !== thread.size + ids.size;) {
    size = thread.size + ids.size;
    for (const m of all) if (!thread.has(m) && [m.message_id, ...chain(m)].some((id) => id && ids.has(id))) add(m);
  }
  // The same subject alone proves nothing, so these are only named, never mixed in.
  const topics = new Set([...thread].map(topic).filter((t) => t.length > 2));
  const people = new Set([...thread].flatMap((m) => [low(m.contact), low(m.company)]).filter(Boolean));
  related = all.filter((m) => !thread.has(m) && topics.has(topic(m)) && (people.has(low(m.contact)) || people.has(low(m.company)))).slice(-10);
}
const matches = all.filter((m) => fits.has(m) && (!o.thread || thread.has(m)));

// The same email can be saved more than once: through two addresses, or automatically and again by hand. Nothing is deleted. Such copies
// are shown and counted once. They must agree on message ID, writer, subject and total, and the sender must be proven, so a fake
// cannot hide a real email. A stranger who claims to forward something does not count either.
const writer = (m) => (/^forwarded/.test(m.type ?? "") ? low(m.original_from).match(/[^\s<>"',;]+@[^\s<>"',;]+/)?.[0] ?? "" : low(m.from));
const sameAs = (m) => {
  const byHand = /^forwarded/.test(m.type ?? "");
  const id = byHand ? m.in_reply_to || (m.references ?? []).at(-1) : m.message_id;
  if (m.sender_verified !== true || !id || !writer(m) || (byHand && m.from_outside)) return m.path;
  return JSON.stringify([id, writer(m), topic(m), m.total ?? ""]);
};
const groups = new Map();
for (const m of all) { const key = o.all ? m.path : sameAs(m); groups.set(key, [...(groups.get(key) ?? []), m]); }
const groupOf = new Map([...groups.values()].flatMap((group) => group.map((m) => [m, group])));
// Your own forward comes first, because it can hold your note and tags. Then the oldest.
const worth = (m) => (m.from_outside ? 4 : 0) + (m.note ? 0 : 2) + (/^forwarded/.test(m.type ?? "") ? 0 : 1);
const best = new Map();
for (const m of matches) { const g = groupOf.get(m), now = best.get(g); if (!now || worth(m) < worth(now) || (worth(m) === worth(now) && low(m.date) < low(now.date))) best.set(g, m); }
const mails = [...best.values()];
const copies = matches.length - mails.length;
// Looks the same, but it could be a reminder or a corrected invoice. So it is only pointed out, never left out.
const hints = (m) => [m.total ? (m.numbers ?? []).map((n) => JSON.stringify([low(m.company || m.contact), m.total, low(n)])) : [],
  m.preview && writer(m) ? JSON.stringify([writer(m), topic(m), m.preview]) : []].flat();
const similar = new Map();
for (const m of all) for (const h of hints(m)) similar.set(h, [...(similar.get(h) ?? []), m]);
for (const m of mails) {
  const group = groupOf.get(m), first = (list) => list.map((x) => x.path).slice(0, 10);
  if (group.length > 1) m.also_saved_as = first(group.filter((x) => x !== m));
  const alike = [...new Set(hints(m).flatMap((h) => similar.get(h)))].filter((x) => !group.includes(x));
  if (alike.length) m.possible_duplicates = first(alike);
}
// In a conversation, an email belongs where it was first seen, not where you forwarded it later.
const when = (m) => (o.thread ? groupOf.get(m).map((x) => low(x.date)).sort()[0] : low(m.date));

const left = copies ? ". " + copies + (copies === 1 ? " copy" : " copies") + " left out. Use --all to include them" : "";

if (o.count) {
  const field = { tag: "tags", account: "forwarded_by" }[o.count] ?? o.count;
  const totals = new Map();
  for (const m of mails) for (const v of [].concat(o.count === "month" ? low(m.date).slice(0, 7) : m[field] ?? "(none)")) totals.set(v, (totals.get(v) ?? 0) + 1);
  const rows = [...totals].sort((a, b) => b[1] - a[1]);
  console.log(o.json ? JSON.stringify(Object.fromEntries(rows), null, 2) : rows.map(([k, n]) => String(n).padStart(6) + "  " + k).join("\n") || "Nothing found");
  process.exit(0);
}

const sort = o.sort ?? "date";
const up = o.asc || (o.asc === undefined && (o.thread && !o.sort || sort !== "date" && sort !== "total"));
const rank = (m) => (sort === "total" ? money(m.total).value || 0 : sort === "date" ? when(m) : low(m[sort]));
mails.sort((a, b) => {
  const x = rank(a), y = rank(b);
  return ((typeof x === "number" ? x - y : x.localeCompare(y)) || low(a.date).localeCompare(low(b.date))) * (up ? 1 : -1);
});
const limit = Number(o.limit ?? (o.thread ? 0 : 20)) || Infinity; // half a conversation would mislead
const shown = mails.slice(0, limit);
if (o.export) {
  const list = o.limit === undefined ? mails : shown;
  const format = o.export.toLowerCase();
  const oneFile = ["json", "csv", "mbox"].includes(format);
  if (!oneFile && !["eml", "html", "pdf"].includes(format)) { console.error("Unknown format. Use json, csv, mbox, eml, html or pdf."); process.exit(2); }
  const out = path.resolve(o.out ?? (oneFile ? path.join("export", "emails." + format) : path.join("export", format)));
  fs.mkdirSync(oneFile ? path.dirname(out) : out, { recursive: true });
  const inFolder = (m, file) => path.join(home, m.path.replace(/\.md$/, ""), file);
  const named = (m, ending) => path.join(out, path.basename(m.path, ".md") + ending);
  let saved = 0;
  let note = "";

  if (format === "json") {
    const all = list.map((m) => { try { return JSON.parse(fs.readFileSync(inFolder(m, "email.json"), "utf8")); } catch { return m; } });
    fs.writeFileSync(out, JSON.stringify(all, null, 2) + "\n");
    saved = all.length;
  } else if (format === "csv") {
    // A cell that starts with = + - or @ could run as a formula in Excel, so it gets a ' in front.
    const cell = (v) => { let s = Array.isArray(v) ? v.join("; ") : String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const columns = ["date", "contact", "company", "subject", "type", "tags", "total", "numbers", "forwarded_by", "from", "to", "attachments", "preview", "path"];
    fs.writeFileSync(out, "\ufeff" + [columns.join(","), ...list.map((m) => columns.map((c) => cell(m[c])).join(","))].join("\r\n") + "\r\n");
    saved = list.length;
  } else if (format === "mbox") {
    // The mboxrd kind: one file with every email. Thunderbird, Apple Mail and Gmail tools can import it.
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const two = (n) => String(n).padStart(2, "0");
    fs.writeFileSync(out, "");
    for (const m of list) {
      if (!fs.existsSync(inFolder(m, "original.eml"))) continue;
      const d = new Date(m.date);
      const when = days[d.getUTCDay()] + " " + months[d.getUTCMonth()] + " " + String(d.getUTCDate()).padStart(2, " ") + " " + two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + ":" + two(d.getUTCSeconds()) + " " + d.getUTCFullYear();
      const sender = /^[^\s@]+@[^\s@]+$/.test(m.from ?? "") ? m.from : "MAILER-DAEMON";
      const body = fs.readFileSync(inFolder(m, "original.eml"), "latin1").replace(/\r\n/g, "\n").replace(/^(>*From )/gm, ">$1").replace(/\n*$/, "\n");
      fs.appendFileSync(out, Buffer.from("From " + sender + " " + when + "\n" + body + "\n", "latin1"));
      saved++;
    }
  } else {
    const source = format === "eml" ? "original.eml" : "preview.html";
    const chrome = format === "pdf" && [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/Applications/Chromium.app/Contents/MacOS/Chromium", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"].find((p) => p && fs.existsSync(p));
    if (format === "pdf" && !chrome) note = ". No Chrome, Edge or Brave was found, so these are web pages: open one and choose Print, then Save as PDF";
    for (const m of list) {
      if (!fs.existsSync(inFolder(m, source))) continue;
      if (chrome) {
        const root = process.getuid?.() === 0 ? ["--no-sandbox"] : [];
        try { execFileSync(chrome, ["--headless", "--disable-gpu", "--no-pdf-header-footer", ...root, "--print-to-pdf=" + named(m, ".pdf"), pathToFileURL(inFolder(m, source)).href], { stdio: "ignore", timeout: 60000 }); } catch { continue; }
      } else fs.copyFileSync(inFolder(m, source), named(m, format === "eml" ? ".eml" : ".html"));
      saved++;
    }
  }
  console.log("Saved " + saved + " of " + list.length + " emails to " + out + note + (saved < list.length ? ". The others have no such file, for example because they were saved by an older version" : "") + left);
  process.exit(0);
}
if (o.json) console.log(JSON.stringify({ found: mails.length, shown: shown.length, ...(copies ? { copies_left_out: copies } : {}), emails: shown, ...(related.length ? { possibly_related: related } : {}) }, null, 2));
else {
  for (const m of shown) {
    console.log(low(m.date).slice(0, 16).replace("t", " ") + "  " + (m.contact ?? m.from) + "  " + (m.subject ?? "(no subject)")
      + (m.total ? "  " + m.total : "") + (m.tags ? "  [" + m.tags.join(", ") + "]" : "") + (m.attachments ? "  " + m.attachments.length + " file(s)" : "") + (m.sender_verified ? "" : "  (sender not proven)") + "\n  " + m.path
      + (m.also_saved_as ? "\n  also saved as " + m.also_saved_as.join(", ") : "") + (m.possible_duplicates ? "\n  possible duplicate of " + m.possible_duplicates.join(", ") : ""));
  }
  console.log(mails.length + " found" + (shown.length < mails.length ? ", " + shown.length + " shown. Use --limit 0 for all" : "") + left);
  if (related.length) console.log("\nPossibly related. Same subject and sender, but nothing links them to this conversation:\n" + related.map((m) => "  " + low(m.date).slice(0, 10) + "  " + m.path).join("\n"));
}
`;
