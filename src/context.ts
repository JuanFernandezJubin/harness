import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { findProject, loadRegistry } from "./registry.js";
import type { ProjectConfig, RegistryProject } from "./types.js";

export interface ProjectContext {
  project: RegistryProject;
  config: ProjectConfig | null;
  configError: string | null;
  exists: {
    agentsMd: boolean;
    harnessDir: boolean;
    backlog: boolean;
    docs: boolean;
    progress: boolean;
  };
  documents: Array<{ path: string; role: string }>;
}

function safeReadYaml(file: string): { data: unknown; error: string | null } {
  try {
    return { data: YAML.parse(fs.readFileSync(file, "utf8")), error: null };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Build a read-only context map. Never mutates the project. */
export function buildProjectContext(
  projectId: string,
  opts: { home?: string } = {},
): ProjectContext {
  const registry = loadRegistry(opts);
  const project = findProject(registry, projectId);
  if (!project) {
    throw new Error(`unknown project id: ${projectId}`);
  }

  const root = path.resolve(project.path);
  const configRel = project.config_file ?? ".harness/project.yml";
  const configPath = path.join(root, configRel);

  let config: ProjectConfig | null = null;
  let configError: string | null = null;
  if (!fs.existsSync(configPath)) {
    configError = `missing config: ${configPath}`;
  } else {
    const parsed = safeReadYaml(configPath);
    if (parsed.error) configError = parsed.error;
    else config = parsed.data as ProjectConfig;
  }

  const documents: Array<{ path: string; role: string }> = [];
  const candidates: Array<[string, string]> = [
    ["AGENTS.md", "agent-entry"],
    [".harness/project.yml", "project-config"],
    ["docs/PROJECT_BRIEF.md", "brief"],
    ["docs/PRODUCT/requirements.md", "requirements"],
    ["docs/ARCHITECTURE/overview.md", "architecture"],
    ["docs/ARCHITECTURE/open-questions.md", "open-questions"],
    ["docs/DEVELOPMENT/conventions.md", "conventions"],
    ["docs/DEVELOPMENT/verification.md", "verification"],
    ["progress/current.md", "progress"],
    ["backlog/README.md", "backlog"],
  ];

  for (const [rel, role] of candidates) {
    const full = path.join(root, rel);
    if (fs.existsSync(full)) documents.push({ path: full, role });
  }

  return {
    project,
    config,
    configError,
    exists: {
      agentsMd: fs.existsSync(path.join(root, "AGENTS.md")),
      harnessDir: fs.existsSync(path.join(root, ".harness")),
      backlog: fs.existsSync(path.join(root, "backlog")),
      docs: fs.existsSync(path.join(root, "docs")),
      progress: fs.existsSync(path.join(root, "progress")),
    },
    documents,
  };
}
