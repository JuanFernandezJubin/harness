import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type MemoryType =
  | "decision"
  | "architecture"
  | "bugfix"
  | "pattern"
  | "config"
  | "discovery"
  | "learning"
  | "manual";

export interface MemoryStatus {
  provider: string;
  available: boolean;
  mode: "engram" | "degraded";
  details: string;
  binary: string | null;
  data_dir: string;
}

export interface MemoryHit {
  id: number | null;
  type: string;
  title: string;
  preview: string;
  project: string;
  scope: string;
  when?: string;
}

export interface MemorySearchResult {
  mode: MemoryStatus["mode"];
  project_id: string;
  query: string;
  hits: MemoryHit[];
  raw?: string;
  degraded_reason?: string;
}

export interface MemorySaveInput {
  project_id: string;
  title: string;
  content: string;
  type?: MemoryType;
  scope?: "project" | "personal";
  topic_key?: string;
}

export interface MemorySaveResult {
  mode: MemoryStatus["mode"];
  ok: boolean;
  project_id: string;
  title: string;
  output: string;
  degraded_reason?: string;
}

export interface MemoryContextResult {
  mode: MemoryStatus["mode"];
  project_id: string;
  text: string;
  hits: MemoryHit[];
  degraded_reason?: string;
  note: string;
}

export type EngramRunner = (
  args: string[],
) => { ok: boolean; stdout: string; stderr: string; status: number | null };

function defaultDataDir(): string {
  return process.env.ENGRAM_DATA_DIR
    ? path.resolve(process.env.ENGRAM_DATA_DIR)
    : path.join(os.homedir(), ".engram");
}

function resolveEngramBinary(): string | null {
  const fromEnv = process.env.ADH_ENGRAM_BIN?.trim();
  if (fromEnv) return fromEnv;
  const which = spawnSync("which", ["engram"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
  const fallback = path.join(os.homedir(), "bin", "engram");
  return fs.existsSync(fallback) ? fallback : null;
}

function stripNoise(text: string): string {
  return text
    .split("\n")
    .filter((line) => !line.includes("Could not check for updates"))
    .join("\n")
    .trim();
}

export function createEngramRunner(binary: string): EngramRunner {
  return (args) => {
    const result = spawnSync(binary, args, {
      encoding: "utf8",
      env: process.env,
    });
    return {
      ok: (result.status ?? 1) === 0,
      stdout: stripNoise(`${result.stdout ?? ""}`),
      stderr: stripNoise(`${result.stderr ?? ""}`),
      status: result.status,
    };
  };
}

/** Parse `engram search` human output into structured hits. */
export function parseEngramSearchOutput(stdout: string): MemoryHit[] {
  const hits: MemoryHit[] = [];
  const blocks = stdout.split(/\n(?=\[\d+\] #)/);
  for (const block of blocks) {
    const header = /\[(\d+)\] #(\d+) \(([^)]+)\) — (.+)/.exec(block);
    if (!header) continue;
    const meta =
      /project:\s*([^\s|]+)\s*\|\s*scope:\s*([^\s]+)/.exec(block) ??
      /project:\s*([^\n]+)/.exec(block);
    const project = meta?.[1]?.trim() ?? "";
    const scope = meta?.[2]?.trim() ?? "project";
    const when = /(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2})/.exec(block)?.[1];
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const preview = lines.slice(1).find((l) => !l.startsWith("20") && !l.includes("project:")) ?? "";
    hits.push({
      id: Number(header[2]),
      type: header[3].trim(),
      title: header[4].trim(),
      preview,
      project,
      scope,
      when,
    });
  }
  return hits;
}

export function filterHitsByProject(
  hits: MemoryHit[],
  projectId: string,
): MemoryHit[] {
  return hits.filter((h) => h.project === projectId);
}

export function assertProjectScoped(
  requestedProjectId: string,
  memoryProjectId: string | null | undefined,
): void {
  if (!memoryProjectId) return;
  if (memoryProjectId !== requestedProjectId) {
    throw new Error(
      `memory project mismatch: requested ${requestedProjectId}, memory tagged ${memoryProjectId}`,
    );
  }
}

export function getMemoryStatus(runner?: EngramRunner): MemoryStatus {
  const data_dir = defaultDataDir();
  const binary = resolveEngramBinary();
  const dirOk = fs.existsSync(data_dir);
  if (!binary) {
    return {
      provider: "engram",
      available: false,
      mode: "degraded",
      details:
        "Engram binary not found. Harness continues with repository files only.",
      binary: null,
      data_dir,
    };
  }
  const probe = (runner ?? createEngramRunner(binary))(["version"]);
  if (!probe.ok && !probe.stdout.includes("engram")) {
    return {
      provider: "engram",
      available: dirOk,
      mode: "degraded",
      details: `Engram binary present but not usable (${probe.stderr || "version failed"}).`,
      binary,
      data_dir,
    };
  }
  return {
    provider: "engram",
    available: true,
    mode: "engram",
    details: dirOk
      ? `Engram CLI ready (${binary}); data dir ${data_dir}`
      : `Engram CLI ready (${binary}); data dir missing (${data_dir}), will be created by Engram on first save`,
    binary,
    data_dir,
  };
}

function withRunner(runner?: EngramRunner): {
  status: MemoryStatus;
  run: EngramRunner;
} {
  const status = getMemoryStatus(runner);
  if (status.mode !== "engram" || !status.binary) {
    return {
      status,
      run: () => ({
        ok: false,
        stdout: "",
        stderr: status.details,
        status: 1,
      }),
    };
  }
  return { status, run: runner ?? createEngramRunner(status.binary) };
}

export function searchMemory(
  projectId: string,
  query: string,
  opts: {
    limit?: number;
    type?: string;
    scope?: "project" | "personal";
    runner?: EngramRunner;
  } = {},
): MemorySearchResult {
  if (!projectId) throw new Error("project_id required for memory search");
  if (!query.trim()) throw new Error("query required");
  const { status, run } = withRunner(opts.runner);
  if (status.mode === "degraded") {
    return {
      mode: "degraded",
      project_id: projectId,
      query,
      hits: [],
      degraded_reason: status.details,
    };
  }
  const args = [
    "search",
    query,
    "--project",
    projectId,
    "--limit",
    String(opts.limit ?? 10),
  ];
  if (opts.type) args.push("--type", opts.type);
  if (opts.scope) args.push("--scope", opts.scope);
  const result = run(args);
  const parsed = parseEngramSearchOutput(result.stdout);
  const hits = filterHitsByProject(parsed, projectId);
  return {
    mode: "engram",
    project_id: projectId,
    query,
    hits,
    raw: result.stdout,
  };
}

export function saveMemory(
  input: MemorySaveInput,
  opts: { runner?: EngramRunner } = {},
): MemorySaveResult {
  if (!input.project_id) throw new Error("project_id required for memory save");
  if (!input.title.trim()) throw new Error("title required");
  if (!input.content.trim()) throw new Error("content required");
  const { status, run } = withRunner(opts.runner);
  if (status.mode === "degraded") {
    return {
      mode: "degraded",
      ok: false,
      project_id: input.project_id,
      title: input.title,
      output: "",
      degraded_reason: status.details,
    };
  }
  const args = [
    "save",
    input.title,
    input.content,
    "--project",
    input.project_id,
    "--scope",
    input.scope ?? "project",
    "--type",
    input.type ?? "manual",
  ];
  if (input.topic_key) args.push("--topic", input.topic_key);
  const result = run(args);
  return {
    mode: "engram",
    ok: result.ok,
    project_id: input.project_id,
    title: input.title,
    output: result.stdout || result.stderr,
  };
}

export function getMemoryContext(
  projectId: string,
  opts: { runner?: EngramRunner; query?: string } = {},
): MemoryContextResult {
  if (!projectId) throw new Error("project_id required for memory context");
  const { status, run } = withRunner(opts.runner);
  const note =
    "Repo files win over memory on conflict. Hits are filtered to this project_id.";
  if (status.mode === "degraded") {
    return {
      mode: "degraded",
      project_id: projectId,
      text: "",
      hits: [],
      degraded_reason: status.details,
      note,
    };
  }

  // Prefer scoped search over raw `engram context` (which can mix projects).
  const query = opts.query?.trim() || projectId;
  const searched = searchMemory(projectId, query, {
    limit: 10,
    runner: opts.runner,
  });

  const context = run(["context", projectId]);
  const raw = context.stdout;
  // Keep only sections/lines that mention this project when possible.
  const filteredText = raw
    .split("\n")
    .filter((line) => {
      const lower = line.toLowerCase();
      if (!lower.includes("project:")) return true;
      return lower.includes(`project: ${projectId}`.toLowerCase());
    })
    .join("\n");

  return {
    mode: "engram",
    project_id: projectId,
    text: filteredText || searched.raw || "",
    hits: searched.hits,
    note,
  };
}

export function memoryDoctor(
  projectId?: string,
  opts: { runner?: EngramRunner } = {},
): { mode: MemoryStatus["mode"]; ok: boolean; output: string; degraded_reason?: string } {
  const { status, run } = withRunner(opts.runner);
  if (status.mode === "degraded") {
    return { mode: "degraded", ok: false, output: "", degraded_reason: status.details };
  }
  const args = ["doctor", "--json"];
  if (projectId) args.push("--project", projectId);
  const result = run(args);
  return {
    mode: "engram",
    ok: result.ok,
    output: result.stdout || result.stderr,
  };
}

export function buildSessionMemorySummary(input: {
  project_id: string;
  session_id: string;
  summary?: string;
  open_stories?: string[];
  documents?: string[];
}): MemorySaveInput {
  return {
    project_id: input.project_id,
    title: `Session ${input.session_id}`,
    type: "learning",
    scope: "project",
    topic_key: `session/${input.session_id}`,
    content: [
      "**What**: Closed ADH session",
      `**Why**: ${input.summary ?? "session end"}`,
      `**Where**: project ${input.project_id}; stories=${(input.open_stories ?? []).join(", ") || "none"}; docs=${(input.documents ?? []).slice(0, 8).join(", ") || "n/a"}`,
      "**Learned**: Repository files remain source of truth; Engram is auxiliary.",
    ].join("\n"),
  };
}
