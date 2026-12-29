// Turns email HTML into clean markdown, without trackers or hidden text.
import { Parser } from "htmlparser2";
import { getDomain } from "tldts";

const SKIP = new Set(["style", "script", "head", "title", "noscript", "template", "svg", "object", "iframe"]);
const BLOCK = new Set(["p", "div", "section", "article", "header", "footer", "center", "address", "figure", "form", "dl", "dd", "dt"]);
const VOID = new Set(["br", "hr", "img", "input", "meta", "link", "col", "wbr", "area", "base", "source"]);
const ROWS = new Set(["tr", "tbody", "thead", "tfoot"]);
const HIDDEN = /display\s*:\s*none|visibility\s*:\s*hidden|max-height\s*:\s*0(?:px)?\s*(?:;|$)|(?:^|;)\s*opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)/i;
const MAX_DEPTH = 150; // deeper tags keep their text but lose formatting
const MAX_OPEN = 3000; // no real email gets here, so stop reading

// Removes characters people cannot see but an AI can read.
export const cleanText = (s = "") => s
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/gu, "")
  .replace(/[\u034f\u200c\u200d]{2,}/g, "");
export const oneLine = (s = "") => cleanText(String(s)).replace(/\s+/g, " ").trim();

export function htmlToMarkdown(html, cidPaths = {}) {
  const root = { tag: "", parts: [] };
  const stack = [root];
  let extra = 0; // open tags below MAX_DEPTH
  let skipped = 0; // open tags inside something hidden
  let hidden = false;
  let stopped = false;
  const data = []; // JSON-LD blocks, which shops and airlines add for mail apps
  let reading = null;
  const add = (s) => { if (!skipped) append(stack.at(-1), s); };

  const parser = new Parser({
    onopentag(tag, attrs) {
      if (stopped) return;
      if (extra + skipped > MAX_OPEN) { stopped = true; parser.pause(); return; }
      if (VOID.has(tag)) {
        if (tag === "br") add("\n");
        if (tag === "hr") add("\n\n---\n\n");
        if (tag === "img") add(image(attrs, cidPaths));
        return;
      }
      if (skipped) return void skipped++;
      if (tag === "script" && /^application\/ld\+json/i.test(attrs.type ?? "") && data.length < 10) reading = "";
      const invisible = "hidden" in attrs || HIDDEN.test(attrs.style ?? "");
      if (invisible || SKIP.has(tag)) {
        if (invisible) hidden = true;
        skipped = 1;
        return;
      }
      if (stack.length > MAX_DEPTH) return void extra++;
      stack.push({ tag, attrs, parts: [], pre: tag === "pre" || stack.at(-1).pre });
    },
    ontext(text) {
      if (reading !== null && reading.length < 200_000) reading += text;
      if (skipped || stopped) return;
      const top = stack.at(-1);
      add(top.pre ? cleanText(text) : cleanText(text).replace(/[\s\u00a0]+/g, " ").replace(/<(?=[a-z/!])/gi, "\\<"));
    },
    onclosetag(tag) {
      if (stopped || VOID.has(tag)) return;
      if (reading !== null && tag === "script") {
        try { data.push(JSON.parse(reading)); } catch { /* not valid, so ignored */ }
        reading = null;
      }
      if (skipped) return void skipped--;
      if (extra) return void extra--;
      if (stack.length > 1 && stack.at(-1).tag === tag) render(stack.pop(), stack.at(-1));
    },
  }, { decodeEntities: true, lowerCaseTags: true });
  // Small pieces, so a hostile email can be stopped early.
  for (let i = 0; i < html.length && !stopped; i += 16_384) parser.write(html.slice(i, i + 16_384));
  if (!stopped) parser.end();
  while (stack.length > 1) { const node = stack.pop(); render(node, stack.at(-1)); }
  closeRows(root);
  return { markdown: tidy(root.parts.join("")) + (stopped ? "\n\n(cut: the HTML of this email is broken)" : ""), hidden, data };
}

// Broken emails can have rows or cells without a table. Their text is kept too.
function closeRows(node) {
  if (node.cells) (node.rows ??= []).push(node.cells);
  if (node.rows) node.parts.push(table(node.rows));
  node.cells = node.rows = undefined;
}

function append(node, s) {
  if (node.tag !== "table" && !ROWS.has(node.tag) && s.trim()) closeRows(node); // keeps the order
  node.parts.push(s);
}

function render(node, parent) {
  const { tag, attrs } = node;
  if (!ROWS.has(tag)) closeRows(node);
  const text = node.parts.join("");
  const flat = () => text.replace(/\s+/g, " ").trim();
  const push = (s) => append(parent, s);
  if (/^h[1-6]$/.test(tag)) return push(flat() ? `\n\n${"#".repeat(Math.min(6, +tag[1] + 2))} ${flat()}\n\n` : "");
  if (BLOCK.has(tag)) return push(`\n${tag === "p" ? "\n" : ""}${text}\n${tag === "p" ? "\n" : ""}`);
  switch (tag) {
    case "a": return push(link(text, attrs.href));
    case "b": case "strong": return push(wrap(text, "**"));
    case "i": case "em": return push(wrap(text, "_"));
    case "s": case "strike": case "del": return push(wrap(text, "~~"));
    case "pre": return push(`\n\n${fence(text)}\n\n`);
    case "li": return push(`\n${parent.tag === "ol" ? `${(parent.count = (parent.count ?? 0) + 1)}.` : "-"} ${text.trim().replace(/\n+/g, "\n  ")}`);
    case "ul": case "ol": return push(`\n${text}\n`);
    case "blockquote": return push(`\n\n${tidy(text).replace(/^/gm, "> ")}\n\n`);
    case "td": case "th": (parent.cells ??= []).push({ text, head: tag === "th" }); return;
    case "tr": case "tbody": case "thead": case "tfoot":
      parent.rows ??= [];
      for (const row of node.rows ?? []) parent.rows.push(row);
      if (node.cells) parent.rows.push(node.cells);
      if (text.trim()) push(text);
      return;
    default: {
      // Shops print the cents small: ₹228 and 00. Without a dot that would read as 22800.
      const small = text.trim();
      const before = parent.parts.slice(-6).join("").slice(-40).trimEnd();
      if (/^\d{2}$/.test(small) && /[₹$€£¥]\s?\d[\d,]*$/.test(before)) return push(`.${text.trim()}`);
      return push(tag === "sup" && /^\d{1,3}$/.test(small) ? `^${small}` : text);
    }
  }
}

// Real data becomes a table. Tables used only for layout become plain paragraphs.
function table(rows) {
  rows = rows.filter((r) => r.some((c) => c.text.trim()));
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  const cells = rows.flat();
  const isData = width > 1 && width <= 30 && rows.length > 1 && cells.every((c) => tidy(c.text).length < 200 && !/\n\s*\n|\n\|/.test(tidy(c.text)));
  if (!isData) return `\n\n${rows.map((r) => r.map((c) => c.text.trim()).filter(Boolean).join(r.length > 1 && r.every((c) => c.text.trim().length < 80) ? " " : "\n\n")).join("\n\n")}\n\n`;
  const row = (r) => `| ${Array.from({ length: width }, (_, i) => tidy(r[i]?.text ?? "").replace(/\n+/g, " ").replace(/\|/g, "\\|")).join(" | ")} |`;
  const head = rows[0].every((c) => c.head) ? rows.shift() : [];
  return `\n\n${row(head)}\n|${" --- |".repeat(width)}\n${rows.map(row).join("\n")}\n\n`;
}

function link(text, href = "") {
  const label = text.trim();
  const url = shorten(cleanText(href).trim()).replace(/[\s<>]/g, encodeURIComponent).replace(/\(/g, "%28").replace(/\)/g, "%29");
  if (!/^(https?:|mailto:|tel:)/i.test(url)) return text;
  if (!label) return "";
  if (/^(\s*\(image: [^)]*\))+$/.test(label)) return text; // a linked picture: its description is enough
  if (url.toLowerCase() === `mailto:${label.toLowerCase()}` || url === label) return text;
  if (/\n\s*\n/.test(label)) return `${text}\n[Link](${url})\n`;
  const flat = label.replace(/\s+/g, " ");
  // Brackets are escaped, unless they belong to an image inside the link.
  return `[${flat.includes("](") ? flat : flat.replace(/[[\]]/g, "\\$&")}](${url})`;
}

// Tracking links are very long. When they lead to the same company, show where they really go.
function shorten(href) {
  if (href.length < 120 || href.length > 5000 || !URL.canParse(href)) return href;
  let url = new URL(href);
  for (const value of url.searchParams.values()) {
    if (/^https:\/\//i.test(value) && URL.canParse(value) && getDomain(value) && getDomain(value) === getDomain(href)) { url = new URL(value); break; }
  }
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|ref_?$|gclid|fbclid|mc_)/i.test(key)) url.searchParams.delete(key);
  return url.href;
}

// Remote images are often trackers, so only their description is kept.
function image({ src = "", alt = "" }, cidPaths) {
  const name = oneLine(alt).replace(/[[\]]/g, "");
  const path = /^cid:/i.test(src) && cidPaths[src.slice(4)];
  if (path) return `![${name || "image"}](${path})`;
  return name ? `(image: ${name})` : "";
}

const wrap = (text, mark) => {
  const t = text.trim();
  if (!t || t.includes("\n") || t.startsWith(mark)) return text;
  return `${/^\s/.test(text) ? " " : ""}${mark}${t}${mark}${/\s$/.test(text) ? " " : ""}`;
};

// A fence longer than any run of backticks inside, so the content cannot break out.
export function fence(text, lang = "") {
  const longest = (text.match(/`+/g) ?? []).reduce((n, s) => Math.max(n, s.length), 2);
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${text.trim()}\n${f}`;
}

export const tidy = (s) => s.split("\n").map((l) => l.trimEnd()).join("\n")
  .replace(/^ +(?=[^\s-\d])/gm, "").replace(/\n{3,}/g, "\n\n").trim();
