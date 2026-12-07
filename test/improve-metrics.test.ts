import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { bootstrapProject } from "../src/bootstrap.js";
import {
  convertProposalToStory,
  proposeImprovements,
} from "../src/improve.js";
import { collectMetrics } from "../src/metrics.js";
import { inspectRecovery } from "../src/recover.js";
import { addProject } from "../src/registry.js";
import { claimStory, createStory, setBlocker } from "../src/story.js";
import { withFileLock } from "../src/fsutil.js";

function setup() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-imp-"));
  fs.mkdirSync(projectPath, { recursive: true });
  execFileSync("git", ["init"], { cwd: projectPath, stdio: "ignore" });
  addProject({ id: "imp", name: "Imp", path: projectPath }, { home });
  bootstrapProject({ id: "imp", name: "Imp", path: projectPath });
  return { home, projectPath };
}

test("metrics and improve proposals from blocked story", () => {
  const { home } = setup();
  const story = createStory(
    "imp",
    {
      title: "Blocked",
      user_story: "Como user, quiero X para Y.",
      priority: "high",
      acceptance_criteria: [{ id: "AC-1", then: "ok", required: true }],
    },
    { home },
  );
  setBlocker("imp", story.id, "waiting dependency", { home });

  const metrics = collectMetrics("imp", { home, staleHours: 0 });
  assert.ok(metrics.stories.blocked.some((b) => b.id === story.id));
  assert.ok(metrics.signals.some((s) => s.includes("blocked")));

  const { proposals } = proposeImprovements("imp", { home, staleHours: 24 });
  assert.ok(proposals.length >= 1);
  const converted = convertProposalToStory("imp", proposals[0].id, { home });
  assert.equal(converted.proposal.status, "converted");
  assert.ok(converted.story.id.startsWith("US-"));
});

test("recover reports lock without auto-changing story", () => {
  const { home, projectPath } = setup();
  const story = createStory(
    "imp",
    {
      title: "Lock",
      user_story: "Como user, quiero lock para Y.",
      priority: "medium",
      acceptance_criteria: [{ id: "AC-1", then: "ok", required: true }],
    },
    { home },
  );
  claimStory("imp", story.id, "dev", { home });
  const lock = path.join(projectPath, "backlog", "stories", `${story.id}.json.lock`);
  withFileLock(lock, () => {
    const report = inspectRecovery("imp", { home, staleHours: 0 });
    assert.ok(report.items.some((i) => i.kind === "lock_file" && i.id === story.id));
    assert.ok(report.items.some((i) => i.kind === "stale_story" && i.id === story.id));
  });
  const after = inspectRecovery("imp", { home, staleHours: 9999 });
  assert.ok(!after.items.some((i) => i.kind === "lock_file"));
  assert.equal(
    JSON.parse(
      fs.readFileSync(
        path.join(projectPath, "backlog", "stories", `${story.id}.json`),
        "utf8",
      ),
    ).status,
    "in_progress",
  );
});
