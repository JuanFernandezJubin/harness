import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { bootstrapProject } from "../src/bootstrap.js";
import { createFeatureBranch, inspectGit } from "../src/gitops.js";
import { addProject } from "../src/registry.js";

test("git inspect works on local repo and feature rejects bad names", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-git-"));
  fs.mkdirSync(projectPath, { recursive: true });
  execFileSync("git", ["init"], { cwd: projectPath, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "t@example.com"], {
    cwd: projectPath,
    stdio: "ignore",
  });
  execFileSync("git", ["config", "user.name", "t"], {
    cwd: projectPath,
    stdio: "ignore",
  });
  fs.writeFileSync(path.join(projectPath, "README.md"), "x\n");
  execFileSync("git", ["add", "."], { cwd: projectPath, stdio: "ignore" });
  execFileSync("git", ["commit", "-m", "init"], { cwd: projectPath, stdio: "ignore" });
  addProject({ id: "gitp", name: "G", path: projectPath }, { home });
  bootstrapProject({ id: "gitp", name: "G", path: projectPath });

  const status = inspectGit("gitp", { home });
  assert.equal(status.project_id, "gitp");
  assert.equal(status.clean, false); // bootstrap created files uncommitted? or committed only README - bootstrap adds files so dirty
  assert.throws(
    () => createFeatureBranch("gitp", "bad-name", { home }),
    /branch must start/,
  );
});
