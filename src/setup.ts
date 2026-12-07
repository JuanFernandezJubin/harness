import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  configPath,
  defaultConfig,
  loadConfig,
  saveConfig,
  type AdhConfig,
} from "./config.js";
import { writeAtomic } from "./fsutil.js";
import { getMemoryStatus } from "./memory.js";
import { ensureDir, packageRoot } from "./paths.js";
import type { DoctorCheck } from "./types.js";

export interface SetupReport {
  config_path: string;
  config: AdhConfig;
  checks: DoctorCheck[];
  actions: string[];
  ok: boolean;
}

function resolveEngramBinary(preferred?: string | null): string | null {
  if (preferred && fs.existsSync(preferred)) return preferred;
  const which = spawnSync("which", ["engram"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
  for (const candidate of [
    path.join(os.homedir(), "bin", "engram"),
    path.join(os.homedir(), "go", "bin", "engram"),
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function readCursorMcp(file: string): { mcpServers: Record<string, unknown> } {
  if (!fs.existsSync(file)) return { mcpServers: {} };
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as {
      mcpServers?: Record<string, unknown>;
    };
    return { mcpServers: raw.mcpServers ?? {} };
  } catch {
    throw new Error(`invalid Cursor MCP JSON: ${file}`);
  }
}

function engramMcpEntry(binary: string): Record<string, unknown> {
  return {
    command: binary,
    args: ["mcp", "--tools=agent"],
  };
}

function adhMcpEntry(opts: {
  writes: boolean;
  home?: string;
}): Record<string, unknown> {
  const cli = path.join(packageRoot(), "src", "cli.ts");
  const args = ["tsx", cli, "mcp", "serve"];
  if (opts.writes) args.push("--writes");
  const env: Record<string, string> = {};
  if (opts.home) env.ADH_HOME = path.resolve(opts.home);
  else env.ADH_HOME = path.join(os.homedir(), ".adh");
  return {
    command: "npx",
    args,
    env,
  };
}

export function inspectRuntimeSetup(opts: {
  home?: string;
  cursorMcpPath?: string;
}): {
  config: AdhConfig;
  engram_binary: string | null;
  engram_ready: boolean;
  cursor_mcp_path: string;
  cursor_has_engram: boolean;
  cursor_has_adh: boolean;
  checks: DoctorCheck[];
} {
  const config = loadConfig(opts);
  const cursorPath =
    opts.cursorMcpPath ||
    config.mcp.cursor_mcp_path ||
    path.join(os.homedir(), ".cursor", "mcp.json");
  const binary = resolveEngramBinary(config.engram.binary);
  const memory = getMemoryStatus();
  const engram_ready = memory.mode === "engram" && Boolean(binary);

  let cursor_has_engram = false;
  let cursor_has_adh = false;
  const checks: DoctorCheck[] = [];

  checks.push({
    id: "config",
    ok: true,
    message: fs.existsSync(path.join(path.dirname(cursorPath), ".."))
      ? `config target ready`
      : "config target",
  });

  checks.push({
    id: "engram-binary",
    ok: Boolean(binary),
    message: binary ? `engram binary: ${binary}` : "engram binary not found",
  });
  checks.push({
    id: "engram-runtime",
    ok: engram_ready,
    message: memory.details,
  });

  try {
    const mcp = readCursorMcp(cursorPath);
    cursor_has_engram = Boolean(mcp.mcpServers.engram);
    cursor_has_adh = Boolean(mcp.mcpServers[config.mcp.server_name || "adh"]);
    checks.push({
      id: "cursor-mcp-file",
      ok: true,
      message: fs.existsSync(cursorPath)
        ? `cursor mcp: ${cursorPath}`
        : `cursor mcp missing (will create): ${cursorPath}`,
    });
    checks.push({
      id: "cursor-mcp-engram",
      ok: !config.engram.enabled || cursor_has_engram,
      message: cursor_has_engram
        ? "Cursor MCP has engram"
        : "Cursor MCP missing engram server",
    });
    checks.push({
      id: "cursor-mcp-adh",
      ok: !config.mcp.adh_enabled || cursor_has_adh,
      message: cursor_has_adh
        ? `Cursor MCP has ${config.mcp.server_name}`
        : `Cursor MCP missing ${config.mcp.server_name} server`,
    });
  } catch (err) {
    checks.push({
      id: "cursor-mcp-file",
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    });
  }

  return {
    config,
    engram_binary: binary,
    engram_ready,
    cursor_mcp_path: cursorPath,
    cursor_has_engram,
    cursor_has_adh,
    checks,
  };
}

/** Detect missing Engram/ADH MCP pieces and configure them. */
export function runSetup(opts: {
  home?: string;
  cursorMcpPath?: string;
  apply?: boolean;
  writes?: boolean;
} = {}): SetupReport {
  const apply = opts.apply !== false;
  const actions: string[] = [];
  const inspected = inspectRuntimeSetup(opts);
  let config: AdhConfig = {
    ...defaultConfig(),
    ...inspected.config,
    engram: {
      ...defaultConfig().engram,
      ...inspected.config.engram,
      enabled: true,
      binary: inspected.engram_binary,
      data_dir:
        inspected.config.engram.data_dir || path.join(os.homedir(), ".engram"),
    },
    mcp: {
      ...defaultConfig().mcp,
      ...inspected.config.mcp,
      adh_enabled: true,
      writes: opts.writes ?? inspected.config.mcp.writes ?? true,
      cursor_mcp_path: inspected.cursor_mcp_path,
      server_name: inspected.config.mcp.server_name || "adh",
    },
  };

  const checks = [...inspected.checks];

  if (!inspected.engram_binary) {
    checks.push({
      id: "setup-engram-install",
      ok: false,
      message:
        "Install Engram first (e.g. go install github.com/Gentleman-Programming/engram/cmd/engram@latest) then re-run adh setup",
    });
  } else if (apply) {
    actions.push(`engram binary detected: ${inspected.engram_binary}`);
    if (config.engram.data_dir && !fs.existsSync(config.engram.data_dir)) {
      ensureDir(config.engram.data_dir);
      actions.push(`created Engram data dir ${config.engram.data_dir}`);
    }
  }

  if (apply) {
    const cursorPath = config.mcp.cursor_mcp_path!;
    ensureDir(path.dirname(cursorPath));
    const current = readCursorMcp(cursorPath);
    let changed = false;

    if (config.engram.enabled && inspected.engram_binary) {
      const desired = engramMcpEntry(inspected.engram_binary);
      const existing = current.mcpServers.engram as
        | Record<string, unknown>
        | undefined;
      if (!existing || JSON.stringify(existing) !== JSON.stringify(desired)) {
        current.mcpServers.engram = desired;
        changed = true;
        actions.push(
          existing
            ? "updated Cursor MCP server 'engram'"
            : "added Cursor MCP server 'engram'",
        );
      }
    }

    if (config.mcp.adh_enabled) {
      const name = config.mcp.server_name;
      const desired = adhMcpEntry({
        writes: config.mcp.writes,
        home: opts.home,
      });
      const existing = current.mcpServers[name] as
        | Record<string, unknown>
        | undefined;
      if (!existing || JSON.stringify(existing) !== JSON.stringify(desired)) {
        current.mcpServers[name] = desired;
        changed = true;
        actions.push(
          existing
            ? `updated Cursor MCP server '${name}'`
            : `added Cursor MCP server '${name}'`,
        );
      }
    }

    if (changed || !fs.existsSync(cursorPath)) {
      // backup once if file existed
      if (fs.existsSync(cursorPath) && changed) {
        const bak = `${cursorPath}.adh-backup`;
        if (!fs.existsSync(bak)) {
          fs.copyFileSync(cursorPath, bak);
          actions.push(`backup: ${bak}`);
        }
      }
      writeAtomic(cursorPath, `${JSON.stringify(current, null, 2)}\n`);
      actions.push(`wrote ${cursorPath}`);
    } else {
      actions.push("Cursor MCP already up to date");
    }

    const saved = saveConfig(config, { home: opts.home });
    actions.push(`wrote ${saved}`);
  }

  const after = inspectRuntimeSetup({
    home: opts.home,
    cursorMcpPath: config.mcp.cursor_mcp_path || undefined,
  });
  const ok =
    after.checks.every((c) => c.ok) &&
    (!config.engram.enabled || Boolean(after.engram_binary));

  return {
    config_path: configPath(opts.home),
    config,
    checks: after.checks,
    actions,
    ok,
  };
}
