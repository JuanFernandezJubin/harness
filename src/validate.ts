import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { writeAtomic } from "./fsutil.js";
import { ensureDir } from "./paths.js";
import { findProject, loadRegistry } from "./registry.js";
import { validateOrThrow } from "./schema.js";
import { attachVerificationReport } from "./story.js";

export type StepStatus = "passed" | "failed" | "blocked" | "not_run" | "skipped";

export interface ValidationStep {
  id: string;
  description: string;
  status: StepStatus;
  command?: string;
  exit_code?: number | null;
  evidence?: string;
}

export interface ValidationResult {
  schema_version: string;
  validation_id: string;
  task_id: string;
  category: string;
  description: string;
  status: StepStatus;
  passes: boolean;
  steps: ValidationStep[];
  environment: {
    commit: string;
    branch: string;
    runtime: string;
  };
  started_at: string;
  finished_at: string;
  report_path: string;
}

interface CheckDef {
  id: string;
  command: string;
  required?: boolean;
}

function loadProjectConfig(projectPath: string, configFile: string): Record<string, unknown> {
  const file = path.join(projectPath, configFile);
  if (!fs.existsSync(file)) throw new Error(`missing project config: ${file}`);
  return YAML.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
}

function resolveChecks(
  config: Record<string, unknown>,
  profileName: string,
): CheckDef[] {
  const validation = (config.validation ?? {}) as {
    profiles?: Record<
      string,
      { extends?: string; checks?: CheckDef[]; additional?: CheckDef[] }
    >;
  };
  const profiles = validation.profiles ?? {};
  const profile = profiles[profileName];
  if (!profile) {
    throw new Error(`unknown validation profile: ${profileName}`);
  }
  const checks: CheckDef[] = [];
  if (profile.extends) {
    checks.push(...resolveChecks(config, profile.extends));
  }
  for (const c of profile.checks ?? []) checks.push(c);
  for (const c of profile.additional ?? []) checks.push(c);
  return checks;
}

function gitInfo(cwd: string): { commit: string; branch: string } {
  const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" });
  const branch = spawnSync("git", ["branch", "--show-current"], {
    cwd,
    encoding: "utf8",
  });
  return {
    commit: commit.status === 0 ? commit.stdout.trim() || "unknown" : "unknown",
    branch: branch.status === 0 ? branch.stdout.trim() || "unknown" : "unknown",
  };
}

function nextValidationId(dir: string): string {
  ensureDir(dir);
  let max = 0;
  for (const file of fs.readdirSync(dir)) {
    const m = /^VAL-(\d+)\.json$/.exec(file);
    if (!m) continue;
    max = Math.max(max, Number(m[1]));
  }
  return `VAL-${String(max + 1).padStart(4, "0")}`;
}

function deriveStatus(steps: ValidationStep[]): { status: StepStatus; passes: boolean } {
  if (!steps.length) return { status: "not_run", passes: false };
  if (steps.some((s) => s.status === "failed")) return { status: "failed", passes: false };
  if (steps.some((s) => s.status === "blocked")) return { status: "blocked", passes: false };
  if (steps.some((s) => s.status === "not_run")) return { status: "not_run", passes: false };
  if (steps.every((s) => s.status === "skipped")) return { status: "skipped", passes: false };
  if (steps.every((s) => s.status === "passed" || s.status === "skipped")) {
    return { status: "passed", passes: true };
  }
  return { status: "failed", passes: false };
}

export function runValidation(
  projectId: string,
  opts: {
    home?: string;
    profile?: string;
    storyId?: string;
    dryRun?: boolean;
  } = {},
): ValidationResult {
  const registry = loadRegistry({ home: opts.home });
  const project = findProject(registry, projectId);
  if (!project) throw new Error(`unknown project id: ${projectId}`);
  const root = path.resolve(project.path);
  const config = loadProjectConfig(root, project.config_file ?? ".harness/project.yml");
  const profileName = opts.profile ?? "default";
  const checks = resolveChecks(config, profileName);

  const outDir = path.join(root, "reports", "validation");
  const validationId = nextValidationId(outDir);
  const started = new Date().toISOString();
  const steps: ValidationStep[] = [];

  for (const check of checks) {
    if (opts.dryRun) {
      steps.push({
        id: check.id,
        description: `Dry-run: ${check.command}`,
        status: "not_run",
        command: check.command,
        exit_code: null,
        evidence: "dry-run: command not executed",
      });
      continue;
    }
    const result = spawnSync(check.command, {
      cwd: root,
      encoding: "utf8",
      shell: true,
      env: process.env,
    });
    const exit = result.status ?? 1;
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    const evidence = output.slice(0, 4000) || `(exit ${exit})`;
    steps.push({
      id: check.id,
      description: check.command,
      status: exit === 0 ? "passed" : "failed",
      command: check.command,
      exit_code: exit,
      evidence,
    });
    if (exit !== 0 && check.required !== false) {
      // continue collecting? Plan: fail required. Stop early to avoid noise.
      break;
    }
  }

  const derived = deriveStatus(steps);
  const finished = new Date().toISOString();
  const reportPath = path.join(outDir, `${validationId}.json`);
  const git = gitInfo(root);
  const result: ValidationResult = {
    schema_version: "1.0",
    validation_id: validationId,
    task_id: opts.storyId ?? projectId,
    category: "project-validation",
    description: `Validation profile '${profileName}' for ${projectId}`,
    status: derived.status,
    passes: derived.passes,
    steps,
    environment: {
      commit: git.commit,
      branch: git.branch,
      runtime: `node ${process.version}`,
    },
    started_at: started,
    finished_at: finished,
    report_path: reportPath,
  };

  validateOrThrow("validation.schema.json", result);
  writeAtomic(reportPath, `${JSON.stringify(result, null, 2)}\n`);

  if (opts.storyId) {
    attachVerificationReport(projectId, opts.storyId, result, { home: opts.home });
  }

  return result;
}
