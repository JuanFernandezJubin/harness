import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { findProject, loadRegistry } from "./registry.js";
import { listStories } from "./story.js";
import type { ProjectConfig, RegistryProject } from "./types.js";

export type ContextTask = "research" | "story" | "implementation" | "bugfix";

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

export interface ContextPack extends ProjectContext {
  task: ContextTask;
  story_id: string | null;
  read_now: Array<{ path: string; role: string; reason: string }>;
  read_if_needed: Array<{ path: string; role: string; reason: string }>;
  active_stories: Array<{ id: string; status: string; title: string }>;
}

function safeReadYaml(file: string): { data: unknown; error: string | null } {
  try {
    return { data: YAML.parse(fs.readFileSync(file, "utf8")), error: null };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function existsDoc(root: string, rel: string): string | null {
  const full = path.join(root, rel);
  return fs.existsSync(full) ? full : null;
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

/** Progressive disclosure: small pack first, map of optional docs next. */
export function buildContextPack(
  projectId: string,
  opts: { home?: string; task?: string; storyId?: string } = {},
): ContextPack {
  const base = buildProjectContext(projectId, opts);
  const root = path.resolve(base.project.path);
  const task = (opts.task as ContextTask) || "implementation";
  const allowed: ContextTask[] = ["research", "story", "implementation", "bugfix"];
  if (!allowed.includes(task)) {
    throw new Error(`unknown task for context pack: ${task}`);
  }

  const read_now: ContextPack["read_now"] = [];
  const read_if_needed: ContextPack["read_if_needed"] = [];

  const push = (
    bucket: ContextPack["read_now"],
    rel: string,
    role: string,
    reason: string,
  ) => {
    const full = existsDoc(root, rel);
    if (!full) return;
    bucket.push({ path: full, role, reason });
  };

  push(read_now, "AGENTS.md", "agent-entry", "entry map");
  push(read_now, ".harness/project.yml", "project-config", "project config");
  push(read_now, "progress/current.md", "progress", "current state");

  if (opts.storyId) {
    const storyRel = path.join("backlog", "stories", `${opts.storyId}.json`);
    push(read_now, storyRel, "story", "active story");
  }

  if (task === "research") {
    push(read_now, "docs/RESEARCH", "research-dir", "research folder");
    push(read_if_needed, "docs/PROJECT_BRIEF.md", "brief", "product brief");
    push(read_if_needed, "docs/ARCHITECTURE/open-questions.md", "open-questions", "open questions");
  } else if (task === "story") {
    push(read_now, "docs/PRODUCT/requirements.md", "requirements", "requirements");
    push(read_now, "backlog/README.md", "backlog", "backlog rules");
    push(read_if_needed, "docs/PROJECT_BRIEF.md", "brief", "brief");
  } else if (task === "bugfix") {
    push(read_now, "docs/DEVELOPMENT/verification.md", "verification", "how to verify");
    push(read_if_needed, "docs/DEVELOPMENT/conventions.md", "conventions", "conventions");
    push(read_if_needed, "reports/validation", "validation-reports", "recent validation");
  } else {
    push(read_now, "docs/DEVELOPMENT/conventions.md", "conventions", "conventions");
    push(read_now, "docs/DEVELOPMENT/verification.md", "verification", "verification");
    push(read_if_needed, "docs/ARCHITECTURE/overview.md", "architecture", "architecture");
    push(read_if_needed, "docs/PRODUCT/requirements.md", "requirements", "requirements");
  }

  const active = listStories(projectId, { home: opts.home }).filter((s) =>
    ["in_progress", "review", "rework"].includes(s.status),
  );

  return {
    ...base,
    task,
    story_id: opts.storyId ?? null,
    read_now,
    read_if_needed,
    active_stories: active.map((s) => ({
      id: s.id,
      status: s.status,
      title: s.title,
    })),
  };
}
