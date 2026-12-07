import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { bootstrapProject } from "../src/bootstrap.js";
import { addProject } from "../src/registry.js";
import {
  attachVerificationReport,
  claimStory,
  createStory,
  listStories,
  reviewStory,
  setBlocker,
  storyPath,
  transitionStory,
  writeStoryReport,
} from "../src/story.js";

function makeGitRepo(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
}

function setup() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-story-"));
  makeGitRepo(projectPath);
  addProject({ id: "demo", name: "Demo", path: projectPath }, { home });
  bootstrapProject({ id: "demo", name: "Demo", path: projectPath });
  return { home, projectPath };
}

test("story create/claim/transition gates", () => {
  const { home } = setup();
  const story = createStory(
    "demo",
    {
      title: "Publish product",
      user_story:
        "Como productor, quiero publicar un producto para ofrecerlo a compradores.",
      priority: "high",
      acceptance_criteria: [
        { id: "AC-1", then: "El producto queda publicado", required: true },
      ],
    },
    { home },
  );
  assert.equal(story.status, "pending");
  assert.equal(listStories("demo", { home }).length, 1);

  const claimed = claimStory("demo", story.id, "implementer-1", { home });
  assert.equal(claimed.status, "in_progress");
  assert.equal(claimed.assigned_to, "implementer-1");

  assert.throws(
    () => claimStory("demo", story.id, "implementer-2", { home }),
    /cannot claim story in status/,
  );

  writeStoryReport(
    "demo",
    story.id,
    { summary: "implemented slice", changed_paths: ["src/x.ts"] },
    { home },
  );

  const reviewed = transitionStory("demo", story.id, "review", { home });
  assert.equal(reviewed.status, "review");

  assert.throws(
    () => transitionStory("demo", story.id, "done", { home }),
    /verification.report/,
  );

  attachVerificationReport(
    "demo",
    story.id,
    { passes: true, status: "passed" },
    { home },
  );

  assert.throws(
    () => transitionStory("demo", story.id, "done", { home }),
    /independent review/,
  );

  assert.throws(
    () =>
      reviewStory(
        "demo",
        story.id,
        { by: "implementer-1", verdict: "approved" },
        { home },
      ),
    /cannot review their own/,
  );

  reviewStory(
    "demo",
    story.id,
    { by: "reviewer-1", verdict: "approved" },
    { home },
  );
  const done = transitionStory("demo", story.id, "done", { home });
  assert.equal(done.status, "done");
});

test("depends_on and blocker prevent claim", () => {
  const { home } = setup();
  const a = createStory(
    "demo",
    {
      title: "A",
      user_story: "Como user, quiero A para X.",
      priority: "high",
      acceptance_criteria: [{ id: "AC-1", then: "A", required: true }],
    },
    { home },
  );
  const b = createStory(
    "demo",
    {
      title: "B",
      user_story: "Como user, quiero B para Y.",
      priority: "high",
      acceptance_criteria: [{ id: "AC-1", then: "B", required: true }],
      depends_on: [a.id],
    },
    { home },
  );
  assert.throws(() => claimStory("demo", b.id, "dev", { home }), /dependency not done/);

  setBlocker("demo", a.id, "waiting on design", { home });
  assert.throws(() => claimStory("demo", a.id, "dev", { home }), /story blocked/);
});

test("lock file blocks concurrent claim", () => {
  const { home, projectPath } = setup();
  const story = createStory(
    "demo",
    {
      title: "Lock",
      user_story: "Como user, quiero lock para prueba.",
      priority: "medium",
      acceptance_criteria: [{ id: "AC-1", then: "locked", required: true }],
    },
    { home },
  );
  const lock = `${storyPath(projectPath, story.id)}.lock`;
  const fd = fs.openSync(lock, "wx");
  try {
    assert.throws(() => claimStory("demo", story.id, "racer", { home }), /EEXIST|file already exists|EPERM/i);
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
});
