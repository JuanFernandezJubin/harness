import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";
import { writeAtomic } from "./fsutil.js";
import { adhHome, ensureDir } from "./paths.js";
import { validateOrThrow } from "./schema.js";

export interface AdhConfig {
  version: number;
  engram: {
    enabled: boolean;
    binary: string | null;
    data_dir: string | null;
  };
  mcp: {
    adh_enabled: boolean;
    writes: boolean;
    cursor_mcp_path: string | null;
    server_name: string;
  };
}

export function defaultConfig(): AdhConfig {
  return {
    version: 1,
    engram: {
      enabled: true,
      binary: null,
      data_dir: path.join(os.homedir(), ".engram"),
    },
    mcp: {
      adh_enabled: true,
      writes: true,
      cursor_mcp_path: path.join(os.homedir(), ".cursor", "mcp.json"),
      server_name: "adh",
    },
  };
}

export function configPath(home?: string): string {
  return path.join(adhHome(home), "config.yml");
}

export function loadConfig(opts: { home?: string } = {}): AdhConfig {
  const file = configPath(opts.home);
  if (!fs.existsSync(file)) return defaultConfig();
  const raw = YAML.parse(fs.readFileSync(file, "utf8"));
  validateOrThrow("config.schema.json", raw);
  return raw as AdhConfig;
}

export function saveConfig(
  config: AdhConfig,
  opts: { home?: string } = {},
): string {
  validateOrThrow("config.schema.json", config);
  const home = adhHome(opts.home);
  ensureDir(home);
  const file = configPath(opts.home);
  writeAtomic(file, YAML.stringify(config));
  return file;
}
