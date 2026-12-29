import { AGENTS_MD } from "./agents-md.js";
import { oneLine } from "./markdown.js";
import { parseEmail, slug, toFiles } from "./message.js";

// Gmail sends its "confirm forwarding" code from here.
const ALWAYS_ALLOWED = "forwarding-noreply@google.com";

let check; // cached, so the page cannot be used to flood GitHub

export default {
  async email(message, env) {
    const mailbox = mailboxFrom(message.to, env.ADDRESS_KEY);
    if (!mailbox) return message.setReject("Unknown address");
    const mail = await parseEmail(await new Response(message.raw).arrayBuffer());
    // Two From lines are a known trick to fake a sender.
    const oneSender = mail.headers.filter((h) => h.key === "from").length === 1;
    if (!oneSender || !isAllowed(mail.from?.address, env.ALLOWED_SENDERS)) {
      return message.setReject("Sender not allowed");
    }
    // If this throws, Cloudflare reports a failure to the sending server.
    const files = await toFiles(mail, { mailbox, key: env.ADDRESS_KEY });
    await commit(env, files, `${mailbox}: ${oneLine(mail.subject) || "(no subject)"}`);
  },

  // Open the Worker's URL in a browser to check the setup.
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/") return new Response("Not found", { status: 404 });
    if (!check || Date.now() - check.at > 30_000) check = { at: Date.now(), lines: checkSetup(env) };
    return new Response(`FwdToAI setup check\n\n${(await check.lines).join("\n")}\n`);
  },
};

export async function checkSetup(env) {
  const lines = ["GITHUB_REPO", "GITHUB_TOKEN", "ALLOWED_SENDERS", "ADDRESS_KEY"]
    .map((name) => `${env[name] ? "OK     " : "MISSING"}  ${name}`);
  if (!/^[a-z0-9]+$/i.test(env.ADDRESS_KEY ?? "")) lines.push("FIX      ADDRESS_KEY must be letters and numbers only");
  else if (env.ADDRESS_KEY.length < 8) lines.push("FIX      ADDRESS_KEY is too short. Use at least 8 characters");
  try {
    await getHead(env);
    lines.push("OK       GitHub repo found", "", "Next: send your email address to this Worker in Cloudflare Email Routing, then forward a test email.");
  } catch {
    lines.push("FIX      Cannot open the GitHub repo. Check its name, that it has a README, and that the token can access it.");
  }
  return lines;
}

// work-k7x2m9@in.example.com -> "work", if the key is k7x2m9.
export function mailboxFrom(to = "", key = "") {
  const local = to.toLowerCase().split("@")[0];
  const suffix = `-${key.toLowerCase()}`;
  return key && local.endsWith(suffix) ? slug(local.slice(0, -suffix.length)) : "";
}

export function isAllowed(from = "", list = "") {
  const allowed = list.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  const sender = from.toLowerCase();
  return allowed.includes("*") || sender === ALWAYS_ALLOWED || allowed.includes(sender);
}

async function getHead(env) {
  const [owner, name] = (env.GITHUB_REPO ?? "").split("/");
  const { repository } = await github(env,
    `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){
      defaultBranchRef{name target{oid}} guide:object(expression:"HEAD:AGENTS.md"){id}}}`, { owner, name });
  if (!repository?.defaultBranchRef) throw new Error("Repo is empty or the token cannot see it");
  return { branch: repository.defaultBranchRef, hasGuide: Boolean(repository.guide) };
}

// One commit per email. Retries when two emails arrive at the same moment.
async function commit(env, files, headline) {
  for (let attempt = 1; ; attempt++) {
    try {
      const { branch, hasGuide } = await getHead(env);
      // The first email also adds a short guide that tells AI agents how to use the repo.
      const additions = hasGuide ? files : [
        { path: "AGENTS.md", contents: Buffer.from(AGENTS_MD).toString("base64") },
        { path: "CLAUDE.md", contents: Buffer.from("@AGENTS.md\n").toString("base64") },
        ...files,
      ];
      await github(env,
        `mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}`,
        { input: {
          branch: { repositoryNameWithOwner: env.GITHUB_REPO, branchName: branch.name },
          expectedHeadOid: branch.target.oid,
          message: { headline: headline.replace(/\s+/g, " ").slice(0, 72) },
          fileChanges: { additions },
        } });
      return;
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 400 * attempt + Math.random() * 400));
    }
  }
}

async function github(env, query, variables) {
  const res = await fetch(env.GITHUB_API || "https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, "user-agent": "fwdtoai" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const { data, errors } = await res.json();
  if (errors) throw new Error(`GitHub: ${errors[0].message}`);
  return data;
}
