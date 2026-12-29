// Proves that an email really came from the address it shows.
// Checks the digital signature (DKIM) that Gmail, Outlook and others add.
import { dkimVerify } from "mailauth/lib/dkim/verify.js";

export async function isGenuine(raw, mail) {
  const from = mail.from?.address ?? "";
  // Two From lines are a known trick to fake a sender.
  if (!from || mail.headers.filter((h) => h.key === "from").length !== 1) return false;
  const domain = from.split("@")[1]?.toLowerCase();
  const { fromFields, headerFrom, fromSyntax, results } = await dkimVerify(Buffer.from(raw), {
    strict: true, minBitLength: 1024, maxSignatures: 5, resolver: dnsLookup,
  });
  if (fromFields !== 1 || fromSyntax === "invalid" || headerFrom.length !== 1 || headerFrom[0].toLowerCase() !== from.toLowerCase()) return false;
  return results.some((r) => {
    const signer = r.signingDomain?.toLowerCase();
    return r.status.result === "pass" && r.status.aligned // signed by the sender's own domain
      && (domain === signer || domain.endsWith(`.${signer}`))
      && r.canonBodyLengthLimited === false; // the whole message is signed
  });
}

// Public signing keys live in DNS. Workers reach DNS over HTTPS.
async function dnsLookup(name, type) {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?${new URLSearchParams({ name, type })}`, {
    headers: { accept: "application/dns-json" }, redirect: "manual", signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw Object.assign(new Error("DNS lookup failed"), { code: "ESERVFAIL" });
  const { Status, Answer = [] } = await res.json();
  const records = Answer.filter((a) => a.type === 16).map((a) => [...a.data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, "$1")));
  if (Status !== 0 || !records.length) throw Object.assign(new Error("No record"), { code: Status === 2 ? "ESERVFAIL" : "ENOTFOUND" });
  return records;
}
