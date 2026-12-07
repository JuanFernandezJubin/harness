import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import YAML from "yaml";
import { bootstrapProject } from "../src/bootstrap.js";
import { buildContextPack } from "../src/context.js";
import { assertProjectScoped, getMemoryStatus } from "../src/memory.js";
import { addProject } from "../src/registry.js";
import { endSession, startSession } from "../src/session.js";
import { runValidation } from "../src/validate.js";

function makeGitRepo(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "t@example.com"], {
    cwd: dir,
    stdio: "ignore",
  });
  execFileSync("git", ["config", "user.name", "t"], { cwd: dir, stdio: "ignore" });
}

test("validate runs real commands and never marks dry-run as passed", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-val-"));
  makeGitRepo(projectPath);
  addProject({ id: "val", name: "Val", path: projectPath }, { home });
  bootstrapProject({ id: "val", name: "Val", path: projectPath });

  const configPath = path.join(projectPath, ".harness", "project.yml");
  const config = YAML.parse(fs.readFileSync(configPath, "utf8")) as {
    validation: { profiles: { default: { checks: Array<{ id: string; command: string }> } } };
  };
  config.validation.profiles.default.checks = [
    { id: "ok", command: "node -e \"process.exit(0)\"" },
  ];
  fs.writeFileSync(configPath, YAML.stringify(config), "utf8");

  const dry = runValidation("val", { home, dryRun: true });
  assert.equal(dry.passes, false);
  assert.equal(dry.steps[0]?.status, "not_run");

  const ok = runValidation("val", { home });
  assert.equal(ok.passes, true);
  assert.equal(ok.steps[0]?.status, "passed");
  assert.ok(fs.existsSync(ok.report_path));
});

test("context packs are project-scoped and task-specific", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const a = fs.mkdtempSync(path.join(os.tmpdir(), "adh-a-"));
  const b = fs.mkdtempSync(path.join(os.tmpdir(), "adh-b-"));
  makeGitRepo(a);
  makeGitRepo(b);
  addProject({ id: "alpha", name: "A", path: a }, { home });
  addProject({ id: "beta", name: "B", path: b }, { home });
  bootstrapProject({ id: "alpha", name: "A", path: a });
  bootstrapProject({ id: "beta", name: "B", path: b });

  const packA = buildContextPack("alpha", { home, task: "research" });
  const packB = buildContextPack("beta", { home, task: "implementation" });
  assert.equal(packA.project.id, "alpha");
  assert.equal(packB.project.id, "beta");
  assert.ok(packA.read_now.every((d) => d.path.startsWith(a)));
  assert.ok(packB.read_now.every((d) => d.path.startsWith(b)));
  assert.notEqual(packA.task, packB.task);

  assert.throws(
    () => assertProjectScoped("alpha", "beta"),
    /memory project mismatch/,
  );
  assertProjectScoped("alpha", "alpha");
  assert.ok(["engram", "degraded"].includes(getMemoryStatus().mode));
});

test("session start/end persist under project reports", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-ses-"));
  makeGitRepo(projectPath);
  addProject({ id: "ses", name: "Ses", path: projectPath }, { home });
  bootstrapProject({ id: "ses", name: "Ses", path: projectPath });

  const started = startSession("ses", { home, task: "implementation" });
  assert.equal(started.status, "open");
  assert.equal(started.project_id, "ses");
  const file = path.join(
    projectPath,
    "reports",
    "sessions",
    `${started.session_id}.json`,
  );
  assert.ok(fs.existsSync(file));

  const ended = endSession("ses", started.session_id, {
    home,
    summary: "wrapped up",
  });
  assert.equal(ended.status, "closed");
  assert.equal(ended.summary, "wrapped up");
});
