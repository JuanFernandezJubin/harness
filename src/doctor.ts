import fs from "node:fs";
import path from "node:path";
import { configPath, loadConfig } from "./config.js";
import { adhHome, packageRoot, registryPath, schemasDir, templatesDir } from "./paths.js";
import { loadRegistry, validateProjectPath } from "./registry.js";
import { getValidator } from "./schema.js";
import { inspectRuntimeSetup } from "./setup.js";
import type { DoctorCheck } from "./types.js";

export function runDoctor(
  opts: { home?: string; workstation?: boolean } = {},
): DoctorCheck[] {
  const checks: DoctorCheck[] = [];
  const root = packageRoot();
  const workstation = opts.workstation !== false;

  checks.push({
    id: "node-version",
    ok: Number(process.versions.node.split(".")[0]) >= 18,
    message: `Node ${process.version} (requires >= 18)`,
  });

  const pkg = path.join(root, "package.json");
  checks.push({
    id: "package-root",
    ok: fs.existsSync(pkg),
    message: fs.existsSync(pkg) ? `package root ${root}` : `package.json missing under ${root}`,
  });

  const schemaNames = [
    "projects.schema.json",
    "project.schema.json",
    "story.schema.json",
    "validation.schema.json",
    "research.schema.json",
    "config.schema.json",
  ];
  for (const name of schemaNames) {
    const file = path.join(schemasDir(), name);
    let ok = fs.existsSync(file);
    let message = ok ? `schema present: ${name}` : `schema missing: ${file}`;
    if (ok) {
      try {
        getValidator(name);
        message = `schema loads: ${name}`;
      } catch (err) {
        ok = false;
        message = `schema invalid: ${name}: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    checks.push({ id: `schema:${name}`, ok, message });
  }

  const tpl = templatesDir();
  checks.push({
    id: "templates",
    ok: fs.existsSync(path.join(tpl, "AGENTS.md")),
    message: fs.existsSync(path.join(tpl, "AGENTS.md"))
      ? `templates ok: ${tpl}`
      : `templates missing AGENTS.md under ${tpl}`,
  });

  const home = adhHome(opts.home);
  const regFile = registryPath(opts.home);
  checks.push({
    id: "adh-home",
    ok: true,
    message: `ADH home: ${home}${fs.existsSync(home) ? "" : " (will be created on first save)"}`,
  });

  try {
    const registry = loadRegistry(opts);
    checks.push({
      id: "registry",
      ok: true,
      message: fs.existsSync(regFile)
        ? `registry ok: ${regFile} (${registry.projects.length} projects)`
        : `registry not created yet (defaults in memory): ${regFile}`,
    });

    for (const project of registry.projects) {
      const pathCheck = validateProjectPath(project.path);
      checks.push({
        id: `project:${project.id}`,
        ok: pathCheck.ok,
        message: pathCheck.ok
          ? `project ${project.id} path ok: ${pathCheck.absolute}`
          : `project ${project.id}: ${pathCheck.issues.join("; ")}`,
      });
    }
  } catch (err) {
    checks.push({
      id: "registry",
      ok: false,
      message: `registry invalid: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  if (workstation) {
    const cfgFile = configPath(opts.home);
    checks.push({
      id: "adh-config",
      ok: fs.existsSync(cfgFile),
      message: fs.existsSync(cfgFile)
        ? `config: ${cfgFile}`
        : `config missing (run: adh setup): ${cfgFile}`,
    });
    if (fs.existsSync(cfgFile)) {
      try {
        const cfg = loadConfig(opts);
        checks.push({
          id: "adh-config-valid",
          ok: true,
          message: `engram.enabled=${cfg.engram.enabled} mcp.adh_enabled=${cfg.mcp.adh_enabled} writes=${cfg.mcp.writes}`,
        });
      } catch (err) {
        checks.push({
          id: "adh-config-valid",
          ok: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const runtime = inspectRuntimeSetup({ home: opts.home });
    checks.push(...runtime.checks);
  }

  return checks;
}
