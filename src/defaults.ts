import type { ProjectsRegistry, RegistryDefaults } from "./types.js";

export const DEFAULT_BRANCH_MODEL = {
  production: "master",
  staging: "staging",
  development: "development",
  feature_base: "staging",
  feature_branch_prefix: "feature/",
  bugfix_branch_prefix: "fix/",
} as const;

export function defaultRegistryDefaults(): RegistryDefaults {
  return {
    branch_model: { ...DEFAULT_BRANCH_MODEL },
    memory: {
      provider: "engram",
      enabled: true,
    },
    workflow: {
      require_human_approval_for_architecture: true,
      require_independent_review: true,
    },
  };
}

export function emptyRegistry(): ProjectsRegistry {
  return {
    version: 1,
    defaults: defaultRegistryDefaults(),
    projects: [],
  };
}
