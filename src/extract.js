// Pulls the key facts out of an email: links, money, reference numbers and shop data.
import { getDomain } from "tldts";
import { cleanText, oneLine } from "./markdown.js";

// ---------- Money
const SYMBOLS = { "₹": "INR", "€": "EUR", "£": "GBP", "¥": "JPY", "₩": "KRW", "₽": "RUB", "₺": "TRY", "₪": "ILS", "₱": "PHP", "฿": "THB", "₫": "VND", "₦": "NGN",
  "US$": "USD", "A$": "AUD", "C$": "CAD", "S$": "SGD", "HK$": "HKD", "NZ$": "NZD", "R$": "BRL", "Rs": "INR", "Rs.": "INR", "zł": "PLN" };
// A plain $ is read by the sender's country, otherwise as US dollars.
const DOLLAR = { ca: "CAD", au: "AUD", nz: "NZD", sg: "SGD", hk: "HKD", mx: "MXN" };
const CODES = "USD|EUR|GBP|INR|JPY|CHF|CAD|AUD|NZD|SGD|HKD|CNY|SEK|NOK|DKK|PLN|CZK|HUF|AED|SAR|ZAR|BRL|MXN|TRY|KRW|THB|IDR|MYR|PHP|VND|ILS|RUB|NGN|EGP|PKR|BDT|LKR|NPR";
const NUMBER = String.raw`\d{1,3}(?:[.,'’\u00a0\u202f]\d{2,3}| \d{3}(?!\d))+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const SIGN = String.raw`(?<![\p{L}\p{N}])(?:US\$|A\$|C\$|S\$|HK\$|NZ\$|R\$|Rs\.?|zł|${CODES})(?![\p{L}])|[₹€£¥₩₽₺₪₱฿₫₦$]`;
const MONEY = new RegExp(String.raw`(${SIGN})[ \u00a0]?(${NUMBER})(?!\d)|(?<![\d.,])(${NUMBER})[ \u00a0]?(${SIGN})(?![ \u00a0]?\d)`, "gu");
const TOTAL = /\b(grand total|order total|total|amount (?:due|paid|payable|charged)|balance due|you paid|summe|gesamt\w*|rechnungsbetrag|endbetrag|zu zahlen)\b/i;
const NOT_TOTAL = /sub-?\s?total|zwischensumme|total (?:savings|discount)/i;

// 1,299.99 and 1.299,99 are the same number. The last separator is a decimal point
// only when one or two digits follow it. (The rule used by the price-parser project.)
export function toNumber(text) {
  const s = String(text).replace(/[^\d.,]/g, "");
  const last = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  const decimals = last < 0 ? 0 : s.length - last - 1;
  const hasDecimals = decimals === 1 || decimals === 2;
  return Number(`${(hasDecimals ? s.slice(0, last) : s).replace(/[.,]/g, "")}${hasDecimals ? `.${s.slice(last + 1)}` : ""}`);
}

export function formatMoney({ value, currency }) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "code" }).format(value).replace(/\s/g, " ");
  } catch { return `${currency} ${value}`; }
}

export function findMoney(markdown, domain = "") {
  const dollar = DOLLAR[domain.split(".").pop()] ?? "USD";
  const amounts = new Map();
  let total;
  let waiting = 0; // lines to look ahead after a "Total" label that stands alone
  for (const whole of markdown.slice(0, 200_000).split("\n", 5000)) {
    const line = whole.slice(0, 1000);
    const found = [...line.matchAll(MONEY)].map((m) => {
      const sign = m[1] ?? m[4];
      return { value: toNumber(m[2] ?? m[3]), currency: sign === "$" ? dollar : SYMBOLS[sign] ?? sign };
    }).filter((a) => Number.isFinite(a.value) && a.value < 1e12);
    for (const a of found) if (amounts.size < 30) amounts.set(`${a.currency} ${a.value}`, a);
    const label = TOTAL.test(line) && !NOT_TOTAL.test(line);
    if (label && found.length) { total = found.at(-1); waiting = 0; }
    else if (label) waiting = 3;
    else if (waiting && found.length) { total = found[0]; waiting = 0; }
    else if (waiting && line.trim()) waiting--;
  }
  return { amounts: [...amounts.values()], total };
}

// ---------- Order, invoice, booking and tracking numbers (English and German)
const KINDS = [
  ["order", "order|bestell(?:ung|nummer|nr)|auftrag(?:snummer|snr)?"],
  ["invoice", "invoice|rechnung(?:snummer|snr)?"],
  ["booking", "booking|reservation|confirmation|pnr|buchung(?:snummer|scode)?|reservierung(?:snummer)?|bestätigung(?:snummer|scode)?"],
  ["tracking", "tracking|shipment|awb|sendung(?:snummer)?|paketnummer"],
  ["ticket", "ticket|case|vorgang(?:snummer)?"],
  ["customer", "customer|kunden(?:nummer|nr)"],
  ["reference", "reference|referenz(?:nummer)?|ref"],
];
const NUMBERS = new RegExp(String.raw`(?<![\p{L}])(?:${KINDS.map(([kind, words]) => `(?<${kind}>${words})`).join("|")})[ \t]*(?:number|num|no|nr|id|code|#|№)?[ \t]*[.:#]?[ \t]*(?=[A-Za-z-]{0,12}\d)(?<value>[A-Za-z0-9][A-Za-z0-9-]{3,29})(?![\p{L}\p{N}-])`, "giu");

export function findNumbers(markdown) {
  const found = new Map();
  for (const m of markdown.slice(0, 200_000).replace(/[*_|`\\]/g, " ").matchAll(NUMBERS)) {
    const type = KINDS.find(([kind]) => m.groups[kind])[0];
    if (found.size < 20) found.set(`${type} ${m.groups.value.toUpperCase()}`, { type, value: m.groups.value });
  }
  return [...found.values()];
}

// ---------- Links
export function findLinks(markdown) {
  const links = new Map();
  for (const m of markdown.slice(0, 300_000).matchAll(/\[((?:[^\]\\\n]|\\.){0,300})\]\((https?:\/\/[^)\s]{1,2000})\)|(?<![(\]\w])https?:\/\/[^\s<>)\]]{4,2000}/g)) {
    const url = m[2] ?? m[0].replace(/[.,;:!?]+$/, "");
    if (links.size >= 200 || links.has(url)) continue;
    const text = oneLine((m[1] ?? "").replace(/\\(.)/g, "$1").replace(/\(image: ([^)]*)\)/g, "$1"));
    links.set(url, { text, url, domain: getDomain(url) ?? "" });
  }
  return [...links.values()];
}

// ---------- A short first look at the message, without the "Forwarded message" lines
const FIELD = /^[>\s*_]*(from|to|cc|date|sent|subject|von|an|datum|gesendet|betreff|de|à|objet|para|asunto|oggetto)\s*:|^[\s>*_-]*(-{3,}|_{3,}|begin forwarded|anfang der)/i;
export function findPreview(markdown, original) {
  const lines = markdown.slice(0, 30_000).split("\n").slice(original?.line ?? 0);
  const text = lines.filter((l, i) => !(original && i < 12 && FIELD.test(l))).join(" ")
    .replace(/\(image: [^)]*\)/g, " ").replace(/!?\[((?:[^\]\\]|\\.){0,300})\]\([^)\s]{0,2100}\)/g, "$1")
    .replace(/\|[\s:|-]*\|/g, " ").replace(/[#>*_`|\\]/g, " ");
  const short = oneLine(text);
  return short.length > 240 ? `${short.slice(0, 240)}…` : short;
}

// ---------- Shop and travel data that senders add for mail apps (schema.org JSON-LD)
const FIELDS = [["orderNumber", "order"], ["confirmationNumber", "invoice"], ["reservationNumber", "booking"], ["reservationId", "booking"], ["trackingNumber", "tracking"], ["accountId", "customer"]];

export function readStructured(found = []) {
  const items = [];
  let budget = 800; // values kept in total
  const tidy = (node, depth) => {
    if (budget-- <= 0 || depth > 6) return undefined;
    if (typeof node === "string") return cleanText(node).slice(0, 500);
    if (typeof node === "number" || typeof node === "boolean") return node;
    if (Array.isArray(node)) return node.slice(0, 30).map((n) => tidy(n, depth + 1)).filter((n) => n !== undefined);
    if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).slice(0, 60).map(([k, v]) => [cleanText(k).slice(0, 60), tidy(v, depth + 1)]).filter(([, v]) => v !== undefined));
    return undefined;
  };
  const visit = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 4 || items.length >= 20) return;
    if (Array.isArray(node)) return void node.slice(0, 20).forEach((n) => visit(n, depth + 1));
    if (node["@graph"]) visit(node["@graph"], depth + 1);
    if (node["@type"]) items.push(tidy(node, 0));
  };
  for (const node of found) visit(node, 0);

  const numbers = [];
  let total;
  for (const item of items) {
    for (const [key, type] of FIELDS) if (/^[\w-]{4,40}$/.test(String(item[key] ?? ""))) numbers.push({ type, value: String(item[key]) });
    const price = item.totalPaymentDue?.price ?? item.totalPrice ?? item.price;
    const currency = item.totalPaymentDue?.priceCurrency ?? item.priceCurrency;
    if (!total && price !== undefined && /^[A-Z]{3}$/.test(currency ?? "") && Number.isFinite(toNumber(price))) total = { value: toNumber(price), currency };
  }
  return { items, numbers, total };
}
