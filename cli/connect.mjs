// Connects the AI apps on this computer to your emails, through the read-only MCP server fwdtoai-mcp.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { agree, choose, done, dim, mac, mode, note, reason, run, say, stop, warn, which, windows, working } from "./ui.mjs";

const PACKAGE = "fwdtoai-mcp@latest";
const home = os.homedir();

// Apps opened from the Dock or Start menu do not know where Node.js is ("spawn npx ENOENT"). So the full path
// of npx is written down, with the folders that npx, git and gh need.
export function serverFor(folder) {
  if (windows) return { command: "cmd", args: ["/c", "npx", "-y", PACKAGE, folder] };
  const npx = which("npx") || path.join(path.dirname(process.execPath), "npx");
  const dirs = [npx, which("node") || process.execPath, which("git"), which("gh")].filter(Boolean).map((f) => path.dirname(f));
  return { command: npx, args: ["-y", PACKAGE, folder], env: { PATH: [...new Set([...dirs, "/usr/local/bin", "/usr/bin", "/bin"])].join(":") } };
}

const desktopFile = () => mac ? path.join(home, "Library/Application Support/Claude/claude_desktop_config.json")
  : windows ? path.join(process.env.APPDATA ?? path.join(home, "AppData/Roaming"), "Claude", "claude_desktop_config.json")
    : path.join(home, ".config/Claude/claude_desktop_config.json");

// Adds one entry to an app's settings file. Everything else in the file stays, and a copy is kept next to it.
export function addToFile(file, server) {
  let config = {}, before = "";
  if (fs.existsSync(file)) {
    before = fs.readFileSync(file, "utf8");
    try { config = before.trim() ? JSON.parse(before.replace(/^\uFEFF/, "")) : {}; } catch { throw new Error(`${file} has a mistake in it, so it was left alone. Fix it, or add the entry yourself`); }
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error(`${file} is not a settings file this command knows, so it was left alone`);
  }
  config.mcpServers = { ...config.mcpServers, fwdtoai: server };
  const after = `${JSON.stringify(config, null, 2)}\n`;
  if (after === before) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (before) fs.copyFileSync(file, `${file}.before-fwdtoai`);
  fs.writeFileSync(file, after);
}

const flags = (server) => Object.entries(server.env ?? {}).flatMap(([k, v]) => ["--env", `${k}=${v}`]);
async function byCommand(program, remove, add) {
  if (remove) await run(program, remove); // replaces an older entry. It fails when there is none, which is fine
  const result = await run(program, add);
  if (result.code !== 0) throw new Error(reason(result) || `${program} refused`);
}
const APPS = [
  { name: "Claude Code", here: () => which("claude"), after: "Start a new Claude Code session",
    add: (s) => byCommand("claude", ["mcp", "remove", "--scope", "user", "fwdtoai"], ["mcp", "add", "--scope", "user", "fwdtoai", ...flags(s), "--", s.command, ...s.args]) },
  { name: "Claude Desktop", here: () => fs.existsSync(path.dirname(desktopFile())), after: `Quit Claude completely (${mac ? "Cmd+Q" : "not only the window"}) and open it again`,
    add: (s) => addToFile(desktopFile(), s) },
  { name: "Cursor", here: () => fs.existsSync(path.join(home, ".cursor")), after: "Restart Cursor", add: (s) => addToFile(path.join(home, ".cursor", "mcp.json"), s) },
  { name: "Codex", here: () => which("codex"), after: "Start a new Codex session",
    add: (s) => byCommand("codex", ["mcp", "remove", "fwdtoai"], ["mcp", "add", "fwdtoai", ...flags(s), "--", s.command, ...s.args]) },
  { name: "VS Code", here: () => which("code"), after: "Restart VS Code", add: (s) => byCommand("code", null, ["--add-mcp", JSON.stringify({ name: "fwdtoai", ...s })]) },
];

// Starts the server the way an app opened from the Dock does, and asks it for the newest email.
export function tryServer(server, wait = 90_000) {
  return new Promise((resolve) => {
    const child = spawn(server.command, server.args, { windowsHide: true, stdio: "pipe",
      env: windows ? process.env : { HOME: home, ...(process.env.HTTPS_PROXY ? { HTTPS_PROXY: process.env.HTTPS_PROXY } : {}), ...server.env } });
    let errors = "";
    const finish = (result) => { clearTimeout(timer); child.kill(); resolve(result); };
    const timer = setTimeout(() => finish({ problem: "it did not answer in time" }), wait);
    child.stderr.on("data", (d) => { errors += d; });
    child.stdin.on("error", () => {});
    child.on("error", (err) => finish({ problem: err.message }));
    child.on("exit", () => finish({ problem: reason({ stderr: errors }) || "it stopped" }));
    const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    readline.createInterface({ input: child.stdout }).on("line", (text) => {
      let answer; try { answer = JSON.parse(text); } catch { return; }
      if (answer.id === 1) { send({ method: "notifications/initialized" }); send({ id: 2, method: "tools/call", params: { name: "list_recent_emails", arguments: { limit: 1 } } }); }
      if (answer.id === 2) {
        const said = answer.result?.content?.[0]?.text ?? "";
        finish(answer.result?.isError || !answer.result ? { problem: said.split("\n")[0] || "no answer" } : { found: Number(said.match(/^\d+/)?.[0] ?? 0), warning: said.match(/Could not fetch new emails[^\n]*/)?.[0] });
      }
    });
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "fwdtoai", version: "1" } } });
  });
}

// A copy of the memory repo on this computer, which can fetch new emails without asking for a password.
export async function localCopy(repo, given) {
  const folder = path.resolve((given || path.join(home, repo.split("/")[1])).replace(/^~(?=$|[\\/])/, home));
  if (fs.existsSync(folder) && fs.readdirSync(folder).length) {
    const origin = await run("git", ["-C", folder, "remote", "get-url", "origin"]);
    if (!origin.stdout.replace(/\.git$/, "").toLowerCase().endsWith(repo.toLowerCase())) stop(`${folder} exists, but it is not a copy of ${repo}. Choose another folder: npx fwdtoai@latest connect ~/my-emails`);
  } else {
    const cloned = await working(`Copying ${repo} to ${folder}`, run("gh", ["repo", "clone", repo, folder]));
    if (cloned.code !== 0) stop(`Could not copy ${repo} to this computer. ${reason(cloned)}`);
  }
  const url = (await run("git", ["-C", folder, "remote", "get-url", "origin"])).stdout;
  const gh = which("gh");
  if (url.startsWith("https://github.com/") && gh) await run("git", ["-C", folder, "config", "credential.https://github.com.helper", `!${gh.includes(" ") ? `"${gh}"` : gh} auth git-credential`]);
  done(`Your emails are in ${folder}`);
  return folder;
}

export async function connect(repo, given) {
  const folder = await localCopy(repo, given);
  const server = serverFor(folder);
  const works = await working("Testing the connection", tryServer(server));
  if (works.problem) stop(`The MCP server did not start: ${works.problem}`);
  if (works.warning) warn(works.warning);
  done(works.found ? `The connection works. ${works.found} email${works.found === 1 ? "" : "s"} can be read` : "The connection works. No email is saved yet");

  const apps = APPS.filter((app) => app.here());
  let picked = apps;
  if (apps.length && mode.interactive) {
    note(`Found on this computer: ${apps.map((a) => a.name).join(", ")}`);
    if (apps.length > 1) {
      picked = await choose("Which one should read your emails?", [{ label: "All of them", value: apps }, ...apps.map((app) => ({ label: app.name, value: [app] })), { label: "None now", value: [] }]);
    } else if (!await agree(`Let ${apps[0].name} read them?`)) picked = [];
  }
  const connected = [];
  for (const app of picked) {
    try { await app.add(server); connected.push(app); done(`${app.name} is connected. ${app.after}.`); } catch (err) { warn(`${app.name}: ${err.message}`); }
  }
  if (!connected.length || connected.length < picked.length) {
    note("Any MCP app can use this entry:");
    say(dim(JSON.stringify({ mcpServers: { fwdtoai: server } }, null, 2).replace(/^/gm, "   ")));
  }
  if (connected.length) note(`Then ask: ${dim("\"What are my newest emails in FwdToAI?\"")}`);
}
