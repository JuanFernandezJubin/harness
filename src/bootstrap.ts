import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { DEFAULT_BRANCH_MODEL } from "./defaults.js";
import { ensureDir, packageRoot, templatesDir } from "./paths.js";
import { validateOrThrow } from "./schema.js";
import type { ProjectConfig, RegistryProject } from "./types.js";

export interface BootstrapResult {
  projectPath: string;
  created: string[];
  skipped: string[];
  configPath: string;
}

function walkFiles(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  const out: string[] = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else out.push(full);
    }
  }
  return out;
}

function renderTemplate(contents: string, vars: Record<string, string>): string {
  return contents.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
}

function ensureDirTracked(
  dir: string,
  created: string[],
  skipped: string[],
): void {
  if (fs.existsSync(dir)) {
    skipped.push(dir);
    return;
  }
  ensureDir(dir);
  created.push(dir);
}

function writeIfMissing(
  dest: string,
  contents: string,
  created: string[],
  skipped: string[],
): void {
  if (fs.existsSync(dest)) {
    skipped.push(dest);
    return;
  }
  ensureDir(path.dirname(dest));
  fs.writeFileSync(dest, contents, "utf8");
  created.push(dest);
}

export function defaultProjectConfig(project: RegistryProject): ProjectConfig {
  return {
    schema_version: "1.0",
    id: project.id,
    name: project.name,
    stack: {
      languages: [],
      package_manager: null,
      notes: "Stack not chosen yet. Discovery may define it later.",
    },
    paths: {
      docs: "docs",
      backlog: "backlog",
      reports: "reports",
      source: null,
      tests: null,
    },
    validation: {
      profiles: {
        default: {
          checks: [],
        },
      },
    },
    branch_model: { ...DEFAULT_BRANCH_MODEL },
    context: {
      exclude: ["node_modules", "dist", ".git", "coverage"],
    },
  };
}

export function bootstrapProject(
  project: RegistryProject,
  options: { forceConfigRewrite?: boolean } = {},
): BootstrapResult {
  const projectPath = path.resolve(project.path);
  if (!fs.existsSync(projectPath) || !fs.statSync(projectPath).isDirectory()) {
    throw new Error(`project path missing or not a directory: ${projectPath}`);
  }

  const created: string[] = [];
  const skipped: string[] = [];
  const tplRoot = templatesDir();
  const vars = {
    project_id: project.id,
    project_name: project.name,
    project_description: project.description ?? "",
  };

  for (const file of walkFiles(tplRoot)) {
    const rel = path.relative(tplRoot, file);
    const dest = path.join(projectPath, rel);
    if (fs.existsSync(dest)) {
      skipped.push(dest);
      continue;
    }
    ensureDir(path.dirname(dest));
    const raw = fs.readFileSync(file, "utf8");
    fs.writeFileSync(dest, renderTemplate(raw, vars), "utf8");
    created.push(dest);
  }

  const dirs = [
    "docs/PRODUCT",
    "docs/ARCHITECTURE/decisions",
    "docs/DEVELOPMENT",
    "docs/RESEARCH",
    "specs",
    "backlog/stories",
    "reports/research",
    "reports/implementation",
    "reports/reviews",
    "reports/validation",
    "progress",
    ".harness/schemas",
    ".github",
  ];
  for (const rel of dirs) {
    ensureDirTracked(path.join(projectPath, rel), created, skipped);
  }

  for (const rel of [
    "backlog/stories",
    "docs/ARCHITECTURE/decisions",
    "docs/RESEARCH",
    "reports/research",
    "reports/implementation",
    "reports/reviews",
    "reports/validation",
  ]) {
    writeIfMissing(path.join(projectPath, rel, ".gitkeep"), "", created, skipped);
  }

  const configRel = project.config_file ?? ".harness/project.yml";
  const configPath = path.join(projectPath, configRel);
  if (!fs.existsSync(configPath)) {
    const config = defaultProjectConfig(project);
    validateOrThrow("project.schema.json", config);
    writeIfMissing(configPath, YAML.stringify(config), created, skipped);
  } else {
    skipped.push(configPath);
    if (!options.forceConfigRewrite) {
      const existing = YAML.parse(fs.readFileSync(configPath, "utf8"));
      validateOrThrow("project.schema.json", existing);
    }
  }

  const srcSchemas = path.join(packageRoot(), "schemas");
  for (const name of [
    "story.schema.json",
    "validation.schema.json",
    "research.schema.json",
  ]) {
    const src = path.join(srcSchemas, name);
    const dest = path.join(projectPath, ".harness", "schemas", name);
    if (!fs.existsSync(src)) continue;
    if (fs.existsSync(dest)) {
      skipped.push(dest);
      continue;
    }
    ensureDir(path.dirname(dest));
    fs.copyFileSync(src, dest);
    created.push(dest);
  }

  return { projectPath, created, skipped, configPath };
}
