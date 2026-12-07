import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { bootstrapProject } from "../src/bootstrap.js";
import { addProject } from "../src/registry.js";
import {
  claimStory,
  createStory,
  listStories,
  transitionStory,
} from "../src/story.js";

function makeGitRepo(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
}

test("story create/claim/transition gates", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const projectPath = fs.mkdtempSync(path.join(os.tmpdir(), "adh-story-"));
  makeGitRepo(projectPath);
  addProject({ id: "demo", name: "Demo", path: projectPath }, { home });
  bootstrapProject({ id: "demo", name: "Demo", path: projectPath });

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

  const reviewed = transitionStory("demo", story.id, "review", { home });
  assert.equal(reviewed.status, "review");

  assert.throws(
    () => transitionStory("demo", story.id, "done", { home }),
    /verification.report/,
  );

  assert.throws(
    () => transitionStory("demo", story.id, "pending", { home }),
    /invalid transition/,
  );
});
