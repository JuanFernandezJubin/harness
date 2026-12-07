export type Priority = "critical" | "high" | "medium" | "low";

export type StoryStatus =
  | "pending"
  | "in_progress"
  | "review"
  | "rework"
  | "done";

export interface BranchModel {
  production: string;
  staging: string;
  development: string;
  feature_base: string;
  feature_branch_prefix: string;
  bugfix_branch_prefix: string;
}

export interface RegistryDefaults {
  branch_model: BranchModel;
  memory: {
    provider: string;
    enabled: boolean;
  };
  workflow: {
    require_human_approval_for_architecture: boolean;
    require_independent_review: boolean;
  };
}

export interface RegistryProject {
  id: string;
  name: string;
  description?: string;
  path: string;
  repository?: string | null;
  default_branch?: string;
  config_file?: string;
  enabled?: boolean;
}

export interface ProjectsRegistry {
  version: number;
  defaults: RegistryDefaults;
  projects: RegistryProject[];
}

export interface ProjectConfig {
  schema_version: string;
  id: string;
  name: string;
  stack?: {
    languages?: string[];
    package_manager?: string | null;
    notes?: string;
  };
  paths?: {
    docs?: string;
    backlog?: string;
    reports?: string;
    source?: string | null;
    tests?: string | null;
  };
  validation?: {
    profiles?: Record<
      string,
      {
        extends?: string;
        checks?: Array<{
          id: string;
          command: string;
          required?: boolean;
        }>;
        additional?: Array<{
          id: string;
          command: string;
          required?: boolean;
        }>;
      }
    >;
  };
  branch_model?: Partial<BranchModel>;
  promotion_policy?: {
    default_pr_target?: string;
    allowed_pr_targets?: string[];
    require_human_approval?: Array<
      "push" | "merge" | "deploy" | "force_push" | "reset_hard"
    >;
    notes?: string[];
  };
  context?: {
    exclude?: string[];
  };
}

export interface DoctorCheck {
  id: string;
  ok: boolean;
  message: string;
}

export interface CommandResult {
  ok: boolean;
  code: number;
  message: string;
  data?: unknown;
}
