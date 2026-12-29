import { AGENTS_MD } from "./agents-md.js";
import { isGenuine } from "./sender.js";
import { parseEmail, slug, toFiles } from "./message.js";

// This Worker only receives email. It has no web address, cannot send email,
// and talks to two places: the GitHub API and DNS (to check who sent an email).
const GITHUB_API = "https://api.github.com/graphql";
const STRONG_KEY = 8;
const MAX_EMAIL = 15 * 1024 * 1024;
// Gmail sends its "confirm forwarding" code from here.
const ALWAYS_ALLOWED = "forwarding-noreply@google.com";

export default {
  async email(message, env) {
    // The sender always gets the same answer, so nobody can test which keys
    // or senders are valid. The real reason is only in your own Worker logs.
    const refuse = (reason) => {
      console.warn(`Refused: ${reason}`);
      message.setReject("Message not accepted");
    };

    const problem = settingsProblem(env);
    if (problem) return refuse(`setup problem. ${problem}`);
    const key = keyOf(env);
    const mailbox = mailboxFrom(message.to, key);
    if (!mailbox) return refuse("the address does not end with your key");
    if (message.rawSize > MAX_EMAIL) return refuse("the email is larger than 15 MB");

    let mail, raw;
    try {
      raw = await new Response(message.raw).arrayBuffer();
      mail = await parseEmail(raw);
    } catch {
      return refuse("the email is broken and could not be read");
    }
    // Two From lines are a known trick to fake a sender.
    const oneSender = mail.headers.filter((h) => h.key === "from").length === 1;
    if (!oneSender || !isAllowed(mail.from?.address, env.ALLOWED_SENDERS)) {
      return refuse("the sender is not in ALLOWED_SENDERS");
    }

    // With no secret key in the address, anyone could fake your sender address.
    // So the email must carry a valid signature from the sender's own provider.
    const mustProve = key.length < STRONG_KEY;
    if (mustProve && !(await isGenuine(raw, mail.from.address).catch(() => false))) {
      return refuse("could not prove who sent this email (no valid DKIM signature from the sender's domain)");
    }

    try {
      await commit(env, await toFiles(mail, { mailbox, key, verified: mustProve }), `Save email to ${mailbox}`);
    } catch (err) {
      return refuse(`could not save to GitHub. ${err.message}`); // the sender gets a bounce, so nothing is lost silently
    }
  },
};

// Unsafe or missing settings stop everything. Never mentions a secret value.
export function settingsProblem(env) {
  for (const name of ["GITHUB_REPO", "GITHUB_TOKEN", "ALLOWED_SENDERS"]) {
    if (!env[name]?.trim()) return `${name} is missing`;
  }
  if (!/^[\w-]+\/[\w.-]+$/.test(env.GITHUB_REPO)) return "GITHUB_REPO must look like name/repo";
  if (!env.GITHUB_TOKEN.startsWith("github_pat_")) return "GITHUB_TOKEN must be a fine-grained token (it starts with github_pat_). Other tokens can open all your repos";
  const key = keyOf(env);
  if (!/^[a-z0-9]{0,40}$/i.test(key)) return "ADDRESS_KEY can only have letters and numbers, up to 40";
  const senders = allowList(env.ALLOWED_SENDERS);
  if (senders.includes("*") && key.length < STRONG_KEY) return "ALLOWED_SENDERS cannot be * unless ADDRESS_KEY has 8 or more characters. List your own email addresses instead";
  if (!senders.every((s) => s === "*" || /^[^\s@*]+@[^\s@*]+\.[^\s@*]+$/.test(s))) return "ALLOWED_SENDERS must be full email addresses, separated by commas";
  return "";
}

// The key is optional. "none" also means no key, for setup forms that need a value.
const keyOf = (env) => { const key = (env.ADDRESS_KEY ?? "").trim(); return /^none$/i.test(key) ? "" : key; };

// No key: hg@example.com -> "hg". With key k7x2m9ab: hg-k7x2m9ab@example.com -> "hg".
export function mailboxFrom(to = "", key = "") {
  const local = to.toLowerCase().split("@")[0];
  if (!key) return slug(local);
  const suffix = `-${key.toLowerCase()}`;
  return local.endsWith(suffix) ? slug(local.slice(0, -suffix.length)) : "";
}

const allowList = (list = "") => list.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);

export function isAllowed(from = "", list = "") {
  const allowed = allowList(list);
  const sender = from.toLowerCase();
  return allowed.includes("*") || sender === ALWAYS_ALLOWED || allowed.includes(sender);
}

async function getHead(env) {
  const [owner, name] = env.GITHUB_REPO.split("/");
  const { repository } = await github(env,
    `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){
      isPrivate defaultBranchRef{name target{oid}} guide:object(expression:"HEAD:AGENTS.md"){id}}}`, { owner, name });
  if (!repository) throw new Error("The token cannot see the repo");
  if (repository.isPrivate !== true) throw Object.assign(new Error("The repo is public. Make it private first"), { final: true });
  if (!repository.defaultBranchRef) throw new Error("The repo is empty. Add a README");
  return { branch: repository.defaultBranchRef, hasGuide: Boolean(repository.guide) };
}

// One commit per email. Retries when two emails arrive at the same moment.
async function commit(env, files, headline) {
  // Last line of defence: an email can never write outside the inbox folder.
  if (!files.every((f) => /^inbox\/[^/]+\/\d{4}-\d{2}\/[^/]+(\/[^/]+)?$/.test(f.path))) throw new Error("Unsafe file path");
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
          // No text from the email here: "Fixes name/repo#1" in a commit message can close issues.
          message: { headline },
          fileChanges: { additions },
        } });
      return;
    } catch (err) {
      if (err.final || attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 400 * attempt + Math.random() * 400));
    }
  }
}

async function github(env, query, variables) {
  const res = await fetch(GITHUB_API, {
    method: "POST",
    redirect: "manual", // never carry the token to another address
    signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, "user-agent": "fwdtoai" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw Object.assign(new Error(`GitHub answered ${res.status}`), { final: res.status === 401 });
  const { data, errors } = await res.json();
  if (errors) throw new Error(`GitHub: ${String(errors[0]?.message).slice(0, 200)}`);
  return data;
}
