import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildAssistedHandoff,
  getAgentContract,
  listAgentContracts,
} from "../src/agents.js";
import { bootstrapProject } from "../src/bootstrap.js";
import {
  assertHumanApproval,
  assertPrTargetAllowed,
  getPromotionPolicy,
} from "../src/policy.js";
import { addProject } from "../src/registry.js";
import { createStory } from "../src/story.js";
import { prepareAssistedWork } from "../src/workflow.js";

test("agent contracts expose differentiated permissions", () => {
  const roles = listAgentContracts();
  assert.ok(roles.length >= 8);
  const impl = getAgentContract("implementer");
  const rev = getAgentContract("reviewer");
  assert.equal(impl.permissions.write_code, true);
  assert.equal(impl.permissions.approve_own_work, false);
  assert.equal(rev.permissions.write_code, false);
  assert.equal(buildAssistedHandoff("implementer").runtime, "assisted");
  assert.throws(() => getAgentContract("nope"), /unknown agent role/);
});

test("promotion policy blocks auto actions and unknown PR targets", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-pol-"));
  fs.mkdirSync(projectPath, { recursive: true });
  execFileSync("git", ["init"], { cwd: projectPath, stdio: "ignore" });
  addProject({ id: "pol", name: "Pol", path: projectPath }, { home });
  bootstrapProject({ id: "pol", name: "Pol", path: projectPath });
  fs.appendFileSync(
    path.join(projectPath, ".harness/project.yml"),
    `\npromotion_policy:\n  default_pr_target: staging\n  allowed_pr_targets:\n    - staging\n`,
  );

  const policy = getPromotionPolicy("pol", { home });
  assert.equal(policy.auto_push, false);
  assert.equal(policy.auto_merge, false);
  assert.equal(policy.default_pr_target, "staging");
  assertPrTargetAllowed("staging", policy);
  assert.throws(() => assertPrTargetAllowed("master", policy), /not allowed/);
  assert.throws(() => assertHumanApproval("push"), /human approval/);
  assertHumanApproval("push", { humanApproved: true, policy });

  const story = createStory(
    "pol",
    {
      title: "T",
      user_story: "Como user, quiero T para Z.",
      priority: "medium",
      acceptance_criteria: [{ id: "AC-1", then: "ok", required: true }],
    },
    { home },
  );
  const pack = prepareAssistedWork("pol", story.id, {
    home,
    role: "reviewer",
  });
  assert.equal(pack.role.id, "reviewer");
  assert.equal(pack.mode, "assisted");
  assert.ok(pack.suggested_commands.some((c) => c.includes("story review")));
});
