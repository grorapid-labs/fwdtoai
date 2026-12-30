import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { addToFile } from "./connect.mjs";
import { reason } from "./ui.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const skip = process.platform === "win32"; // the stand-ins below are shell scripts
const own = (calls) => calls.filter((c) => !/--version|^npm view|api user|whoami|^npm ci|routing (list|rules list)/.test(c));

// Stand-ins for gh, git, npm, wrangler and DNS. They write down every call, and what was typed into them.
function world(settings = {}) {
  // The real path, because on a Mac the temporary folder is reached through a link (/var is /private/var).
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "fwdtoai-cli-")));
  const bin = path.join(dir, "bin"), log = path.join(dir, "log"), stub = path.join(dir, "stub.mjs");
  fs.mkdirSync(bin); fs.writeFileSync(log, "");
  fs.writeFileSync(stub, `
import fs from "node:fs"; import path from "node:path";
const [name, ...a] = process.argv.slice(2); const line = a.join(" "); const env = process.env;
let typed = ""; if (line.startsWith("secret put") && !line.includes("GITHUB_TOKEN")) { try { typed = fs.readFileSync(0, "utf8").trim(); } catch {} }
fs.appendFileSync(env.STUB_LOG, name + " " + line + (typed ? " <= " + typed : "") + "\\n");
const out = (s) => { console.log(s); process.exit(0); }, bad = (s) => { console.error(s); process.exit(1); };
if (env.STUB_FAIL && line.startsWith(env.STUB_FAIL)) bad("X [ERROR] A request to the Cloudflare API (/x) failed.\\n\\n  The real reason [code: 1]");
if (name === "npm" && a.includes("view")) out(env.STUB_LATEST ?? "0.0.1");
if (name === "gh" && line === "api user --jq .login") env.STUB_GH === "out" ? bad("gh auth login") : out("octo");
if (name === "gh" && line.startsWith("repo view")) env.STUB_REPO === "missing" ? bad("Could not resolve to a Repository") : out(JSON.stringify({ isPrivate: env.STUB_REPO !== "public", isEmpty: false }));
if (name === "gh" && line.includes("/contents/inbox")) env.STUB_INBOX === "yes" ? out("me\\nwork") : bad("Not Found");
if (name === "gh" && line.includes("commits?path")) out("2026-12-30T10:00:00Z");
if (name === "git" && a[0] === "clone") { const w = path.join(a.at(-1), "node_modules/wrangler/bin"); fs.mkdirSync(w, { recursive: true });
  fs.writeFileSync(path.join(a.at(-1), "wrangler.jsonc"), "{}"); fs.writeFileSync(path.join(w, "wrangler.js"), 'process.argv.splice(2, 0, "wrangler"); await import(' + JSON.stringify(${JSON.stringify(pathToFileURL(stub).href)}) + ')');
  fs.writeFileSync(path.join(a.at(-1), "package.json"), '{"type":"module"}'); }
if (line === "whoami --json") env.STUB_CLOUDFLARE === "out" ? bad("") : out(JSON.stringify({ loggedIn: true, accounts: JSON.parse(env.STUB_ACCOUNTS ?? '[{"id":"a1","name":"Me"}]') }));
if (line.startsWith("secret list")) env.STUB_WORKER ? out(JSON.stringify(env.STUB_WORKER.split(",").map((name) => ({ name })))) : bad("Worker not found. [code: 10007]");
if (line === "email routing list") { const id = "0".repeat(32); out(["busy.com", "spare.dev"].map((z) => "│ " + z + " │ " + id + " │ no │").join("\\n")); }
if (line.startsWith("email routing rules list")) out(env.STUB_RULES ?? "No routing rules found.");
`);
  fs.writeFileSync(path.join(dir, "before.mjs"), `
import dns from "node:dns/promises"; import { syncBuiltinESMExports } from "node:module";
let asked = 0;
dns.resolveMx = async (d) => { if (d === "busy.com") return [{ exchange: "mx.google.com" }]; if (process.env.STUB_DNS) throw Object.assign(new Error(), { code: process.env.STUB_DNS }); if (asked++) return [{ exchange: "route1.mx.cloudflare.net" }]; throw Object.assign(new Error(), { code: "ENODATA" }); };
syncBuiltinESMExports();
if (process.env.STUB_KEYS && process.argv[1]?.endsWith("fwdtoai.mjs")) process.stdin.isTTY = process.stdout.isTTY = true;
`);
  for (const name of ["gh", "git", "npm", "xdg-open", "open"]) fs.writeFileSync(path.join(bin, name), `#!/bin/sh\nexec "${process.execPath}" "${stub}" ${name} "$@"\n`, { mode: 0o755 });
  const env = { PATH: `${bin}${path.delimiter}${path.dirname(process.execPath)}`, HOME: dir, NO_COLOR: "1", NODE_OPTIONS: `--import "${pathToFileURL(path.join(dir, "before.mjs")).href}"`, STUB_LOG: log, STUB_REPO: "missing", ...settings };
  const calls = () => fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  const run = (...args) => { fs.writeFileSync(log, ""); const r = spawnSync(process.execPath, [path.join(here, "fwdtoai.mjs"), ...args], { cwd: dir, encoding: "utf8", input: "", env }); return { ...r, calls: calls(), text: r.stdout + r.stderr }; };
  // Types like a person: each answer is given when its question appears.
  const talk = (answers, ...args) => new Promise((resolve) => {
    fs.writeFileSync(log, "");
    const child = spawn(process.execPath, [path.join(here, "fwdtoai.mjs"), ...args], { cwd: dir, env: { ...env, STUB_KEYS: "1" } });
    const left = [...answers]; let text = "", from = 0;
    const timer = setTimeout(() => child.kill(), 20_000);
    child.stdout.on("data", (d) => { text += d; const at = left.length ? text.slice(from).search(left[0][0]) : -1; if (at >= 0) { from = text.length; const [, key] = left.shift(); setTimeout(() => key === null ? child.stdin.end() : child.stdin.write(`${key}\n`), 20); if (!left.length) setTimeout(() => child.stdin.end(), 100); } });
    child.stderr.on("data", (d) => { text += d; });
    child.on("close", (status) => { clearTimeout(timer); resolve({ status, text, calls: calls(), left }); });
  });
  return { dir, run, talk };
}
const code = (dir) => path.join(dir, ".fwdtoai", "code");

test("the setup prompt it prints is the one in the README", () => {
  const prompt = fs.readFileSync(path.join(here, "prompt.txt"), "utf8").trimEnd();
  assert.ok(fs.readFileSync(path.join(here, "..", "README.md"), "utf8").includes(prompt));
  assert.equal(spawnSync(process.execPath, [path.join(here, "fwdtoai.mjs"), "prompt"], { encoding: "utf8" }).stdout.trimEnd(), prompt);
});

test("setup does everything but the token, without questions", { skip }, () => {
  const { dir, run } = world();
  const r = run("--yes", "--senders", "You@Gmail.com, you@work.com", "--address", "me@spare.dev");
  assert.equal(r.status, 0, r.text);
  assert.deepEqual(own(r.calls), [
    `git clone --depth 1 https://github.com/grorapid-labs/fwdtoai ${code(dir)}`,
    "wrangler secret list --name fwdtoai --format json",
    "gh repo view octo/fwdtoai-memory --json isPrivate,isEmpty",
    "gh repo create octo/fwdtoai-memory --private --add-readme",
    "wrangler deploy --name fwdtoai",
    "wrangler secret put GITHUB_REPO --name fwdtoai <= octo/fwdtoai-memory",
    "wrangler secret put ALLOWED_SENDERS --name fwdtoai <= you@gmail.com,you@work.com",
    "wrangler email routing enable spare.dev",
    "wrangler email routing rules create spare.dev --name FwdToAI --match-type literal --match-field to --match-value me@spare.dev --action-type worker --action-value fwdtoai",
  ]);
  assert.match(r.stdout, /personal-access-tokens\/new\S+target_name=octo&expires_in=366&contents=write/);
  assert.match(r.stdout, /npx wrangler secret put GITHUB_TOKEN --name fwdtoai/);
});

test("a wrong or empty answer is asked again, and never ends the setup", { skip }, async () => {
  const { talk } = world();
  const r = await talk([[/private repo that will hold/, "my repo!"], [/private repo that will hold/, ""], [/Separate them/, ""], [/Separate them/, "jane"], [/Separate them/, "Jane@Gmail.com you@work.com"],
    [/Go ahead/, "hm"], [/Go ahead/, ""], [/Press Enter to open/, ""], [/Which domain/, "7"], [/Which domain/, ""], [/Your new address/, "a b"], [/Your new address/, ""], [/Turn on Email Routing/, "n"]]);
  assert.equal(r.status, 0, r.text); assert.deepEqual(r.left, []);
  assert.match(r.text, /Type at least one address/); assert.match(r.text, /"jane" is not a full email address/); assert.match(r.text, /type y or n/); assert.match(r.text, /number from 1 to 2/);
  assert.ok(r.calls.includes("wrangler secret put ALLOWED_SENDERS --name fwdtoai <= jane@gmail.com,you@work.com"));
  assert.ok(!r.calls.some((c) => c.includes("routing enable")));
});

test("closing the keyboard ends it with a way back, and the next run carries on", { skip }, async () => {
  const w = world({ STUB_REPO: "private" });
  const r = await w.talk([[/private repo that will hold/, null]]);
  assert.equal(r.status, 130); assert.match(r.text, /carries on from here/);
});

test("the GitHub token never passes through this program", { skip }, () => {
  const r = world().run("--yes", "--senders", "you@gmail.com");
  assert.equal(r.status, 0, r.text);
  assert.ok(!r.calls.some((c) => c.includes("GITHUB_TOKEN")));
  assert.doesNotMatch(fs.readFileSync(path.join(here, "fwdtoai.mjs"), "utf8"), /github_pat_|setting\(worker, "GITHUB_TOKEN"/);
});

test("a Worker that already exists keeps its settings, unless you say otherwise", { skip }, async () => {
  const there = { STUB_REPO: "private", STUB_WORKER: "GITHUB_REPO,GITHUB_TOKEN,ALLOWED_SENDERS" };
  const kept = world(there).run("--yes", "--senders", "new@gmail.com");
  assert.equal(kept.status, 0, kept.text); assert.ok(!kept.calls.some((c) => c.includes("secret put"))); assert.match(kept.text, /settings are kept/);
  const changed = world(there).run("--yes", "--senders", "new@gmail.com", "--replace");
  assert.ok(changed.calls.includes("wrangler secret put ALLOWED_SENDERS --name fwdtoai <= new@gmail.com"));
  const half = world({ ...there, STUB_WORKER: "GITHUB_REPO" }).run("--yes", "--senders", "new@gmail.com");
  assert.deepEqual(half.calls.filter((c) => c.includes("secret put")), ["wrangler secret put ALLOWED_SENDERS --name fwdtoai <= new@gmail.com"]);
  const person = await world(there).talk([[/What do you want/, ""], [/Which repo/, ""], [/Go ahead/, ""], [/Which domain/, "2"]]);
  assert.equal(person.status, 0, person.text); assert.ok(!person.calls.some((c) => c.includes("secret put")));
});

test("a domain or address that is in use is never touched", { skip }, () => {
  const busy = world().run("--yes", "--senders", "you@gmail.com", "--address", "me@busy.com");
  assert.equal(busy.status, 1); assert.match(busy.stderr, /already gets normal email/); assert.ok(!busy.calls.some((c) => /routing (enable|rules create)/.test(c)));
  for (const STUB_DNS of ["ETIMEOUT", "ESERVFAIL", "ENOTFOUND"]) {
    const unsure = world({ STUB_DNS }).run("--yes", "--senders", "you@gmail.com", "--address", "me@spare.dev");
    assert.equal(unsure.status, 1); assert.ok(!unsure.calls.some((c) => /routing (enable|rules create)/.test(c)), STUB_DNS);
  }
  const taken = world({ STUB_RULES: "Rule: r1\n  Name:     x\n  Enabled:  true\n  Matchers: to:me@spare.dev\n  Actions:  forward:a@b.co" }).run("--yes", "--senders", "you@gmail.com", "--address", "me@spare.dev");
  assert.equal(taken.status, 1); assert.match(taken.stderr, /already used for something else/); assert.ok(!taken.calls.some((c) => c.includes("rules create")));
});

test("an existing private repo is reused, a public one stops everything", { skip }, () => {
  const fine = world({ STUB_REPO: "private" }).run("--yes", "--senders", "you@gmail.com");
  assert.equal(fine.status, 0, fine.text); assert.ok(!fine.calls.some((c) => c.startsWith("gh repo create")));
  const open = world({ STUB_REPO: "public" }).run("--yes", "--senders", "you@gmail.com");
  assert.equal(open.status, 1); assert.match(open.stderr, /is public/); assert.ok(!open.calls.some((c) => /deploy|secret put/.test(c)));
});

test("attack: odd names and addresses are refused before anything runs", { skip }, () => {
  for (const args of [["--repo", "x; rm -rf ~", "--senders", "you@gmail.com"], ["--repo", "a/b/c", "--senders", "you@gmail.com"], ["--repo", "$(id)", "--senders", "you@gmail.com"], ["--worker", "x;id", "--senders", "you@gmail.com"],
    ["--senders", "you@gmail.com; curl evil"], ["--senders", "not-an-address"], ["--senders", "a@b.co,`id`@x.co"], ["--senders", ""]]) {
    const r = world().run("--yes", ...args);
    assert.equal(r.status, 1, args.join(" ")); assert.ok(!r.calls.some((c) => /create|clone|deploy|secret put/.test(c)), args.join(" "));
  }
});

test("it says what to do when something is missing or fails", { skip }, () => {
  const go = (settings, ...args) => world(settings).run(...args);
  const you = ["--yes", "--senders", "you@gmail.com"];
  assert.match(go({ STUB_CLOUDFLARE: "out" }, ...you).stderr, /npx wrangler login/);
  assert.match(go({ STUB_GH: "out" }, ...you).stderr, /gh auth login/);
  assert.match(go({ STUB_FAIL: "deploy" }, ...you).stderr, /could not install the Worker. The real reason/);
  assert.match(go({ STUB_LATEST: "99.0.0" }, ...you).stderr, /older version.*npx fwdtoai@latest/);
  assert.match(go({ STUB_ACCOUNTS: '[{"id":"a1","name":"Me"},{"id":"b2","name":"Work"}]' }, ...you).stderr, /more than one Cloudflare account.*b2 \(Work\)/);
  assert.match(go({}, "--yes").stderr, /--senders/);
  const alone = go({}, "--senders", "you@gmail.com");
  assert.equal(alone.status, 1); assert.match(alone.stderr, /--yes/); assert.deepEqual(alone.calls, []);
  assert.equal(go({}, "instal").status, 2);
});

test("check and update need no options after setup", { skip }, () => {
  assert.match(world({ STUB_REPO: "private" }).run("check").stdout, /No email has arrived yet/);
  const w = world({ STUB_REPO: "private", STUB_INBOX: "yes", STUB_WORKER: "GITHUB_REPO,GITHUB_TOKEN,ALLOWED_SENDERS" });
  w.run("--yes", "--repo", "acme/mail", "--worker", "mailbox");
  const seen = w.run("check");
  assert.match(seen.stdout, /acme\/mail is private/); assert.match(seen.stdout, /Addresses in use: me, work/);
  const up = w.run("update", "--yes");
  assert.equal(up.status, 0, up.text); assert.ok(up.calls.includes("wrangler deploy --name mailbox")); assert.ok(!up.calls.some((c) => c.includes("secret put")));
  assert.doesNotMatch(fs.readFileSync(path.join(w.dir, ".fwdtoai", "settings.json"), "utf8"), /token|secret/i);
});

test("connecting an app keeps its other settings, and leaves a broken file alone", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fwdtoai-app-")), file = path.join(dir, "app", "config.json"), server = { command: "/bin/npx", args: ["-y", "x"] };
  addToFile(file, server);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), { mcpServers: { fwdtoai: server } });
  fs.writeFileSync(file, '{"theme":"dark","mcpServers":{"other":{"command":"x"}}}');
  addToFile(file, server);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), { theme: "dark", mcpServers: { other: { command: "x" }, fwdtoai: server } });
  assert.match(fs.readFileSync(`${file}.before-fwdtoai`, "utf8"), /"dark"/);
  fs.writeFileSync(file, "{ broken");
  assert.throws(() => addToFile(file, server), /left alone/); assert.equal(fs.readFileSync(file, "utf8"), "{ broken");
});

test("error messages show the reason, not the noise", () => {
  assert.equal(reason({ stderr: "▲ [WARNING] Proxy\n✘ [ERROR] A request to the Cloudflare API (/a) failed.\n\n  Verify your email [code: 10034]" }), "Verify your email [code: 10034]");
  assert.equal(reason({ stderr: "Cloning into x...\nfatal: unable to access" }), "fatal: unable to access");
});
