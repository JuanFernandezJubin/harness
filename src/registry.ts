import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { emptyRegistry } from "./defaults.js";
import { adhHome, ensureDir, registryPath } from "./paths.js";
import { validateOrThrow } from "./schema.js";
import type { ProjectsRegistry, RegistryProject } from "./types.js";

export interface RegistryOptions {
  home?: string;
}

function writeAtomic(file: string, contents: string): void {
  ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, contents, "utf8");
  fs.renameSync(tmp, file);
}

export function loadRegistry(opts: RegistryOptions = {}): ProjectsRegistry {
  const file = registryPath(opts.home);
  if (!fs.existsSync(file)) {
    return emptyRegistry();
  }
  const raw = YAML.parse(fs.readFileSync(file, "utf8"));
  validateOrThrow("projects.schema.json", raw);
  return raw as ProjectsRegistry;
}

export function saveRegistry(
  registry: ProjectsRegistry,
  opts: RegistryOptions = {},
): string {
  validateOrThrow("projects.schema.json", registry);
  const home = adhHome(opts.home);
  ensureDir(home);
  const file = registryPath(opts.home);
  writeAtomic(file, YAML.stringify(registry));
  return file;
}

export function findProject(
  registry: ProjectsRegistry,
  id: string,
): RegistryProject | undefined {
  return registry.projects.find((p) => p.id === id);
}

export function validateProjectPath(projectPath: string): {
  ok: boolean;
  absolute: string;
  issues: string[];
} {
  const absolute = path.resolve(projectPath);
  const issues: string[] = [];
  if (!fs.existsSync(absolute)) {
    issues.push(`path does not exist: ${absolute}`);
  } else if (!fs.statSync(absolute).isDirectory()) {
    issues.push(`path is not a directory: ${absolute}`);
  }
  const gitDir = path.join(absolute, ".git");
  if (fs.existsSync(absolute) && !fs.existsSync(gitDir)) {
    issues.push(`not a git repository (missing .git): ${absolute}`);
  }
  return { ok: issues.length === 0, absolute, issues };
}

export function addProject(
  input: RegistryProject,
  opts: RegistryOptions = {},
): { registry: ProjectsRegistry; file: string } {
  const id = input.id.trim();
  if (!id) throw new Error("project id is required");
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
    throw new Error(
      "project id must be alphanumeric with optional _ or - (start with letter/number)",
    );
  }

  const pathCheck = validateProjectPath(input.path);
  if (!pathCheck.ok) {
    throw new Error(pathCheck.issues.join("; "));
  }

  const registry = loadRegistry(opts);
  if (findProject(registry, id)) {
    throw new Error(`project id already registered: ${id}`);
  }
  const dupPath = registry.projects.find(
    (p) => path.resolve(p.path) === pathCheck.absolute,
  );
  if (dupPath) {
    throw new Error(
      `path already registered as ${dupPath.id}: ${pathCheck.absolute}`,
    );
  }

  const project: RegistryProject = {
    id,
    name: input.name || id,
    description: input.description ?? "",
    path: pathCheck.absolute,
    repository: input.repository ?? null,
    default_branch: input.default_branch ?? "development",
    config_file: input.config_file ?? ".harness/project.yml",
    enabled: input.enabled ?? true,
  };

  registry.projects.push(project);
  const file = saveRegistry(registry, opts);
  return { registry, file };
}

export function listProjects(
  opts: RegistryOptions = {},
): RegistryProject[] {
  return loadRegistry(opts).projects;
}
