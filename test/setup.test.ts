import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig } from "../src/config.js";
import { runSetup } from "../src/setup.js";

test("setup writes config and merges Cursor MCP without wiping others", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adh-home-"));
  const cursorDir = fs.mkdtempSync(path.join(os.tmpdir(), "adh-cursor-"));
  const cursorMcp = path.join(cursorDir, "mcp.json");
  fs.writeFileSync(
    cursorMcp,
    JSON.stringify(
      {
        mcpServers: {
          "keep-me": { url: "https://example.test/mcp" },
        },
      },
      null,
      2,
    ),
    "utf8",
  );

  const report = runSetup({
    home,
    cursorMcpPath: cursorMcp,
    apply: true,
    writes: true,
  });

  assert.ok(fs.existsSync(report.config_path));
  const cfg = loadConfig({ home });
  assert.equal(cfg.engram.enabled, true);
  assert.equal(cfg.mcp.adh_enabled, true);

  const mcp = JSON.parse(fs.readFileSync(cursorMcp, "utf8")) as {
    mcpServers: Record<string, unknown>;
  };
  assert.ok(mcp.mcpServers["keep-me"]);
  assert.ok(mcp.mcpServers.adh);
  assert.ok(mcp.mcpServers.engram || !report.ok); // engram only if binary exists
  if (report.ok) {
    assert.ok(mcp.mcpServers.engram);
  }
});
