import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Package root (repo root when running from src/ or dist/). */
export function packageRoot(): string {
  const candidates = [
    path.resolve(HERE, ".."),
    path.resolve(HERE, "../.."),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "package.json"))) {
      return candidate;
    }
  }
  return path.resolve(HERE, "..");
}

export function schemasDir(): string {
  return path.join(packageRoot(), "schemas");
}

export function templatesDir(): string {
  return path.join(packageRoot(), "templates", "project");
}

/** Global ADH home. Override with ADH_HOME. */
export function adhHome(override?: string): string {
  if (override) return path.resolve(override);
  if (process.env.ADH_HOME) return path.resolve(process.env.ADH_HOME);
  return path.join(os.homedir(), ".adh");
}

export function registryPath(home?: string): string {
  return path.join(adhHome(home), "projects.yml");
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function assertNoTraversal(base: string, target: string): string {
  const resolved = path.resolve(base, target);
  if (!isInside(base, resolved)) {
    throw new Error(`Path escapes project root: ${target}`);
  }
  return resolved;
}
