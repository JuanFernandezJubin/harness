import assert from "node:assert/strict";
import test from "node:test";
import { createAdhMcpServer, serveMcp } from "../src/mcp.js";
import {
  assertWriteAllowed,
  resolveMcpPolicy,
} from "../src/mcp-permissions.js";

test("mcp module exports serveMcp and createAdhMcpServer", () => {
  assert.equal(typeof serveMcp, "function");
  assert.equal(typeof createAdhMcpServer, "function");
});

test("write tools require --writes / ADH_MCP_WRITES", () => {
  const read = resolveMcpPolicy({ writes: false, env: {} });
  assert.equal(read.access, "read");
  assert.throws(
    () => assertWriteAllowed(read, "harness_story_claim"),
    /write tool .* disabled/,
  );

  const write = resolveMcpPolicy({ writes: true, env: {} });
  assert.equal(write.access, "write");
  assertWriteAllowed(write, "harness_story_claim");

  assert.throws(
    () => assertWriteAllowed(write, "harness_git_push"),
    /tool denied/,
  );
});

test("env ADH_MCP_WRITES enables write mode", () => {
  const policy = resolveMcpPolicy({
    env: { ADH_MCP_WRITES: "1" },
  });
  assert.equal(policy.access, "write");
});

test("createAdhMcpServer builds in read and write modes", () => {
  const read = createAdhMcpServer({ writes: false });
  assert.equal(read.policy.access, "read");
  const write = createAdhMcpServer({ writes: true });
  assert.equal(write.policy.access, "write");
});
