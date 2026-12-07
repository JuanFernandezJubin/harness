import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface MemoryStatus {
  provider: string;
  available: boolean;
  mode: "engram" | "degraded";
  details: string;
}

/** Engram is used via MCP in agents. CLI only detects availability and degrades. */
export function getMemoryStatus(): MemoryStatus {
  const engramDir = path.join(os.homedir(), ".engram");
  if (fs.existsSync(engramDir)) {
    return {
      provider: "engram",
      available: true,
      mode: "engram",
      details: `Engram data dir present at ${engramDir}. Use MCP tools from the agent runtime; CLI stays file-first.`,
    };
  }
  return {
    provider: "engram",
    available: false,
    mode: "degraded",
    details:
      "Engram not detected (~/.engram missing). Harness continues with repository files only.",
  };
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
