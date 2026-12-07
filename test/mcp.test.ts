import assert from "node:assert/strict";
import test from "node:test";
import { serveMcp } from "../src/mcp.js";

test("mcp module exports serveMcp", () => {
  assert.equal(typeof serveMcp, "function");
});
