import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { bootstrapProject } from "../src/bootstrap.js";
import { buildProjectContext } from "../src/context.js";
import { runDoctor } from "../src/doctor.js";
import {
  addProject,
  listProjects,
  loadRegistry,
  validateProjectPath,
} from "../src/registry.js";

function makeGitRepo(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
  execFileSync("git", ["config", "user.name", "Test"], { cwd: dir, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir, stdio: "ignore" });
}

test("invalid path is reported without mutation", () => {
  const missing = path.join(os.tmpdir(), `adh-missing-${Date.now()}`);
  const check = validateProjectPath(missing);
  assert.equal(check.ok, false);
  assert.ok(check.issues.some((i) => i.includes("does not exist")));
  assert.equal(fs.existsSync(missing), false);
});

test("can register two projects and bootstrap idempotently", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "adh-projects-"));
  const a = path.join(root, "alpha");
  const b = path.join(root, "beta");
  makeGitRepo(a);
  makeGitRepo(b);

  // Seed an existing AGENTS.md in alpha to prove non-overwrite
  fs.writeFileSync(path.join(a, "AGENTS.md"), "# existing agents\n", "utf8");

  addProject(
    { id: "alpha", name: "Alpha", path: a, description: "first" },
    { home },
  );
  addProject(
    { id: "beta", name: "Beta", path: b, description: "second" },
    { home },
  );

  const listed = listProjects({ home });
  assert.equal(listed.length, 2);

  const registry = loadRegistry({ home });
  const alpha = registry.projects.find((p) => p.id === "alpha")!;
  const beta = registry.projects.find((p) => p.id === "beta")!;

  const first = bootstrapProject(alpha);
  assert.ok(first.created.length > 0);
  assert.ok(first.skipped.some((p) => p.endsWith("AGENTS.md")));
  assert.equal(fs.readFileSync(path.join(a, "AGENTS.md"), "utf8"), "# existing agents\n");

  const second = bootstrapProject(alpha);
  assert.equal(second.created.length, 0);
  assert.ok(second.skipped.length > 0);

  bootstrapProject(beta);
  assert.ok(fs.existsSync(path.join(b, "AGENTS.md")));
  assert.ok(fs.existsSync(path.join(b, ".harness", "project.yml")));

  const ctxA = buildProjectContext("alpha", { home });
  const ctxB = buildProjectContext("beta", { home });
  assert.equal(ctxA.exists.agentsMd, true);
  assert.equal(ctxB.exists.harnessDir, true);
  assert.ok(ctxA.documents.some((d) => d.role === "agent-entry"));

  // context build must not rewrite files
  const before = fs.readFileSync(path.join(a, "AGENTS.md"), "utf8");
  buildProjectContext("alpha", { home });
  assert.equal(fs.readFileSync(path.join(a, "AGENTS.md"), "utf8"), before);

  const doctor = runDoctor({ home, workstation: false });
  assert.ok(doctor.every((c) => c.ok), doctor.filter((c) => !c.ok).map((c) => c.message).join("; "));
});

test("duplicate project id is rejected", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "adh-dup-"));
  const a = path.join(root, "one");
  makeGitRepo(a);
  addProject({ id: "one", name: "One", path: a }, { home });
  assert.throws(
    () => addProject({ id: "one", name: "Again", path: a }, { home }),
    /already registered/,
  );
});
