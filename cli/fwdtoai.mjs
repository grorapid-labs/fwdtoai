#!/usr/bin/env node
// FwdToAI setup. Creates your private memory repo, installs the Worker in your Cloudflare account
// and tells you the two steps only you can do. It uses the tools you are already logged in to
// (gh, git, npm, wrangler). It never sees your GitHub token: you paste that into wrangler yourself.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

const VERSION = "0.1.0";
const CODE = "https://github.com/grorapid-labs/fwdtoai";
const TOKEN_PAGE = "https://github.com/settings/personal-access-tokens/new?name=fwdtoai&description=Saves+forwarded+email&contents=write";
const ROUTING_PAGE = "https://dash.cloudflare.com/?to=/:account/:zone/email/routing/routes";
const HELP = `fwdtoai ${VERSION}. Forward an email. Ask your AI about it later.

  npx fwdtoai            set everything up, step by step
  npx fwdtoai check      check that your setup works and show the newest email
  npx fwdtoai update     get the newest FwdToAI and install it again
  npx fwdtoai prompt     print a setup prompt to paste into Claude Code, Codex or Cursor

Options for setup, so an AI agent or a script can run it without questions:
  --repo NAME        your memory repo. Default: fwdtoai-memory
  --senders LIST     the addresses you forward from: you@gmail.com,you@work.com
  --dir FOLDER       where to put the FwdToAI code. Default: ./fwdtoai
  --yes              do not ask before each step

More: https://fwdtoai.email`;

let options;
try {
  options = parseArgs({ allowPositionals: true, options: { repo: { type: "string" }, senders: { type: "string" }, dir: { type: "string" },
    yes: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } } });
} catch (err) { console.error(`${err.message}\n\n${HELP}`); process.exit(2); }
const { values: o, positionals: [command = "setup"] } = options;
const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !o.yes;
const say = (text = "") => console.log(text);
const stop = (text) => { console.error(`\nStopped: ${text}`); process.exit(1); };

// Runs a program without a shell where possible. Every value that reaches it is checked first.
function run(program, args, { input, show = false, cwd } = {}) {
  return new Promise((resolve) => {
    const child = spawn(program, args, { cwd, shell: process.platform === "win32", stdio: [input === undefined ? (show ? "inherit" : "ignore") : "pipe", show ? "inherit" : "pipe", show ? "inherit" : "pipe"] });
    let stdout = "", stderr = "";
    child.stdout?.on("data", (d) => { stdout += d; });
    child.stderr?.on("data", (d) => { stderr += d; });
    child.on("error", () => resolve({ code: 127, stdout, stderr: `${program} is not installed` }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() }));
    if (input !== undefined) child.stdin.end(`${input}\n`);
  });
}
const must = async (what, program, args, opts) => {
  const result = await run(program, args, opts);
  if (result.code !== 0) stop(`${what} failed.${result.stderr ? ` ${result.stderr.split("\n")[0]}` : ""}`);
  return result;
};

// The keyboard is opened for one question and released again, so wrangler gets every key when you paste the token.
async function ask(question, fallback = "") {
  if (!interactive) return fallback;
  const lines = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await lines.question(`${question}${fallback ? ` (${fallback})` : ""}: `)).trim() || fallback; }
  finally { lines.close(); }
}
async function agree(question) {
  if (!interactive) return true;
  return !/^n/i.test(await ask(`${question} [Y/n]`));
}

const validName = (name) => /^[A-Za-z0-9._-]{1,100}$/.test(name);
const validSenders = (list) => { const all = list.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean); return all.length && all.every((s) => s === "*" || /^[^\s@*,;'"`$\\|&<>()]+@[^\s@*,;'"`$\\|&<>()]+\.[a-z0-9-]+$/.test(s)) ? all.join(",") : ""; };

async function tools() {
  if (Number(process.versions.node.split(".")[0]) < 22) stop("FwdToAI needs Node.js 22 or newer. Get it from https://nodejs.org");
  for (const [program, why] of [["git", "https://git-scm.com"], ["gh", "https://cli.github.com"]]) {
    if ((await run(program, ["--version"])).code !== 0) stop(`${program} is not installed. Get it from ${why}`);
  }
  if ((await run("gh", ["auth", "status"])).code !== 0) stop("You are not logged in to GitHub. Run: gh auth login");
  const login = (await must("Reading your GitHub name", "gh", ["api", "user", "--jq", ".login"])).stdout;
  if (!validName(login)) stop("Could not read your GitHub name");
  return login;
}

// "name" or "owner/name". Returns owner/name.
function fullName(given, login) {
  const [owner, name] = given.includes("/") ? given.split("/") : [login, given];
  if (!validName(owner ?? "") || !validName(name ?? "") || given.split("/").length > 2) stop("The repo name may only have letters, numbers, dots, dashes and underscores");
  return `${owner}/${name}`;
}

async function setup() {
  say("FwdToAI setup\n");
  const senders = validSenders(o.senders ?? "");
  if (o.senders !== undefined && !senders) stop("--senders must be full email addresses, separated by commas");
  const login = await tools();
  const repo = fullName(o.repo ?? await ask("Name of your private memory repo", "fwdtoai-memory"), login);
  const allowed = senders || validSenders(await ask("Which email addresses will you forward from? Separate them with commas"));
  if (!allowed) stop(interactive ? "Those do not look like email addresses" : "Give the addresses you forward from: --senders you@gmail.com,you@work.com");
  const dir = path.resolve(o.dir ?? "fwdtoai");

  say(`\n1/6  Your private memory repo: ${repo}`);
  const seen = await run("gh", ["repo", "view", repo, "--json", "isPrivate"]);
  if (seen.code === 0) {
    if (JSON.parse(seen.stdout || "{}").isPrivate !== true) stop(`${repo} is public. Your emails must stay private. Make it private on GitHub, or choose another name`);
    say("     It exists and is private.");
  } else {
    if (!await agree(`     Create ${repo} on GitHub as a private repo?`)) stop("Nothing was created");
    await must("Creating the repo", "gh", ["repo", "create", repo, "--private", "--add-readme"]);
    say("     Created.");
  }

  say(`\n2/6  The FwdToAI code, in ${dir}`);
  if (fs.existsSync(path.join(dir, "wrangler.jsonc"))) say("     Already here.");
  else {
    if (fs.existsSync(dir) && fs.readdirSync(dir).length) stop(`${dir} exists and is not FwdToAI. Choose another folder with --dir`);
    await must("Downloading the code", "git", ["clone", "--depth", "1", CODE, dir]);
  }
  await must("Installing", "npm", ["ci"], { cwd: dir, show: true });

  say("\n3/6  Install it in your Cloudflare account");
  // With --json, wrangler answers with an error code when nobody is logged in.
  if ((await run("npx", ["wrangler", "whoami", "--json"], { cwd: dir })).code !== 0) {
    if (!interactive) stop(`You are not logged in to Cloudflare. Run this once, then start again: cd ${dir} && npx wrangler login`);
    say("     Your browser opens so you can log in to Cloudflare.");
    await must("Logging in to Cloudflare", "npx", ["wrangler", "login"], { cwd: dir, show: true });
  }
  if (!await agree("     Install the FwdToAI Worker in your Cloudflare account?")) stop("Nothing was installed");
  await must("Installing the Worker", "npx", ["wrangler", "deploy"], { cwd: dir, show: true });

  say("\n4/6  Settings");
  await must("Saving GITHUB_REPO", "npx", ["wrangler", "secret", "put", "GITHUB_REPO"], { cwd: dir, input: repo });
  await must("Saving ALLOWED_SENDERS", "npx", ["wrangler", "secret", "put", "ALLOWED_SENDERS"], { cwd: dir, input: allowed });
  say(`     Saved. Emails are accepted from: ${allowed}`);

  say("\n5/6  GitHub token. Only you can do this step.");
  say(`     a. Open ${TOKEN_PAGE}`);
  say(`     b. Choose "Only select repositories" and pick ${repo.split("/")[1]}. Create the token and copy it.`);
  const tokenCommand = `cd ${dir} && npx wrangler secret put GITHUB_TOKEN`;
  if (interactive && await agree("     Ready to paste the token? It goes straight to Cloudflare, not to this program.")) {
    await must("Saving the token", "npx", ["wrangler", "secret", "put", "GITHUB_TOKEN"], { cwd: dir, show: true });
  } else say(`     c. Run this yourself and paste the token there: ${tokenCommand}`);

  say("\n6/6  Your address. Only you can do this step.");
  say("     Use a spare domain. If the domain already gets email, this would stop that email from arriving.");
  say(`     a. Open ${ROUTING_PAGE} and turn on Email Routing for the spare domain.`);
  say("     b. Routing Rules > Create routing rule. Enter an address such as me@yourdomain.com.");
  say("     c. Choose \"Send to a Worker\", then fwdtoai.");
  say(`\nThen forward one email to your new address and run: npx fwdtoai check --repo ${repo}`);
}

async function check() {
  const login = await tools();
  const repo = fullName(o.repo ?? "fwdtoai-memory", login);
  const seen = await run("gh", ["repo", "view", repo, "--json", "isPrivate"]);
  if (seen.code !== 0) stop(`${repo} does not exist. Run: npx fwdtoai`);
  say(`${JSON.parse(seen.stdout || "{}").isPrivate === true ? "OK " : "BAD"}  ${repo} is ${JSON.parse(seen.stdout || "{}").isPrivate === true ? "private" : "public. Make it private"}`);
  const inbox = await run("gh", ["api", `repos/${repo}/contents/inbox`, "--jq", ".[].name"]);
  if (inbox.code !== 0 || !inbox.stdout) {
    say("...  No email has arrived yet. Forward one from an address you listed, wait a minute and check again.");
    return say("     Still nothing? Open your Worker in Cloudflare and look at Logs. The reason is there.");
  }
  say(`OK   Emails are arriving. Addresses in use: ${inbox.stdout.split("\n").join(", ")}`);
  const last = await run("gh", ["api", `repos/${repo}/commits?per_page=1`, "--jq", ".[0].commit.committer.date"]);
  if (last.code === 0 && last.stdout) say(`OK   Last saved: ${last.stdout}`);
  say(`\nAsk your AI about them: gh repo clone ${repo} && cd ${repo.split("/")[1]} && claude`);
}

async function update() {
  const dir = path.resolve(o.dir ?? "fwdtoai");
  if (!fs.existsSync(path.join(dir, "wrangler.jsonc"))) stop(`The FwdToAI code is not in ${dir}. Say where it is with --dir`);
  await must("Getting the newest code", "git", ["-C", dir, "pull", "--ff-only"], { show: true });
  await must("Installing", "npm", ["ci"], { cwd: dir, show: true });
  if (!await agree("Install the new version in your Cloudflare account?")) stop("Nothing was installed");
  await must("Installing the Worker", "npx", ["wrangler", "deploy"], { cwd: dir, show: true });
  say("\nUpdated. Your settings stay as they are.");
}

if (o.version) say(VERSION);
else if (o.help || command === "help") say(HELP);
else if (command === "prompt") say(fs.readFileSync(fileURLToPath(new URL("./prompt.txt", import.meta.url)), "utf8").trimEnd());
else if (command === "setup") await setup();
else if (command === "check") await check();
else if (command === "update") await update();
else { console.error(`Unknown command: ${command}\n\n${HELP}`); process.exit(2); }
