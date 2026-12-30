#!/usr/bin/env node
// FwdToAI setup. Creates your private memory repo, installs the Worker in your Cloudflare account, makes your
// address, waits for your first email and connects your AI apps. It uses the tools you are logged in to
// (gh, git, npm, wrangler). It never sees your GitHub token: you paste that into wrangler yourself.
import dns from "node:dns/promises";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { Stop, agree, ask, bold, bye, choose, dim, done, enter, mac, mode, note, openPage, reason, red, run, say, step, stop, warn, which, windows, working } from "./ui.mjs";
import { connect } from "./connect.mjs";

const VERSION = "0.2.0";
const CODE = "https://github.com/grorapid-labs/fwdtoai";
const HELP_PAGE = "https://github.com/grorapid-labs/fwdtoai/tree/main/cli#problems";
const ROUTING_PAGE = "https://dash.cloudflare.com/?to=/:account/:zone/email/routing/routes";
const DOMAIN_PAGE = "https://dash.cloudflare.com/?to=/:account/domains/register";
const HELP = `fwdtoai ${VERSION}. Forward an email. Ask your AI about it later.

  npx fwdtoai@latest            set everything up, step by step
  npx fwdtoai@latest check      check that your setup works
  npx fwdtoai@latest connect    let Claude, Cursor, Codex or VS Code read your emails
  npx fwdtoai@latest update     install the newest FwdToAI
  npx fwdtoai@latest prompt     print a setup prompt to paste into an AI agent

Options, so an AI agent or a script can run it without questions:
  --yes              ask nothing. Uses the options below and the suggested answers
  --senders LIST     the addresses you forward from: you@gmail.com,you@work.com
  --repo NAME        your memory repo. Default: fwdtoai-memory
  --address ADDRESS  your new address, on a spare domain: me@yourdomain.com
  --worker NAME      the Worker's name in Cloudflare. Default: fwdtoai
  --account ID       the Cloudflare account, if you have more than one
  --replace          change the settings of a Worker that already exists
  --dir FOLDER       where the FwdToAI code goes. Default: ~/.fwdtoai/code

Stuck? ${HELP_PAGE}`;

let options;
try {
  const text = { type: "string" }, yes = { type: "boolean" };
  options = parseArgs({ allowPositionals: true, options: { repo: text, senders: text, dir: text, address: text, worker: text, account: text,
    yes, replace: yes, help: { ...yes, short: "h" }, version: { ...yes, short: "v" } } });
} catch (err) { console.error(`${err.message.split(". ")[0]}.\n\n${HELP}`); process.exit(2); }
const { values: o, positionals: [command = "setup", extra] } = options;
if (o.yes) mode.interactive = false;

// What was chosen last time, so check, connect and update need no options. No secrets are kept here.
const home = os.homedir();
const base = path.join(home, ".fwdtoai");
const saved = (() => { try { return JSON.parse(fs.readFileSync(path.join(base, "settings.json"), "utf8")) ?? {}; } catch { return {}; } })();
function remember(values) {
  Object.assign(saved, values);
  fs.mkdirSync(base, { recursive: true });
  fs.writeFileSync(path.join(base, "settings.json"), `${JSON.stringify(saved, null, 2)}\n`, { mode: 0o600 });
}
const usual = path.join(base, "code");
const dir = path.resolve(o.dir ?? saved.dir ?? usual);

const NAME = /^[A-Za-z0-9._-]{1,100}$/;
const EMAIL = /^[^\s@*,;'"`$\\|&<>()]+@[^\s@*,;'"`$\\|&<>()]+\.[a-z0-9-]+$/;
function readSenders(text) {
  const all = [...new Set(text.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  if (!all.length) return { problem: "Type at least one address, such as you@gmail.com" };
  const wrong = all.find((s) => s !== "*" && !EMAIL.test(s));
  return wrong ? { problem: `"${wrong}" is not a full email address. Example: you@gmail.com, you@work.com` } : { value: all.join(",") };
}
const readRepo = (login) => (text) => {
  const parts = text.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "").split("/");
  const [owner, name] = parts.length === 1 ? [login, parts[0]] : parts;
  return parts.length > 2 || !NAME.test(owner ?? "") || !NAME.test(name ?? "") ? { problem: "Use only letters, numbers, dots, dashes and underscores, such as fwdtoai-memory" } : { value: `${owner}/${name}` };
};
const readWorker = (text) => (/^[a-z0-9]([a-z0-9-]{0,52}[a-z0-9])?$/.test(text) ? { value: text } : { problem: "Use small letters, numbers and dashes, such as fwdtoai" });
// An answer given as an option is checked once. A typed answer is asked again until it is right.
const given = (option, value, check) => { const r = check(value); return r.problem ? stop(`${option}: ${r.problem}`) : r.value; };

// Repeats a step until it works. You get the link and as many tries as you need. Without a person, it stops.
async function until(test, { problem, link, fix, wait = "Press Enter when that is done, and I'll look again." }) {
  for (;;) {
    if (await test()) return;
    if (!mode.interactive) stop(`${problem}${link ? ` ${link}` : ""}`);
    warn(problem);
    if (fix && await fix()) continue;
    if (link) { note(`Open this page: ${link}`); await openPage(link); }
    await enter(wait);
  }
}

// 1. The tools
async function installFor(name, brew, winget) {
  const helper = mac && which("brew") ? ["brew", ["install", brew]] : windows && which("winget") ? ["winget", ["install", "--id", winget, "-e"]] : null;
  if (!helper || !await agree(`Install ${name} now with ${helper[0]}?`)) return false;
  await run(helper[0], helper[1], { show: true });
  if (windows && !which(name)) stop("Installed. Close this terminal, open a new one and run npx fwdtoai@latest again, so Windows can find it");
  return Boolean(which(name));
}
async function tools({ git = true } = {}) {
  if (Number(process.versions.node.split(".")[0]) < 22) stop(`FwdToAI needs Node.js 22 or newer. You have ${process.versions.node}. Get it from https://nodejs.org and run this again`);
  if (git) await until(async () => (await run("git", ["--version"])).code === 0, { problem: `git is not installed.${mac ? " If a window opens, choose Install." : ""}`, link: "https://git-scm.com/downloads", fix: () => installFor("git", "git", "Git.Git") });
  await until(async () => (await run("gh", ["--version"])).code === 0, { problem: "gh, the GitHub command line tool, is not installed.", link: "https://cli.github.com", fix: () => installFor("gh", "gh", "GitHub.cli") });
  let login = "";
  await until(async () => { const me = await run("gh", ["api", "user", "--jq", ".login"]); login = me.code === 0 ? me.stdout : ""; return NAME.test(login); }, {
    problem: process.env.GH_TOKEN || process.env.GITHUB_TOKEN ? "GitHub refused the login in GH_TOKEN or GITHUB_TOKEN. Remove that setting from your terminal, then run this again." : `You are not logged in to GitHub.${mode.interactive ? "" : " Run: gh auth login"}`,
    fix: async () => {
      if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN) return false;
      note("GitHub shows a code here and opens your browser. No account yet? You can make one there.");
      return (await run("gh", ["auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web"], { show: true })).code === 0;
    } });
  done(`GitHub: logged in as ${login}`);
  return login;
}

// 2. The code and Cloudflare
const npm = () => {
  const script = path.join(path.dirname(process.env.npm_execpath ?? ""), "npm-cli.js"); // the npm that started us
  return process.env.npm_execpath && fs.existsSync(script) ? [process.execPath, [script]] : ["npm", []];
};
const isCode = () => fs.existsSync(path.join(dir, "wrangler.jsonc"));
async function getCode() {
  if (isCode()) {
    const pulled = await working("Getting the newest FwdToAI", run("git", ["-C", dir, "pull", "--ff-only"]));
    if (pulled.code !== 0) warn(`Could not get the newest version, so I'm using the one in ${dir}.`);
  } else {
    if (dir === usual) fs.rmSync(dir, { recursive: true, force: true }); // half a download from a stopped run
    else if (fs.existsSync(dir) && fs.readdirSync(dir).length) stop(`${dir} has other files in it. Choose an empty folder with --dir`);
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    const cloned = await working("Downloading FwdToAI", run("git", ["clone", "--depth", "1", CODE, dir]));
    if (cloned.code !== 0) stop(`The download failed. ${reason(cloned)}. Check your internet connection and run this again`);
  }
  const [program, first] = npm();
  // Settings of the npx that started us must not leak into this install.
  const env = Object.fromEntries(Object.keys(process.env).filter((k) => /^npm_config_(yes|package|call|global|prefix|local_prefix|omit|production)$/i.test(k)).map((k) => [k, undefined]));
  const installed = await working("Installing. This can take a minute", run(program, [...first, "ci", "--no-audit", "--no-fund"], { cwd: dir, env }));
  if (installed.code !== 0) stop(`npm could not install FwdToAI. ${reason(installed)}\nTry: npm cache verify. Then run this again`);
  remember({ dir });
  done("FwdToAI is downloaded");
}
let account = "";
const wrangler = (args, opts = {}) => run(process.execPath, [path.join(dir, "node_modules", "wrangler", "bin", "wrangler.js"), ...args], { cwd: dir, ...opts,
  env: { WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true", WRANGLER_NO_SKILLS_UPDATE_PROMPTS: "true", ...(account ? { CLOUDFLARE_ACCOUNT_ID: account } : {}) } });

async function logIn() {
  note("Your browser opens so you can log in to Cloudflare and press Allow. No account yet? You can make one there.");
  // Without a browser on this computer (SSH, a container), Cloudflare shows a code to type in on another device.
  const far = Boolean(process.env.SSH_CONNECTION || process.env.CODESPACES);
  if ((await wrangler(["login", ...(far ? ["--device"] : [])], { show: true })).code === 0) return true;
  if (!far && await agree("That did not work. Try again with a code instead?")) return (await wrangler(["login", "--device"], { show: true })).code === 0;
  return false;
}
async function cloudflare() {
  let who = {};
  await until(async () => {
    const answer = await working("Checking your Cloudflare login", wrangler(["whoami", "--json"]));
    try { who = JSON.parse(answer.stdout); } catch { who = {}; }
    return answer.code === 0 && who.loggedIn;
  }, { problem: mode.interactive ? "You are not logged in to Cloudflare." : `You are not logged in to Cloudflare. Run this once, then start again: cd "${dir}" && npx wrangler login`, fix: logIn });
  const accounts = who.accounts ?? [];
  const wanted = o.account ?? process.env.CLOUDFLARE_ACCOUNT_ID ?? saved.account;
  let mine = accounts.find((a) => a.id === wanted) ?? (accounts.length === 1 ? accounts[0] : null);
  if (o.account && mine?.id !== o.account) stop(`Your Cloudflare login has no account with the ID ${o.account}`);
  if (!accounts.length) stop("Your Cloudflare login has no account. Open https://dash.cloudflare.com and finish creating it");
  if (!mine) {
    if (!mode.interactive) stop(`You have more than one Cloudflare account. Choose one with --account: ${accounts.map((a) => `${a.id} (${a.name})`).join(", ")}`);
    mine = await choose("Which Cloudflare account?", accounts.map((a) => ({ label: a.name, value: a })));
  }
  account = mine.id;
  done(`Cloudflare: ${mine.name}`);
}
// The names of the saved settings of a Worker, or null if there is no such Worker.
async function settingsOf(worker) {
  const list = await working("Looking for an existing setup", wrangler(["secret", "list", "--name", worker, "--format", "json"]));
  if (list.code === 0) { try { return JSON.parse(list.stdout).map((s) => s.name); } catch { return []; } }
  if (/not found|10007|10090/i.test(list.stderr + list.stdout)) return null;
  return stop(`Cloudflare did not answer as expected. ${reason(list)}`);
}
async function setting(worker, name, value) {
  const result = await working(`Saving ${name}`, wrangler(["secret", "put", name, "--name", worker], { input: value }));
  if (result.code !== 0) stop(`Could not save ${name} in Cloudflare. ${reason(result)}`);
}

// 3. The memory repo
async function look(repo) {
  const seen = await run("gh", ["repo", "view", repo, "--json", "isPrivate,isEmpty"]);
  if (seen.code === 0) return JSON.parse(seen.stdout || "{}");
  if (/could not resolve|not found|404/i.test(seen.stderr)) return null;
  return stop(`GitHub did not answer. ${reason(seen)}`);
}
async function chooseRepo(login, mustExist) {
  const check = readRepo(login);
  for (let first = true; ; first = false) {
    const fallback = first ? saved.repo?.replace(`${login}/`, "") ?? "fwdtoai-memory" : "";
    const repo = o.repo !== undefined && first ? given("--repo", o.repo, check) : mode.interactive ? await ask(mustExist ? "Which repo does it save your emails to? Type name or owner/name" : "Name for the private repo that will hold your emails", { fallback, check }) : check(fallback).value;
    const seen = await working(`Looking for ${repo}`, look(repo));
    const problem = seen && seen.isPrivate !== true ? `${repo} is public. Your emails must stay private. Choose another name, or make it private on GitHub` : mustExist && !seen ? `There is no repo ${repo} that you can open` : "";
    if (!problem) return { repo, exists: Boolean(seen), empty: Boolean(seen?.isEmpty) };
    if (!mode.interactive) stop(problem);
    warn(problem);
  }
}

// 4. The token. You paste it into wrangler, so this program never sees it.
async function token(worker, repo) {
  const [owner, name] = repo.split("/");
  const page = `https://github.com/settings/personal-access-tokens/new?name=fwdtoai&description=Saves+forwarded+email&target_name=${owner}&expires_in=366&contents=write`;
  const put = `cd "${dir}" && npx wrangler secret put GITHUB_TOKEN --name ${worker}`;
  if (!mode.interactive) return { left: [`Create a GitHub token: ${page}\n     Choose "Only select repositories" and pick ${name}. Then run this in your own terminal and paste it there:\n     ${put}`] };
  note("FwdToAI needs a key that opens this one repo and nothing else. GitHub only lets you make it in the browser:");
  note(`  1. Under "Repository access", choose ${bold("Only select repositories")} and pick ${bold(name)}`);
  note(`  2. Press ${bold("Generate token")} at the bottom, then copy the token`);
  note(dim("  Everything else is filled in. The token works for one year."));
  await enter("Press Enter to open the page.");
  await openPage(page);
  note(dim(`  Did no page open? Use this link: ${page}`));
  for (;;) {
    note("Paste the token below and press Enter. You will only see stars. It goes straight to Cloudflare.");
    if ((await wrangler(["secret", "put", "GITHUB_TOKEN", "--name", worker], { show: true })).code === 0) return { left: [] };
    if (!await agree("The token was not saved. Try again?")) return { left: [`Save your GitHub token: ${put}`] };
  }
}

// 5. The address. A domain that already gets normal email is never touched.
async function mailOf(domain) {
  try {
    const hosts = (await dns.resolveMx(domain)).map((r) => r.exchange.toLowerCase().replace(/\.$/, "")).filter(Boolean);
    return !hosts.length ? "none" : hosts.every((h) => h.endsWith(".mx.cloudflare.net")) ? "routing" : "used";
  } catch (err) { return err.code === "ENODATA" ? "none" : err.code === "ENOTFOUND" ? "offline" : "unknown"; }
}
const usable = (d) => d.mail === "routing" || d.mail === "none";
async function domains() {
  const list = await wrangler(["email", "routing", "list"]);
  if (list.code !== 0) return null;
  return Promise.all([...list.stdout.matchAll(/│\s*([a-z0-9.-]+\.[a-z0-9-]+)\s*│\s*[0-9a-f]{32}\s*│\s*(yes|no)\s*│/gi)].map(async ([, name, on]) => ({ name: name.toLowerCase(), on: on === "yes", mail: await mailOf(name) })));
}
async function rulesOf(domain) {
  const list = await wrangler(["email", "routing", "rules", "list", domain]);
  if (list.code !== 0) return null;
  return list.stdout.split(/^Rule: /m).slice(1).map((text) => ({ to: text.match(/Matchers:.*?to:([^\s,]+)/)?.[1]?.toLowerCase(), action: text.match(/Actions:\s+(.*)/)?.[1]?.trim(), on: /Enabled:\s+true/.test(text) }));
}
const byHand = (worker) => `Choose your address in Cloudflare. Use a spare domain, because a domain that already gets email would lose it.\n     Open ${ROUTING_PAGE}\n     Turn on Email Routing, then Routing rules > Create routing rule > Send to a Worker > ${worker}`;
const readAddress = (list) => (text) => {
  const [name, domain, more] = text.toLowerCase().split("@");
  if (more !== undefined || !/^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/.test(name ?? "") || !domain) return { problem: "Type an address such as me@yourdomain.com" };
  const found = list.find((d) => d.name === domain);
  return !found ? { problem: `${domain} is not in this Cloudflare account` } : !usable(found) ? { problem: `${domain} ${why(found)}` } : { value: { address: `${name}@${domain}`, domain: found } };
};
const why = (d) => ({ used: "already gets normal email, so I won't touch it. Use a spare domain", offline: "is not active on Cloudflare yet. Finish its setup in Cloudflare first", unknown: "could not be checked. Try again in a minute" })[d.mail];

async function address(worker) {
  const manual = { address: "", left: [byHand(worker)] };
  let list = await working("Looking at your domains", domains());
  if (!list && mode.interactive && await agree("Your Cloudflare login is older and may not manage email. Log in again?")) { await logIn(); list = await working("Looking at your domains", domains()); }
  if (!list) { if (o.address) stop("Could not read your domains from Cloudflare. Run npx wrangler login again"); return manual; }
  const free = list.filter(usable);
  if (!mode.interactive && !o.address) return { address: "", left: [`Choose your address. Run this again with --address me@DOMAIN. ${free.length ? `Domains you can use: ${free.map((d) => d.name).join(", ")}` : `There is no spare domain in this Cloudflare account. Add one: ${DOMAIN_PAGE}`}`] };

  for (;;) {
    let picked;
    if (o.address) picked = given("--address", o.address, readAddress(list));
    else {
      for (const d of list.filter((x) => !usable(x))) note(dim(`${d.name} ${why(d)}`));
      if (!free.length) {
        warn("There is no spare domain in this Cloudflare account. FwdToAI needs one, so your normal email keeps working.");
        note(`Buy or add one here: ${DOMAIN_PAGE}`);
        if (!await agree("Look again now?", false)) return manual;
        list = await working("Looking at your domains", domains()) ?? [];
        free.splice(0, free.length, ...list.filter(usable));
        continue;
      }
      const domain = await choose("Which domain?", [...free.map((d) => ({ label: `${d.name} ${dim(d.on ? "(Email Routing is on)" : "(gets no email yet)")}`, value: d })), { label: "Later, I'll do it in Cloudflare", value: null }]);
      if (!domain) return manual;
      picked = await ask(`Your new address, before @${domain.name}`, { fallback: "me", check: (text) => readAddress(list)(text.includes("@") ? text : `${text}@${domain.name}`) });
    }
    const { address: mine, domain } = picked;
    if (!domain.on) {
      if (mode.interactive && !await agree(`Turn on Email Routing for ${domain.name}? It adds the DNS records that let the domain receive email.`)) return manual;
      const on = await working(`Turning on Email Routing for ${domain.name}`, wrangler(["email", "routing", "enable", domain.name]));
      if (on.code !== 0) { warn(`Cloudflare refused: ${reason(on)}`); return manual; }
      domain.on = true;
    }
    const rules = await working("Reading the addresses in use", rulesOf(domain.name));
    if (!rules) return manual;
    const taken = rules.find((r) => r.to === mine);
    if (taken && taken.action === `worker:${worker}` && taken.on) { done(`${mine} already goes to FwdToAI`); return { address: mine, left: [] }; }
    if (taken) {
      const problem = taken.on ? `${mine} is already used for something else (${taken.action}). Choose another one` : `${mine} exists in Cloudflare but is turned off. Turn it on there, or choose another one`;
      if (!mode.interactive) stop(problem);
      warn(problem); continue;
    }
    const made = await working(`Creating ${mine}`, wrangler(["email", "routing", "rules", "create", domain.name, "--name", "FwdToAI", "--match-type", "literal", "--match-field", "to", "--match-value", mine, "--action-type", "worker", "--action-value", worker]));
    if (made.code !== 0) { warn(`Cloudflare refused: ${reason(made)}`); return manual; }
    done(`${mine} now goes to FwdToAI`);
    if (domain.mail === "none") await until(async () => { for (let i = 0; i < 6; i++) { if (await mailOf(domain.name) === "routing") return true; if (i < 5) await working("Waiting for the DNS records", new Promise((r) => setTimeout(r, 5000))); } return !mode.interactive; },
      { problem: `The DNS records of ${domain.name} are not visible yet. This can take a few minutes.`, link: `https://dash.cloudflare.com/?to=/:account/${domain.name}/email/routing/overview`, wait: "If that page asks you to add records, do it. Press Enter to look again." });
    return { address: mine, left: [] };
  }
}

// 6. The first email. The Worker's own log tells us why an email was refused.
const newest = async (repo) => (await run("gh", ["api", `repos/${repo}/commits?per_page=1`, "--jq", ".[0].sha + \" \" + (.[0].commit.message | split(\"\\n\")[0])"])).stdout;
async function firstEmail({ worker, repo, address: to, senders }) {
  const from = senders ? senders.split(",").filter((s) => s !== "*").join(" or ") : "an address you listed";
  const log = { text: "" };
  const tail = spawn(process.execPath, [path.join(dir, "node_modules", "wrangler", "bin", "wrangler.js"), "tail", worker, "--format", "json"], { cwd: dir, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" } });
  tail.stdout.on("data", (d) => { log.text += d; }); tail.on("error", () => {});
  try {
    const before = await newest(repo);
    say(`   Send or forward any email from ${bold(from || "your account")} to ${bold(to)}`);
    await enter("Press Enter when you have sent it.");
    for (;;) {
      const seen = await working("Waiting for your email", (async () => {
        for (let i = 0; i < 45; i++) {
          const now = await newest(repo);
          if (now && now !== before && / Save email to /.test(` ${now}`)) return now;
          const no = log.text.match(/"((?:Refused|Skipped): [^"]+)"/)?.[1];
          if (no) return no;
          await new Promise((r) => setTimeout(r, 4000));
        }
        return "";
      })());
      if (/^(Refused|Skipped)/.test(seen)) {
        warn(`Your email arrived, but it was not saved. ${seen.replace(/^\w+: /, "").replace(/^./, (c) => c.toUpperCase())}`);
        log.text = "";
        if (/GITHUB_TOKEN|GitHub answered 40|cannot see the repo|not accessible/i.test(seen)) { note("The token is the problem. Let's save it again."); await token(worker, repo); }
        else if (/ALLOWED_SENDERS/.test(seen)) { const list = await ask("Which addresses do you forward from? Separate them with commas", { check: readSenders }); await setting(worker, "ALLOWED_SENDERS", list); }
        else if (/DKIM/.test(seen)) note("Send it from Gmail, Outlook or another normal mail account. They sign your email.");
        await enter("Send the email again, then press Enter.");
      } else if (seen) {
        done(seen.endsWith("spam") ? "Your email arrived. It looked suspicious, so it is in the spam folder" : "Your email arrived and is saved in your repo");
        return true;
      } else {
        warn("Nothing has arrived yet. New domains can need a few minutes.");
        if (!await agree("Keep waiting?")) return false;
      }
    }
  } finally { tail.kill(); }
}

async function newerVersion() {
  const [program, first] = npm();
  const latest = (await run(program, [...first, "view", "fwdtoai", "version"], { timeout: 6000 })).stdout;
  const n = (v) => v.split(".").reduce((sum, part) => sum * 1000 + Number(part), 0);
  if (/^\d+\.\d+\.\d+$/.test(latest) && n(latest) > n(VERSION)) stop(`This is an older version (${VERSION}) that npx kept on your computer. Run the newest one: npx fwdtoai@latest`);
}

async function setup() {
  if (!mode.interactive && !o.yes) stop("There is no one here to answer questions. An AI agent or a script can add --yes and --senders you@gmail.com. See --help");
  const listed = o.senders === undefined ? "" : given("--senders", o.senders, readSenders);
  if (o.repo !== undefined) given("--repo", o.repo, readRepo("you"));
  let worker = given("--worker", o.worker ?? saved.worker ?? "fwdtoai", readWorker);
  say(bold("\nFwdToAI setup"));
  say("Forward an email. Ask your AI about it later.\n");
  if (mode.interactive) {
    note("You need a GitHub account, and a Cloudflare account with a spare domain.");
    note(dim("Press Enter to accept an answer in [brackets]. Ctrl+C stops. Run it again to carry on."));
  }

  step("1 of 6  Log in");
  await newerVersion();
  const login = await tools();
  await getCode();
  await cloudflare();

  step("2 of 6  Your choices");
  let names = await settingsOf(worker), change = Boolean(o.replace);
  if (names?.length && !change && saved.worker !== worker) {
    if (mode.interactive) {
      warn(`FwdToAI is already installed in this account, as "${worker}".`);
      const what = await choose("What do you want to do?", [
        { label: "Update it and keep its settings", value: "keep" }, { label: "Change its settings", value: "change" }, { label: "Add a second one, next to it", value: "second" }]);
      change = what === "change";
      while (what === "second" && names) { worker = await ask("Name for the second one", { fallback: "fwdtoai-2", check: readWorker }); names = await settingsOf(worker); if (names) warn(`"${worker}" exists too. Choose another name`); }
    } else note(`"${worker}" already exists, so its settings are kept. Use --replace to change them, or --worker for a second one.`);
  }
  const missing = (name) => change || !names?.includes(name);
  const resumed = saved.worker === worker && saved.repo && o.repo === undefined && !missing("GITHUB_REPO") ? await look(saved.repo) : null;
  const { repo, exists, empty } = resumed?.isPrivate ? { repo: saved.repo, exists: true, empty: resumed.isEmpty } : await chooseRepo(login, !missing("GITHUB_REPO"));
  let senders = listed;
  if (missing("ALLOWED_SENDERS") && !senders) {
    if (!mode.interactive) stop("Give the addresses you forward from: --senders you@gmail.com,you@work.com");
    const mail = (await run("git", ["config", "--global", "user.email"])).stdout.toLowerCase();
    note("Only email from your own accounts is accepted. Which address or addresses do you forward from?");
    senders = await ask("Separate them with commas", { fallback: EMAIL.test(mail) && !/noreply|\.local$/.test(mail) ? mail : "", check: readSenders });
  }
  if (mode.interactive) {
    say();
    note(`I will ${exists ? "use" : "create"} the private repo ${bold(repo)} and ${names ? "update" : "install"} the Worker ${bold(worker)} in your Cloudflare account.`);
    if (!await agree("Go ahead?")) stop("Nothing was changed");
  }

  step("3 of 6  Install");
  if (!exists) {
    const made = await working(`Creating ${repo}`, run("gh", ["repo", "create", repo, "--private", "--add-readme"]));
    if (made.code !== 0) stop(`GitHub could not create ${repo}. ${reason(made)}`);
  } else if (empty) await run("gh", ["api", "-X", "PUT", `repos/${repo}/contents/README.md`, "-f", "message=Add README", "-f", `content=${Buffer.from("# Email memory\n").toString("base64")}`]);
  done(`${repo} is ready and private`);
  const deployed = await working(`Installing the Worker ${worker}`, wrangler(["deploy", "--name", worker]));
  if (deployed.code !== 0) stop(`Cloudflare could not install the Worker. ${reason(deployed)}${/verif/i.test(deployed.stderr) ? "\nVerify your email address in Cloudflare first: https://dash.cloudflare.com/profile" : /subdomain/i.test(deployed.stderr) ? "\nOpen this page once, then run this again: https://dash.cloudflare.com/?to=/:account/workers/onboarding" : ""}`);
  done(`The Worker ${worker} is installed`);
  if (missing("GITHUB_REPO")) await setting(worker, "GITHUB_REPO", repo);
  if (missing("ALLOWED_SENDERS")) { await setting(worker, "ALLOWED_SENDERS", senders); done(`Accepts email from: ${senders}`); }
  remember({ repo, worker, account });

  step("4 of 6  GitHub token");
  const left = [];
  if (!names?.includes("GITHUB_TOKEN") || (change && mode.interactive && !await agree("A token is already saved. Keep it?"))) {
    left.push(...(await token(worker, repo)).left);
    if (!left.length) done("The token is saved");
  } else done("A token is already saved");

  step("5 of 6  Your address");
  const place = await address(worker);
  left.push(...place.left);
  if (place.address) remember({ address: place.address });

  step("6 of 6  Try it");
  let arrived = false;
  if (mode.interactive && !left.length) arrived = await firstEmail({ worker, repo, address: place.address, senders });
  if (left.length) { note("Almost there. These steps are left:"); left.forEach((text, i) => say(`\n  ${i + 1}. ${text}`)); }
  if (mode.interactive && !left.length && await agree("Let your AI apps on this computer read these emails?")) await connect(repo, "");
  say(`\n${bold(left.length ? "When those are done, forward an email and check it:" : arrived ? "All set." : "Setup is done.")}`);
  note(left.length ? "npx fwdtoai@latest check" : `Forward emails to ${place.address} and ask your AI about them.`);
  if (!left.length && !arrived) note("See if an email arrived: npx fwdtoai@latest check");
}

async function knownRepo(login) {
  if (o.repo || saved.repo) return given("--repo", o.repo ?? saved.repo, readRepo(login));
  return mode.interactive ? (await chooseRepo(login, true)).repo : `${login}/fwdtoai-memory`;
}
async function check() {
  const login = await tools({ git: false });
  const repo = await knownRepo(login);
  const seen = await look(repo);
  if (!seen) stop(`There is no repo ${repo}. Set up FwdToAI with npx fwdtoai@latest, or name your repo with --repo`);
  if (seen.isPrivate !== true) stop(`${repo} is public. Everyone can read your emails. Make it private now: https://github.com/${repo}/settings`);
  done(`${repo} is private`);
  remember({ repo });
  const inbox = await run("gh", ["api", `repos/${repo}/contents/inbox`, "--jq", ".[].name"]);
  if (inbox.code !== 0 || !inbox.stdout) {
    warn("No email has arrived yet. Forward one from an address you listed, wait a minute and check again.");
    note("Still nothing? Open your Worker in Cloudflare and look at Logs. The reason is there: https://dash.cloudflare.com/?to=/:account/workers-and-pages");
    return;
  }
  done(`Emails are arriving. Addresses in use: ${inbox.stdout.split("\n").join(", ")}`);
  const last = await run("gh", ["api", `repos/${repo}/commits?path=inbox&per_page=1`, "--jq", ".[0].commit.committer.date"]);
  if (last.code === 0 && last.stdout) done(`Last saved: ${new Date(last.stdout).toLocaleString()}`);
  note(`Let your AI apps read them: ${bold("npx fwdtoai@latest connect")}`);
}
async function update() {
  if (!isCode() && !saved.worker) stop(`FwdToAI was not set up with this command here. Run npx fwdtoai@latest and choose "Update it"`);
  await getCode();
  await cloudflare();
  const worker = given("--worker", o.worker ?? saved.worker ?? "fwdtoai", readWorker);
  if (!await settingsOf(worker)) stop(`There is no Worker named ${worker} in this account. Set it up with npx fwdtoai@latest`);
  const deployed = await working(`Installing the newest version as ${worker}`, wrangler(["deploy", "--name", worker]));
  if (deployed.code !== 0) stop(`Cloudflare could not install the Worker. ${reason(deployed)}`);
  done("Updated. Your settings stay as they are.");
}

process.on("SIGINT", bye);
try {
  if (o.version) say(VERSION);
  else if (o.help || command === "help") say(HELP);
  else if (command === "prompt") say(fs.readFileSync(fileURLToPath(new URL("./prompt.txt", import.meta.url)), "utf8").trimEnd());
  else if (command === "setup") await setup();
  else if (command === "check") await check();
  else if (command === "connect") {
    if (!mode.interactive && !o.yes) stop("This changes the settings of your AI apps. Add --yes to connect all of them without questions");
    const repo = await knownRepo(await tools());
    await connect(repo, extra);
    remember({ repo });
  } else if (command === "update") await update();
  else { console.error(`There is no command "${command}".\n\n${HELP}`); process.exitCode = 2; }
} catch (err) {
  if (!(err instanceof Stop)) console.error(err);
  console.error(`\n${red("Stopped:")} ${err.message}\nHelp: ${HELP_PAGE}`);
  process.exitCode = 1;
}
