// Questions, progress lines and running other programs. Nothing here talks to the network.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";

export const windows = process.platform === "win32";
export const mac = process.platform === "darwin";
const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY);
export const mode = { interactive: terminal, terminal };

const paint = (code) => (text) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${code}m${text}\x1b[0m` : text);
export const bold = paint(1), dim = paint(2), green = paint(32), yellow = paint(33), red = paint(31);
export const say = (text = "") => console.log(text);
export const done = (text) => say(`   ${green("✓")} ${text}`);
export const note = (text) => say(`   ${text}`);
export const warn = (text) => say(`   ${yellow("!")} ${text}`);
export const step = (text) => say(`\n${bold(text)}`);

export class Stop extends Error {}
export const stop = (text) => { throw new Stop(text); };
export function bye() {
  if (process.stdout.isTTY) process.stdout.write("\x1b[?25h");
  say(`\n\nStopped. Nothing is lost: run ${bold("npx fwdtoai@latest")} again and it carries on from here.`);
  process.exit(130);
}

// The keyboard is opened for one answer and released again, so wrangler gets every key when you paste the token.
function line(text) {
  return new Promise((resolve) => {
    const keys = readline.createInterface({ input: process.stdin, output: process.stdout });
    let answered = false;
    keys.on("SIGINT", bye);
    keys.on("close", () => { if (!answered) bye(); });
    keys.question(text, (answer) => { answered = true; keys.close(); resolve(answer.trim()); });
  });
}

// Asks until the answer is usable. `check` returns { value } or { problem }.
export async function ask(question, { fallback = "", check = (value) => ({ value }) } = {}) {
  for (;;) {
    const result = check(await line(`   ${question}${fallback ? dim(` [${fallback}]`) : ""}: `) || fallback);
    if (!result.problem) return result.value;
    warn(result.problem);
  }
}
export const agree = (question, yes = true) => ask(`${question} ${dim(yes ? "[Y/n]" : "[y/N]")}`, { check: (text) => {
  if (!text) return { value: yes };
  if (/^(y|yes)$/i.test(text)) return { value: true };
  if (/^(n|no)$/i.test(text)) return { value: false };
  return { problem: "Please type y or n" };
} });
export const enter = (text) => line(`   ${text} `);
export async function choose(question, choices) {
  choices.forEach((choice, i) => note(`${i + 1}. ${choice.label}`));
  return ask(question, { fallback: "1", check: (text) => {
    const picked = choices[Number(text) - 1] ?? choices.find((c) => c.label.toLowerCase().split(" ")[0] === text.toLowerCase());
    return picked ? { value: picked.value } : { problem: `Type a number from 1 to ${choices.length}` };
  } });
}

// Where a program is, without the temporary folders that npx adds to PATH.
export function which(name) {
  const endings = windows ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir || /[\\/]node_modules[\\/]/.test(`${dir}${path.sep}`)) continue;
    for (const ending of endings) {
      const file = path.join(dir, name + ending);
      try { fs.accessSync(file, fs.constants.X_OK); if (fs.statSync(file).isFile()) return file; } catch { /* look further */ }
    }
  }
  return "";
}

// Runs a program without a shell. Windows needs one for .cmd files, so there every argument is quoted and odd ones refused.
export function run(program, args, { input, show = false, cwd, env, timeout } = {}) {
  let file = program, list = args, shell = false;
  if (windows && !path.isAbsolute(program)) file = which(program) || program;
  if (windows && /\.(cmd|bat)$/i.test(file)) {
    if (args.some((a) => /["%\r\n]/.test(a))) return Promise.resolve({ code: 1, stdout: "", stderr: "This command cannot be run for you on Windows" });
    shell = true; file = `"${file}"`; list = args.map((a) => `"${a}"`);
  }
  return new Promise((resolve) => {
    const child = spawn(file, list, { cwd, shell, timeout, windowsHide: true, env: { ...process.env, ...env },
      stdio: [input === undefined ? (show ? "inherit" : "ignore") : "pipe", show ? "inherit" : "pipe", show ? "inherit" : "pipe"] });
    let stdout = "", stderr = "";
    child.stdout?.on("data", (d) => { stdout += d; });
    child.stderr?.on("data", (d) => { stderr += d; });
    child.on("error", (err) => resolve({ code: 127, stdout, stderr: err.message }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() }));
    if (input !== undefined) { child.stdin.on("error", () => {}); child.stdin.end(`${input}\n`); }
  });
}

// Shows what is going on, with the seconds, so a slow step never looks frozen.
export async function working(text, promise) {
  if (!process.stdout.isTTY) { note(`${text} ...`); return promise; }
  const started = Date.now();
  const draw = () => process.stdout.write(`\r\x1b[K   ${dim(`${text} ... ${Math.round((Date.now() - started) / 1000)}s`)}`);
  draw();
  const timer = setInterval(draw, 1000);
  try { return await promise; } finally { clearInterval(timer); process.stdout.write("\r\x1b[K"); }
}

// The line of an error message that says what went wrong.
export function reason({ stderr = "", stdout = "" }) {
  const lines = `${stderr}\n${stdout}`.replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const best = lines.find((l) => /\[ERROR\]|^npm (error|ERR!) (?!code)|^(error|fatal|gh):/i.test(l)) ?? lines.find((l) => !/warn/i.test(l)) ?? "";
  const detail = /Cloudflare API/i.test(best) ? lines.find((l) => /\[code: \d+\]/.test(l)) : ""; // wrangler puts the real reason below
  return (detail || best).replace(/^.*\[ERROR\]\s*/, "").replace(/[.\s]+$/, "").slice(0, 300);
}

export async function openPage(url) {
  if (!mode.interactive || process.env.SSH_CONNECTION) return;
  const [program, ...args] = mac ? ["open", url] : windows ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url];
  await run(program, args, { timeout: 5000 });
}
