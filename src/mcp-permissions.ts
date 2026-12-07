export type McpAccess = "read" | "write";

export interface McpPolicy {
  access: McpAccess;
  /** Hard denylist — never exposed even in write mode. */
  deniedTools: string[];
}

const DENIED = [
  "harness_git_push",
  "harness_git_merge",
  "harness_deploy",
  "harness_shell",
] as const;

export function resolveMcpPolicy(opts: {
  writes?: boolean;
  env?: NodeJS.ProcessEnv;
}): McpPolicy {
  const env = opts.env ?? process.env;
  const writes =
    opts.writes === true ||
    env.ADH_MCP_WRITES === "1" ||
    env.ADH_MCP_WRITES === "true";
  return {
    access: writes ? "write" : "read",
    deniedTools: [...DENIED],
  };
}

export function assertWriteAllowed(
  policy: McpPolicy,
  toolName: string,
): void {
  if (policy.deniedTools.includes(toolName)) {
    throw new Error(`tool denied by policy: ${toolName}`);
  }
  if (policy.access !== "write") {
    throw new Error(
      `write tool '${toolName}' disabled; start with --writes or ADH_MCP_WRITES=1`,
    );
  }
}
