import { AGENTS_MD } from "./agents-md.js";
import { SEARCH_TOOL } from "./search-tool.js";
import { addToIndex, forwardedBy, isBlocked, isLoginCode } from "./organize.js";
import { isGenuine } from "./sender.js";
import { parseEmail, slug, toFiles } from "./message.js";

// This Worker only receives email. It has no web address, cannot send email,
// and talks to two places: the GitHub API and DNS (to check who sent an email).
const GITHUB_API = "https://api.github.com/graphql";
const MAX_EMAIL = 15 * 1024 * 1024;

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
    const mailbox = slug((message.to ?? "").split("@")[0]);
    if (!mailbox) return refuse("the address has no name before the @");
    if (message.rawSize > MAX_EMAIL) return refuse("the email is larger than 15 MB");

    let mail, raw;
    try {
      raw = await new Response(message.raw).arrayBuffer();
      mail = await parseEmail(raw);
    } catch {
      return refuse("the email is broken and could not be read");
    }
    const from = mail.from?.address ?? "";
    const listed = allowList(env.ALLOWED_SENDERS);
    const own = listed.filter((s) => s !== "*");
    const open = listed.includes("*");
    if (isBlocked(from, env.BLOCKED_SENDERS)) return refuse("the sender is in BLOCKED_SENDERS");

    // Who may write here:
    // 1. You, from an address in ALLOWED_SENDERS. The signature must prove it is you.
    // 2. Your mail app, forwarding someone else's email from one of those accounts.
    // 3. Google, sending the code that confirms automatic forwarding.
    // 4. Everyone else, only if you added * to ALLOWED_SENDERS. Marked as coming from outside.
    const verified = await isGenuine(raw, mail).catch(() => false);
    const mine = own.includes(from.toLowerCase());
    const sentOnBy = forwardedBy(message.from, mail, own);
    const googleCode = verified && from.toLowerCase() === "forwarding-noreply@google.com";
    if (mine && !verified) return refuse("could not prove that you sent this email (no valid DKIM signature from the sender's domain)");
    const outside = !mine && !googleCode && (!sentOnBy || !own.length);
    if (outside && !open) return refuse("the sender is not in ALLOWED_SENDERS, and none of your accounts forwarded it");
    // Login codes forwarded automatically would stay in the git history for good.
    if (!mine && !googleCode && isLoginCode(mail.subject)) return console.warn("Skipped: it looks like a login code or password reset");

    try {
      const email = await toFiles(mail, { raw, mailbox, mine, verified, sentOnBy, outside, anyone: !own.length, trusted: mine || googleCode });
      await commit(env, email, email.spam ? "Save email to spam" : `Save email to ${mailbox}`);
    } catch (err) {
      return refuse(`could not save to GitHub. ${err.message}`); // the sender gets a bounce, so nothing is lost silently
    }
  },
};

// Unsafe or missing settings stop everything. Never mentions a secret value.
export function settingsProblem(env) {
  for (const name of ["GITHUB_REPO", "GITHUB_TOKEN", "ALLOWED_SENDERS"]) if (!env[name]?.trim()) return `${name} is missing`;
  if (!/^[\w-]+\/[\w.-]+$/.test(env.GITHUB_REPO)) return "GITHUB_REPO must look like name/repo";
  if (!env.GITHUB_TOKEN.startsWith("github_pat_")) return "GITHUB_TOKEN must be a fine-grained token (it starts with github_pat_). Other tokens can open all your repos";
  const senders = allowList(env.ALLOWED_SENDERS);
  if (!senders.length || !senders.every((s) => s === "*" || /^[^\s@*]+@[^\s@*]+\.[^\s@*]+$/.test(s))) return "ALLOWED_SENDERS must be full email addresses, separated by commas";
  return "";
}

const allowList = (list = "") => list.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);

async function getHead(env, indexPath) {
  const [owner, name] = env.GITHUB_REPO.split("/");
  const { repository } = await github(env,
    `query($owner:String!,$name:String!,$index:String!){repository(owner:$owner,name:$name){
      isPrivate defaultBranchRef{name target{oid}} guide:object(expression:"HEAD:AGENTS.md"){oid} tool:object(expression:"HEAD:search.mjs"){oid}
      index:object(expression:$index){... on Blob{text isTruncated}}}}`, { owner, name, index: `HEAD:${indexPath}` });
  if (!repository) throw new Error("The token cannot see the repo");
  if (repository.isPrivate !== true) throw Object.assign(new Error("The repo is public. Make it private first"), { final: true });
  if (!repository.defaultBranchRef) throw new Error("The repo is empty. Add a README");
  return { branch: repository.defaultBranchRef, guide: repository.guide, tool: repository.tool, index: repository.index };
}

// One commit per email. Retries when two emails arrive at the same moment.
async function commit(env, { files, index }, headline) {
  // Last line of defence: an email can never write outside the inbox and spam folders.
  if (!files.every((f) => /^(inbox\/[^/]+|spam)\/\d{4}-\d{2}\/[^/]+(\/[^/]+)?$/.test(f.path))) throw new Error("Unsafe file path");
  for (let attempt = 1; ; attempt++) {
    try {
      const { branch, guide, tool, index: list } = await getHead(env, index?.path ?? "README.md");
      const text = (path, body) => ({ path, contents: Buffer.from(body).toString("base64") });
      const additions = [...files];
      // The guide and the search tool for AI agents are added with the first email,
      // and replaced when a newer version of FwdToAI brings better ones.
      const [guideId, toolId] = await (current ??= Promise.all([blobId(AGENTS_MD), blobId(SEARCH_TOOL)]));
      if (!guide) additions.unshift(text("CLAUDE.md", "@AGENTS.md\n"));
      if (guide?.oid !== guideId) additions.unshift(text("AGENTS.md", AGENTS_MD));
      if (tool?.oid !== toolId) additions.unshift(text("search.mjs", SEARCH_TOOL));
      // A list that has grown too long is left as it is. The emails are still saved.
      if (index && !list?.isTruncated && (list?.text?.length ?? 0) < 400_000) {
        additions.push(text(index.path, addToIndex(list?.text, index)));
      }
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

// The ID that git gives to a file with this text.
let current;
export async function blobId(content) {
  const body = new TextEncoder().encode(content);
  const bytes = new Uint8Array([...new TextEncoder().encode(`blob ${body.length}\0`), ...body]);
  return Buffer.from(await crypto.subtle.digest("SHA-1", bytes)).toString("hex");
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
