import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { DEFAULT_BRANCH_MODEL } from "./defaults.js";
import { resolveProjectPath } from "./story.js";
import type { BranchModel } from "./types.js";

export type DestructiveGitAction =
  | "push"
  | "merge"
  | "deploy"
  | "force_push"
  | "reset_hard";

export interface PromotionPolicy {
  schema_version: string;
  branch_model: BranchModel;
  auto_push: false;
  auto_merge: false;
  default_pr_target: string;
  allowed_pr_targets: string[];
  require_human_approval: DestructiveGitAction[];
  promotion_path: Array<{ from: string; to: string; automated: false }>;
  notes: string[];
}

const DEFAULT_REQUIRE: DestructiveGitAction[] = [
  "push",
  "merge",
  "deploy",
  "force_push",
  "reset_hard",
];

function loadProjectYaml(
  projectId: string,
  opts: { home?: string } = {},
): Record<string, unknown> {
  const root = resolveProjectPath(projectId, opts);
  const candidates = [".harness/project.yml", "project.yml"];
  for (const rel of candidates) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) continue;
    return YAML.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  }
  return {};
}

function mergeBranchModel(raw: unknown): BranchModel {
  const partial = (raw ?? {}) as Partial<BranchModel>;
  return {
    production: partial.production ?? DEFAULT_BRANCH_MODEL.production,
    staging: partial.staging ?? DEFAULT_BRANCH_MODEL.staging,
    development: partial.development ?? DEFAULT_BRANCH_MODEL.development,
    feature_base: partial.feature_base ?? DEFAULT_BRANCH_MODEL.feature_base,
    feature_branch_prefix:
      partial.feature_branch_prefix ?? DEFAULT_BRANCH_MODEL.feature_branch_prefix,
    bugfix_branch_prefix:
      partial.bugfix_branch_prefix ?? DEFAULT_BRANCH_MODEL.bugfix_branch_prefix,
  };
}

/** Read configurable destinations; never enables auto push/merge. */
export function getPromotionPolicy(
  projectId: string,
  opts: { home?: string } = {},
): PromotionPolicy {
  const config = loadProjectYaml(projectId, opts);
  const branch_model = mergeBranchModel(config.branch_model);
  const raw = (config.promotion_policy ?? {}) as {
    default_pr_target?: string;
    allowed_pr_targets?: string[];
    notes?: string[];
    require_human_approval?: DestructiveGitAction[];
  };

  const default_pr_target = raw.default_pr_target ?? branch_model.staging;
  const allowed = raw.allowed_pr_targets?.length
    ? raw.allowed_pr_targets
    : [branch_model.staging, branch_model.development];
  if (!allowed.includes(default_pr_target)) {
    allowed.push(default_pr_target);
  }

  return {
    schema_version: "1.0",
    branch_model,
    auto_push: false,
    auto_merge: false,
    default_pr_target,
    allowed_pr_targets: allowed,
    require_human_approval: raw.require_human_approval?.length
      ? raw.require_human_approval
      : [...DEFAULT_REQUIRE],
    promotion_path: [
      {
        from: `${branch_model.feature_branch_prefix}*`,
        to: branch_model.staging,
        automated: false,
      },
      {
        from: branch_model.staging,
        to: branch_model.production,
        automated: false,
      },
      {
        from: `${branch_model.feature_branch_prefix}*`,
        to: branch_model.development,
        automated: false,
      },
    ],
    notes: raw.notes?.length
      ? raw.notes
      : [
          "Feature branches base on origin/staging only.",
          "PR targets are configurable; merge/push/deploy stay human-gated.",
          "Harness never auto-merges or auto-pushes.",
        ],
  };
}

export function assertHumanApproval(
  action: DestructiveGitAction,
  opts: { humanApproved?: boolean; policy?: PromotionPolicy } = {},
): void {
  const required = opts.policy?.require_human_approval ?? DEFAULT_REQUIRE;
  if (!required.includes(action)) return;
  if (opts.humanApproved === true) return;
  throw new Error(
    `${action} requires explicit human approval; harness will not perform it automatically`,
  );
}

export function assertPrTargetAllowed(
  target: string,
  policy: PromotionPolicy,
): void {
  if (policy.allowed_pr_targets.includes(target)) return;
  throw new Error(
    `PR target "${target}" not allowed; allowed: ${policy.allowed_pr_targets.join(", ")}`,
  );
}
