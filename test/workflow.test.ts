import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { bootstrapProject } from "../src/bootstrap.js";
import { addProject } from "../src/registry.js";
import { createStory } from "../src/story.js";
import { getWorkflowStatus, prepareAssistedWork } from "../src/workflow.js";

test("workflow status points to claim when pending exists", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-wf-"));
  fs.mkdirSync(projectPath, { recursive: true });
  execFileSync("git", ["init"], { cwd: projectPath, stdio: "ignore" });
  addProject({ id: "wf", name: "WF", path: projectPath }, { home });
  bootstrapProject({ id: "wf", name: "WF", path: projectPath });
  const story = createStory(
    "wf",
    {
      title: "T",
      user_story: "Como user, quiero T para Z.",
      priority: "high",
      acceptance_criteria: [{ id: "AC-1", then: "ok", required: true }],
    },
    { home },
  );
  const status = getWorkflowStatus("wf", { home });
  assert.equal(status.next_action.kind, "claim");
  assert.equal(status.next_action.story_id, story.id);
  const pack = prepareAssistedWork("wf", story.id, { home });
  assert.equal(pack.mode, "assisted");
  assert.equal(pack.role.id, "implementer");
  assert.ok(pack.suggested_commands.length > 0);
});
