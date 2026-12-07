import assert from "node:assert/strict";
import test from "node:test";
import { validateQuiet } from "../src/schema.js";

test("projects schema accepts empty registry shape", () => {
  const result = validateQuiet("projects.schema.json", {
    version: 1,
    defaults: {
      branch_model: {
        production: "master",
        staging: "staging",
        development: "development",
        feature_base: "staging",
        feature_branch_prefix: "feature/",
        bugfix_branch_prefix: "fix/",
      },
      memory: { provider: "engram", enabled: true },
      workflow: {
        require_human_approval_for_architecture: true,
        require_independent_review: true,
      },
    },
    projects: [],
  });
  assert.equal(result.ok, true);
});

test("story schema rejects invalid status", () => {
  const result = validateQuiet("story.schema.json", {
    schema_version: "1.0",
    id: "US-0001",
    project_id: "demo",
    title: "Demo",
    user_story: "Como usuario, quiero X para Y.",
    status: "ready",
    priority: "high",
    created_at: "2026-12-07T12:00:00Z",
    updated_at: "2026-12-07T12:00:00Z",
    acceptance_criteria: [
      { id: "AC-1", then: "works", required: true },
    ],
  });
  assert.equal(result.ok, false);
});

test("story schema accepts minimal valid story", () => {
  const result = validateQuiet("story.schema.json", {
    schema_version: "1.0",
    id: "US-0001",
    project_id: "demo",
    title: "Demo",
    user_story: "Como usuario, quiero X para Y.",
    status: "pending",
    priority: "high",
    created_at: "2026-12-07T12:00:00Z",
    updated_at: "2026-12-07T12:00:00Z",
    acceptance_criteria: [
      { id: "AC-1", then: "works", required: true },
    ],
  });
  assert.equal(result.ok, true);
});

test("validation schema requires passes boolean", () => {
  const result = validateQuiet("validation.schema.json", {
    schema_version: "1.0",
    validation_id: "VAL-1",
    task_id: "US-0001",
    category: "functional",
    description: "demo",
    status: "not_run",
    passes: false,
    steps: [],
  });
  assert.equal(result.ok, true);
});
