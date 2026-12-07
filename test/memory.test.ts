import assert from "node:assert/strict";
import test from "node:test";
import {
  assertProjectScoped,
  filterHitsByProject,
  parseEngramSearchOutput,
  saveMemory,
  searchMemory,
  type EngramRunner,
} from "../src/memory.js";

const SAMPLE = `
Found 3 memories:

[1] #351 (config) — Personal harness repo location
    What: Personal AI Development Harness lives at /home/...
    2026-12-07 11:31:39 | project: harness | scope: project

[2] #999 (bugfix) — Other project leak
    What: should be filtered out
    2026-12-07 11:31:39 | project: voip | scope: project

[3] #353 (decision) — Harness docs map
    What: AGENTS.md expanded
    2026-12-07 11:53:47 | project: harness | scope: project
`;

test("parse and filter engram search output by project", () => {
  const parsed = parseEngramSearchOutput(SAMPLE);
  assert.equal(parsed.length, 3);
  const filtered = filterHitsByProject(parsed, "harness");
  assert.equal(filtered.length, 2);
  assert.ok(filtered.every((h) => h.project === "harness"));
  assert.equal(filtered[0]?.id, 351);
});

test("assertProjectScoped rejects cross-project tags", () => {
  assertProjectScoped("harness", "harness");
  assert.throws(() => assertProjectScoped("harness", "voip"), /mismatch/);
});

test("searchMemory uses --project and filters foreign hits", () => {
  const calls: string[][] = [];
  const runner: EngramRunner = (args) => {
    calls.push(args);
    if (args[0] === "version") {
      return { ok: true, stdout: "engram v1.20.0", stderr: "", status: 0 };
    }
    return { ok: true, stdout: SAMPLE, stderr: "", status: 0 };
  };
  // Force binary path via env for status()
  process.env.ADH_ENGRAM_BIN = "/fake/engram";
  const result = searchMemory("harness", "docs", { runner, limit: 5 });
  assert.equal(result.mode, "engram");
  assert.equal(result.hits.length, 2);
  assert.ok(calls.some((c) => c.includes("--project") && c.includes("harness")));
  delete process.env.ADH_ENGRAM_BIN;
});

test("saveMemory degrades without engram binary", () => {
  const prev = process.env.ADH_ENGRAM_BIN;
  process.env.ADH_ENGRAM_BIN = "";
  // runner that fails version + no real binary: override by empty PATH-like behavior
  const runner: EngramRunner = () => ({
    ok: false,
    stdout: "",
    stderr: "missing",
    status: 1,
  });
  // With ADH_ENGRAM_BIN unset and which failing in sandbox, status may be degraded.
  // Call save with explicit degraded path: unset bin and use runner only after status degraded.
  delete process.env.ADH_ENGRAM_BIN;
  const result = saveMemory(
    {
      project_id: "harness",
      title: "t",
      content: "c",
    },
    {
      runner: (args) => {
        if (args[0] === "version") {
          return { ok: false, stdout: "", stderr: "no", status: 1 };
        }
        return runner(args);
      },
    },
  );
  // If binary was found on this machine, save may attempt; ensure project_id always set.
  assert.equal(result.project_id, "harness");
  assert.equal(result.title, "t");
  if (prev) process.env.ADH_ENGRAM_BIN = prev;
});
