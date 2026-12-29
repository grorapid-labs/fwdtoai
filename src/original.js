// Finds who first sent a forwarded email. Reads the block that mail apps add,
// for example "---------- Forwarded message ---------", in several languages.
const LABELS = {
  from: "from|von|de|da|van|från|fra|od|प्रेषक",
  date: "date|sent|datum|gesendet|envoyé|enviado|fecha|data|inviato|verzonden|skickat|दिनांक",
  to: "to|an|à|para|a|aan|till|til|do|प्रति",
  cc: "cc|kopie|copie|copia|c\\.c\\.",
  subject: "subject|betreff|objet|asunto|assunto|oggetto|onderwerp|ämne|emne|temat|विषय",
  reply_to: "reply-to|antwort an|répondre à|responder a",
};
const TESTS = Object.entries(LABELS).map(([key, words]) => [key, new RegExp(`^(?:${words})\\s*:\\s*(.*)$`, "iu")]);

export function findOriginal(markdown) {
  const lines = markdown.slice(0, 200_000).split("\n").slice(0, 3000)
    .map((l) => l.slice(0, 2000).replace(/^[>\s|]+/, "").replace(/\*+|\\(?=<)/g, "").trim());
  for (let i = 0; i < lines.length; i++) {
    if (!TESTS.some(([, re]) => re.test(lines[i]))) continue;
    const found = {};
    let last = "";
    for (let j = i; j < Math.min(i + 14, lines.length); j++) {
      const hit = TESTS.map(([key, re]) => [key, lines[j].match(re)?.[1]]).find(([key, v]) => v !== undefined && !(key in found));
      if (hit) found[(last = hit[0])] = hit[1].trim();
      else if (!lines[j]) { if (Object.keys(found).length >= 3) break; }
      else if (last && /^(to|cc)$/.test(last) && /@/.test(lines[j])) found[last] += ` ${lines[j]}`;
      else break;
    }
    // Needs a sender plus two more fields, so ordinary text such as "From: Berlin" is ignored.
    if (Object.keys(found).length >= 3 && found.from && (found.subject !== undefined || found.date !== undefined)) return { ...found, line: i };
  }
  return null;
}
