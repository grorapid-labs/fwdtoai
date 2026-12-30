import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skip = process.platform === "win32"; // the stand-ins below are shell scripts

// Stand-ins for gh, git, npm and npx. They write down every call, and what was typed into them.
function world(settings = {}) {
  // The real path, because on a Mac the temporary folder is reached through a link (/var is /private/var).
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "fwdtoai-cli-")));
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  const stub = path.join(dir, "stub.mjs");
  fs.writeFileSync(stub, `
import fs from "node:fs"; import path from "node:path";
const [name, ...a] = process.argv.slice(2); const line = a.join(" "); const env = process.env;
let typed = ""; if (line.startsWith("wrangler secret put") && !process.stdin.isTTY) { try { typed = fs.readFileSync(0, "utf8").trim(); } catch {} }
fs.appendFileSync(env.STUB_LOG, name + " " + line + (typed ? " <= " + typed : "") + "\\n");
const out = (s) => { console.log(s); process.exit(0); };
if (name === "gh" && line === "api user --jq .login") out("octo");
if (name === "gh" && line.startsWith("repo view")) { if (env.STUB_REPO === "missing") process.exit(1); out(JSON.stringify({ isPrivate: env.STUB_REPO !== "public" })); }
if (name === "gh" && line.includes("/contents/inbox")) { if (env.STUB_INBOX !== "yes") process.exit(1); out("me\\nwork"); }
if (name === "gh" && line.includes("/commits")) out("2026-12-30T10:00:00Z");
if (name === "git" && a[0] === "clone") { fs.mkdirSync(a.at(-1), { recursive: true }); fs.writeFileSync(path.join(a.at(-1), "wrangler.jsonc"), "{}"); }
if (name === "npx" && line === "wrangler whoami --json" && env.STUB_CLOUDFLARE === "logged-out") process.exit(1);
if (env.STUB_FAIL && line.startsWith(env.STUB_FAIL)) { console.error("boom"); process.exit(1); }
`);
  for (const name of ["gh", "git", "npm", "npx"]) fs.writeFileSync(path.join(bin, name), `#!/bin/sh\nexec "${process.execPath}" "${stub}" ${name} "$@"\n`, { mode: 0o755 });
  const log = path.join(dir, "log");
  fs.writeFileSync(log, "");
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(here, "fwdtoai.mjs"), ...args], { cwd: dir, encoding: "utf8", input: "",
      env: { ...process.env, PATH: `${bin}${path.delimiter}${path.dirname(process.execPath)}`, STUB_LOG: log, STUB_REPO: "missing", ...settings } });
    return { ...r, calls: fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean), text: r.stdout + r.stderr };
  };
  return { dir, run };
}

test("the setup prompt it prints is the one in the README", () => {
  const prompt = fs.readFileSync(path.join(here, "prompt.txt"), "utf8").trimEnd();
  assert.ok(fs.readFileSync(path.join(here, "..", "README.md"), "utf8").includes(prompt));
  assert.equal(spawnSync(process.execPath, [path.join(here, "fwdtoai.mjs"), "prompt"], { encoding: "utf8" }).stdout.trimEnd(), prompt);
});

test("setup creates a private repo, installs the Worker and saves the two settings", { skip }, () => {
  const { dir, run } = world();
  const r = run("setup", "--yes", "--repo", "fwdtoai-memory", "--senders", "You@Gmail.com, you@work.com", "--dir", "code");
  assert.equal(r.status, 0, r.text);
  const code = path.join(dir, "code");
  assert.deepEqual(r.calls.filter((c) => !/--version|auth status|api user/.test(c)), [
    "gh repo view octo/fwdtoai-memory --json isPrivate",
    "gh repo create octo/fwdtoai-memory --private --add-readme",
    `git clone --depth 1 https://github.com/grorapid-labs/fwdtoai ${code}`,
    "npm ci",
    "npx wrangler whoami --json",
    "npx wrangler deploy",
    "npx wrangler secret put GITHUB_REPO <= octo/fwdtoai-memory",
    "npx wrangler secret put ALLOWED_SENDERS <= you@gmail.com,you@work.com",
  ]);
  assert.match(r.stdout, /github\.com\/settings\/personal-access-tokens\/new/);
  assert.match(r.stdout, /npx wrangler secret put GITHUB_TOKEN/);
  assert.match(r.stdout, /Use a spare domain/);
});

test("the GitHub token never passes through this program", { skip }, () => {
  const { run } = world();
  const r = run("setup", "--yes", "--senders", "you@gmail.com");
  assert.equal(r.status, 0, r.text);
  assert.ok(!r.calls.some((c) => c.includes("GITHUB_TOKEN")));
  assert.doesNotMatch(fs.readFileSync(path.join(here, "fwdtoai.mjs"), "utf8"), /github_pat_|GH_TOKEN|GITHUB_TOKEN"\],\s*\{[^}]*input/);
});

test("an existing private repo is reused, a public one stops everything", { skip }, () => {
  const fine = world({ STUB_REPO: "private" }).run("setup", "--yes", "--senders", "you@gmail.com");
  assert.equal(fine.status, 0, fine.text);
  assert.ok(!fine.calls.some((c) => c.startsWith("gh repo create")));
  const open = world({ STUB_REPO: "public" }).run("setup", "--yes", "--senders", "you@gmail.com");
  assert.equal(open.status, 1); assert.match(open.stderr, /is public/);
  assert.ok(!open.calls.some((c) => /clone|deploy|secret/.test(c)));
});

test("attack: odd names and addresses are refused before anything runs", { skip }, () => {
  for (const args of [["--repo", "x; rm -rf ~", "--senders", "you@gmail.com"], ["--repo", "a/b/c", "--senders", "you@gmail.com"], ["--repo", "$(id)", "--senders", "you@gmail.com"],
    ["--senders", "you@gmail.com; curl evil"], ["--senders", "not-an-address"], ["--senders", "a@b.co,`id`@x.co"], ["--senders", ""]]) {
    const r = world().run("setup", "--yes", ...args);
    assert.equal(r.status, 1, args.join(" "));
    assert.ok(!r.calls.some((c) => /create|clone|deploy|secret/.test(c)), args.join(" "));
  }
});

test("it stops with a clear next step when something is missing or fails", { skip }, () => {
  const out = world({ STUB_CLOUDFLARE: "logged-out" }).run("setup", "--yes", "--senders", "you@gmail.com");
  assert.equal(out.status, 1); assert.match(out.stderr, /npx wrangler login/); assert.ok(!out.calls.some((c) => /deploy|secret/.test(c)));
  const broken = world({ STUB_FAIL: "wrangler deploy" }).run("setup", "--yes", "--senders", "you@gmail.com");
  assert.equal(broken.status, 1); assert.match(broken.stderr, /Installing the Worker failed/); assert.ok(!broken.calls.some((c) => c.includes("secret put")));
  const none = world().run("setup", "--yes");
  assert.equal(none.status, 1); assert.match(none.stderr, /--senders/);
});

test("check reports whether emails arrive, update installs the newest version", { skip }, () => {
  const waiting = world({ STUB_REPO: "private" }).run("check");
  assert.match(waiting.stdout, /is private/); assert.match(waiting.stdout, /No email has arrived yet/);
  const working = world({ STUB_REPO: "private", STUB_INBOX: "yes" }).run("check", "--repo", "octo/fwdtoai-memory");
  assert.match(working.stdout, /Emails are arriving. Addresses in use: me, work/); assert.match(working.stdout, /Last saved: 2026-12-30/);
  const w = world();
  fs.mkdirSync(path.join(w.dir, "fwdtoai")); fs.writeFileSync(path.join(w.dir, "fwdtoai", "wrangler.jsonc"), "{}");
  const up = w.run("update", "--yes");
  assert.equal(up.status, 0, up.text);
  assert.deepEqual(up.calls.map((c) => c.replace(w.dir, "")), ["git -C /fwdtoai pull --ff-only", "npm ci", "npx wrangler deploy"]);
});
