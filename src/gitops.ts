import { spawnSync } from "node:child_process";
import path from "node:path";
import { resolveProjectPath } from "./story.js";

export interface GitStatus {
  project_id: string;
  path: string;
  branch: string;
  clean: boolean;
  ahead: number;
  behind: number;
  staging_exists: boolean;
  staging_synced: boolean | null;
  porcelain: string[];
}

function git(cwd: string, args: string[]): {
  ok: boolean;
  stdout: string;
  stderr: string;
  status: number | null;
} {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  return {
    ok: (result.status ?? 1) === 0,
    stdout: (result.stdout ?? "").trim(),
    stderr: (result.stderr ?? "").trim(),
    status: result.status,
  };
}

export function inspectGit(
  projectId: string,
  opts: { home?: string } = {},
): GitStatus {
  const root = resolveProjectPath(projectId, opts);
  const branch = git(root, ["branch", "--show-current"]).stdout || "HEAD";
  const porcelain = git(root, ["status", "--porcelain"])
    .stdout.split("\n")
    .filter(Boolean);
  git(root, ["fetch", "origin", "--prune"]);
  const stagingRef = git(root, ["rev-parse", "--verify", "origin/staging"]);
  const staging_exists = stagingRef.ok;
  let staging_synced: boolean | null = null;
  if (staging_exists) {
    const local = git(root, ["rev-parse", "--verify", "staging"]);
    staging_synced = local.ok ? local.stdout === stagingRef.stdout : false;
  }
  const counts = git(root, [
    "rev-list",
    "--left-right",
    "--count",
    `origin/${branch}...HEAD`,
  ]);
  let ahead = 0;
  let behind = 0;
  if (counts.ok) {
    const [behindStr, aheadStr] = counts.stdout.split(/\s+/);
    behind = Number(behindStr || 0);
    ahead = Number(aheadStr || 0);
  }
  return {
    project_id: projectId,
    path: root,
    branch,
    clean: porcelain.length === 0,
    ahead,
    behind,
    staging_exists,
    staging_synced,
    porcelain,
  };
}

/** Create feature branch from origin/staging. Never force, never merge. */
export function createFeatureBranch(
  projectId: string,
  branchName: string,
  opts: { home?: string; worktreePath?: string } = {},
): {
  branch: string;
  base: string;
  worktree?: string;
  head: string;
} {
  if (!/^(feature|fix|chore|research)\//.test(branchName)) {
    throw new Error(
      "branch must start with feature/, fix/, chore/, or research/",
    );
  }
  const root = resolveProjectPath(projectId, opts);
  const status = inspectGit(projectId, opts);
  if (!status.clean && !opts.worktreePath) {
    throw new Error("working tree not clean; commit/stash or use a worktree path");
  }
  const fetch = git(root, ["fetch", "origin", "--prune"]);
  if (!fetch.ok) throw new Error(`git fetch failed: ${fetch.stderr}`);
  const base = git(root, ["rev-parse", "--verify", "origin/staging"]);
  if (!base.ok) throw new Error("origin/staging missing; cannot base feature branch");

  if (opts.worktreePath) {
    const abs = path.resolve(opts.worktreePath);
    const add = git(root, [
      "worktree",
      "add",
      "-b",
      branchName,
      abs,
      "origin/staging",
    ]);
    if (!add.ok) throw new Error(`worktree add failed: ${add.stderr || add.stdout}`);
    const head = git(abs, ["rev-parse", "HEAD"]).stdout;
    return { branch: branchName, base: base.stdout, worktree: abs, head };
  }

  const create = git(root, ["checkout", "-b", branchName, "origin/staging"]);
  if (!create.ok) throw new Error(`checkout failed: ${create.stderr || create.stdout}`);
  const head = git(root, ["rev-parse", "HEAD"]).stdout;
  return { branch: branchName, base: base.stdout, head };
}
