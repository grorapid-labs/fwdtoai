// Builds a safe page that shows the email the way it looked.
// Nothing the sender wrote is copied as-is: every tag is rebuilt from a short list of harmless ones,
// and all text is escaped. So the page cannot run scripts, load anything from the internet or send you elsewhere.
import { Parser } from "htmlparser2";

const KEEP = new Set(("a abbr address article b bdi bdo big blockquote br caption center cite code col colgroup dd del div dl dt em figcaption figure font footer "
  + "h1 h2 h3 h4 h5 h6 header hr i img ins kbd label li main mark nav ol p pre q s samp section small span strike strong style sub sup table tbody td tfoot th thead tr tt u ul var wbr").split(" "));
// Dropped together with everything inside them.
const DROP = new Set("script title textarea select option button svg math object embed iframe frame frameset template noscript audio video canvas map applet".split(" "));
const EMPTY = new Set(["br", "hr", "img", "col", "wbr"]);
const RENAME = { html: "div", body: "div" };
const BAD_ATTRIBUTE = /^on|^(srcdoc|srcset|formaction|action|ping|background|poster|data|code|codebase|manifest|http-equiv|content|name|id|for|form|target|download|rel|nonce|integrity|is)$/;
const SAFE_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;
const MAX_DEPTH = 400;
const MAX_OPEN = 3000; // no real email nests tags this deep, so stop reading

// CSS can fetch pictures and fonts with url(). The page blocks that already; this removes the address as well.
const noLoading = (css) => css.replace(/url\s*\(/gi, "none(").replace(/image-set\s*\(/gi, "none(");
const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function safeHtml(html, inlineImages = {}) {
  const out = [];
  const open = []; // what was written for each open tag, or "" if nothing
  let dropping = 0;
  let inStyle = false;
  let stopped = false;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (stopped) return;
      if (open.length + dropping > MAX_OPEN) { stopped = true; parser.pause(); return; }
      if (dropping) return void dropping++;
      if (DROP.has(tag)) { dropping = 1; return; }
      const name = RENAME[tag] ?? tag;
      if (!(KEEP.has(tag) || RENAME[tag]) || open.length >= MAX_DEPTH) return void open.push("");
      const kept = [];
      for (const [key, value] of Object.entries(attrs).slice(0, 40)) {
        if (!/^[a-z][a-z0-9-]{0,30}$/.test(key) || BAD_ATTRIBUTE.test(key)) continue;
        if (key === "href" && !/^(https?:|mailto:|tel:)/i.test(value.trim())) continue;
        if (key === "src") {
          const image = /^cid:/i.test(value) ? inlineImages[value.slice(4)] : value;
          if (name === "img" && image && SAFE_IMAGE.test(image)) kept.push(`src="${escape(image)}"`);
          continue; // pictures from the internet are left out, so nobody learns that you opened the email
        }
        kept.push(`${key}="${escape(key === "style" ? noLoading(value) : value)}"`);
      }
      if (name === "a") kept.push('rel="noopener noreferrer"');
      if (name === "style") { kept.length = 0; inStyle = true; }
      out.push(`<${name}${kept.length ? ` ${kept.join(" ")}` : ""}>`);
      open.push(EMPTY.has(name) ? "" : name);
    },
    ontext(text) {
      if (dropping || stopped) return;
      // In CSS, \3c is another way to write <. No tag can start inside a style block.
      out.push(inStyle ? noLoading(text.replace(/</g, "\\3c ").replace(/@import/gi, "@-import")) : escape(text));
    },
    onclosetag() {
      if (stopped) return;
      if (dropping) return void dropping--;
      const name = open.pop();
      if (name === "style") inStyle = false;
      if (name) out.push(`</${name}>`);
    },
  }, { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true });
  // Small pieces, so a hostile email can be stopped early.
  for (let i = 0; i < html.length && !stopped; i += 16_384) parser.write(html.slice(i, i + 16_384));
  if (!stopped) parser.end();
  while (open.length) { const name = open.pop(); if (name) out.push(`</${name}>`); }
  return out.join("") + (stopped ? "<p>(cut: the HTML of this email is broken)</p>" : "");
}

export function previewPage({ subject, from, to, date, html, text, inlineImages }) {
  const body = html ? safeHtml(html, inlineImages) : `<pre style="white-space:pre-wrap;font:15px/1.5 system-ui,sans-serif">${escape(text ?? "")}</pre>`;
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(subject || "(no subject)")}</title></head><body style="margin:0">
<div style="font:14px/1.5 system-ui,sans-serif;background:#eef3fb;color:#16253d;padding:12px 16px;border-bottom:1px solid #cfd9e8">
<div style="font-size:17px;font-weight:700">${escape(subject || "(no subject)")}</div>
<div>From: ${escape(from)}</div><div>To: ${escape(to)}</div><div>Date: ${escape(date)}</div>
<div style="color:#4c5b72;margin-top:6px">Saved copy. Scripts and pictures from the internet are switched off.</div>
</div>
<div style="padding:16px">${body}</div>
</body></html>
`;
}
