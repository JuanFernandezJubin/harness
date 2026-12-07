import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getAgentContract, listAgentContracts } from "./agents.js";
import { buildContextPack, buildProjectContext } from "./context.js";
import {
  convertProposalToStory,
  proposeImprovements,
} from "./improve.js";
import {
  getMemoryContext,
  getMemoryStatus,
  memoryDoctor,
  saveMemory,
  searchMemory,
} from "./memory.js";
import {
  assertWriteAllowed,
  resolveMcpPolicy,
  type McpPolicy,
} from "./mcp-permissions.js";
import { getPromotionPolicy } from "./policy.js";
import { findProject, listProjects, loadRegistry } from "./registry.js";
import { endSession, startSession } from "./session.js";
import {
  claimStory,
  clearBlocker,
  createStory,
  getStory,
  listStories,
  reviewStory,
  setBlocker,
  transitionStory,
  writeStoryReport,
} from "./story.js";
import { runValidation } from "./validate.js";
import { getWorkflowStatus, prepareAssistedWork } from "./workflow.js";

function text(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function wrapWrite<T>(
  policy: McpPolicy,
  toolName: string,
  fn: () => T,
): ReturnType<typeof text> {
  assertWriteAllowed(policy, toolName);
  return text(fn());
}

export function createAdhMcpServer(opts: {
  home?: string;
  writes?: boolean;
} = {}): { server: McpServer; policy: McpPolicy } {
  const home = opts.home;
  const policy = resolveMcpPolicy({ writes: opts.writes });
  const server = new McpServer({
    name: "adh",
    version: "0.1.0",
  });

  server.registerTool(
    "harness_project_list",
    { description: "List registered ADH projects", inputSchema: {} },
    async () => text({ projects: listProjects({ home }), mcp_access: policy.access }),
  );

  server.registerTool(
    "harness_project_show",
    {
      description: "Show registry entry for one project",
      inputSchema: { project_id: z.string() },
    },
    async ({ project_id }) => {
      const registry = loadRegistry({ home });
      const project = findProject(registry, project_id);
      if (!project) throw new Error(`unknown project: ${project_id}`);
      return text({ project, defaults: registry.defaults });
    },
  );

  server.registerTool(
    "harness_project_status",
    {
      description: "Show status and document map for a project",
      inputSchema: { project_id: z.string() },
    },
    async ({ project_id }) => text(buildProjectContext(project_id, { home })),
  );

  server.registerTool(
    "harness_project_context",
    {
      description: "Build a progressive context pack for a task/story",
      inputSchema: {
        project_id: z.string(),
        task: z.enum(["research", "story", "implementation", "bugfix"]).optional(),
        story_id: z.string().optional(),
      },
    },
    async ({ project_id, task, story_id }) =>
      text(buildContextPack(project_id, { home, task, storyId: story_id })),
  );

  server.registerTool(
    "harness_backlog_list",
    {
      description: "List user stories for a project",
      inputSchema: {
        project_id: z.string(),
        status: z
          .enum(["pending", "in_progress", "review", "rework", "done"])
          .optional(),
      },
    },
    async ({ project_id, status }) =>
      text({ stories: listStories(project_id, { home, status }) }),
  );

  server.registerTool(
    "harness_story_get",
    {
      description: "Get one user story JSON",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
      },
    },
    async ({ project_id, story_id }) =>
      text({ story: getStory(project_id, story_id, { home }) }),
  );

  server.registerTool(
    "harness_workflow_status",
    {
      description: "Assisted orchestrator next-action recommendation",
      inputSchema: { project_id: z.string() },
    },
    async ({ project_id }) => text(getWorkflowStatus(project_id, { home })),
  );

  server.registerTool(
    "harness_workflow_prepare",
    {
      description: "Prepare assisted work pack for a story and role",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
        role: z.string().optional(),
        task: z.string().optional(),
      },
    },
    async ({ project_id, story_id, role, task }) =>
      text(prepareAssistedWork(project_id, story_id, { home, role, task })),
  );

  server.registerTool(
    "harness_agents_list",
    {
      description: "List agent role contracts and permissions",
      inputSchema: {},
    },
    async () => text({ roles: listAgentContracts() }),
  );

  server.registerTool(
    "harness_agents_show",
    {
      description: "Show one agent role contract",
      inputSchema: { role: z.string() },
    },
    async ({ role }) => text(getAgentContract(role)),
  );

  server.registerTool(
    "harness_git_policy",
    {
      description: "Show promotion/PR policy (never auto push/merge)",
      inputSchema: { project_id: z.string() },
    },
    async ({ project_id }) => text(getPromotionPolicy(project_id, { home })),
  );

  server.registerTool(
    "harness_memory_status",
    { description: "Engram availability / degraded mode", inputSchema: {} },
    async () => text(getMemoryStatus()),
  );

  server.registerTool(
    "harness_memory_search",
    {
      description:
        "Search Engram memories for one project_id (strict project filter; repo wins on conflicts)",
      inputSchema: {
        project_id: z.string(),
        query: z.string(),
        limit: z.number().optional(),
        type: z.string().optional(),
      },
    },
    async ({ project_id, query, limit, type }) =>
      text(searchMemory(project_id, query, { limit, type })),
  );

  server.registerTool(
    "harness_memory_context",
    {
      description: "Load project-scoped Engram context pack for session start",
      inputSchema: {
        project_id: z.string(),
        query: z.string().optional(),
      },
    },
    async ({ project_id, query }) =>
      text(getMemoryContext(project_id, { query })),
  );

  server.registerTool(
    "harness_memory_doctor",
    {
      description: "Run Engram doctor diagnostics (JSON from CLI when available)",
      inputSchema: {
        project_id: z.string().optional(),
      },
    },
    async ({ project_id }) => text(memoryDoctor(project_id)),
  );

  server.registerTool(
    "harness_memory_save",
    {
      description:
        "Save a project-scoped Engram observation (write). Requires --writes.",
      inputSchema: {
        project_id: z.string(),
        title: z.string(),
        content: z.string(),
        type: z
          .enum([
            "decision",
            "architecture",
            "bugfix",
            "pattern",
            "config",
            "discovery",
            "learning",
            "manual",
          ])
          .optional(),
        topic_key: z.string().optional(),
      },
    },
    async ({ project_id, title, content, type, topic_key }) =>
      wrapWrite(policy, "harness_memory_save", () =>
        saveMemory({
          project_id,
          title,
          content,
          type,
          topic_key,
          scope: "project",
        }),
      ),
  );

  server.registerTool(
    "harness_validation_run",
    {
      description:
        "Run project validation profile. Executes real commands unless dry_run=true.",
      inputSchema: {
        project_id: z.string(),
        profile: z.string().optional(),
        story_id: z.string().optional(),
        dry_run: z.boolean().optional(),
      },
    },
    async ({ project_id, profile, story_id, dry_run }) =>
      text(
        runValidation(project_id, {
          home,
          profile,
          storyId: story_id,
          dryRun: dry_run === true,
        }),
      ),
  );

  // --- write tools (require --writes / ADH_MCP_WRITES=1) ---

  server.registerTool(
    "harness_story_create",
    {
      description: "Create a user story (write)",
      inputSchema: {
        project_id: z.string(),
        title: z.string(),
        user_story: z.string(),
        priority: z.enum(["critical", "high", "medium", "low"]),
        acceptance: z.string(),
        depends_on: z.array(z.string()).optional(),
      },
    },
    async (args) =>
      wrapWrite(policy, "harness_story_create", () => ({
        story: createStory(
          args.project_id,
          {
            title: args.title,
            user_story: args.user_story,
            priority: args.priority,
            acceptance_criteria: [
              { id: "AC-1", then: args.acceptance, required: true },
            ],
            depends_on: args.depends_on ?? [],
          },
          { home },
        ),
      })),
  );

  server.registerTool(
    "harness_story_claim",
    {
      description: "Claim a story for an agent (write)",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
        agent: z.string(),
      },
    },
    async ({ project_id, story_id, agent }) =>
      wrapWrite(policy, "harness_story_claim", () => ({
        story: claimStory(project_id, story_id, agent, { home }),
      })),
  );

  server.registerTool(
    "harness_story_transition",
    {
      description: "Transition story status (write). done requires validation+review gates.",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
        to: z.enum(["in_progress", "review", "rework", "done"]),
      },
    },
    async ({ project_id, story_id, to }) =>
      wrapWrite(policy, "harness_story_transition", () => ({
        story: transitionStory(project_id, story_id, to, { home }),
      })),
  );

  server.registerTool(
    "harness_story_report",
    {
      description: "Write current implementation report for a story (write)",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
        summary: z.string(),
        agent: z.string().optional(),
        paths: z.array(z.string()).optional(),
      },
    },
    async ({ project_id, story_id, summary, agent, paths }) =>
      wrapWrite(policy, "harness_story_report", () =>
        writeStoryReport(
          project_id,
          story_id,
          { summary, agent, changed_paths: paths ?? [] },
          { home },
        ),
      ),
  );

  server.registerTool(
    "harness_story_blocker",
    {
      description: "Set or clear a story blocker (write). Does not add new statuses.",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
        action: z.enum(["set", "clear"]),
        reason: z.string().optional(),
      },
    },
    async ({ project_id, story_id, action, reason }) =>
      wrapWrite(policy, "harness_story_blocker", () => {
        if (action === "set") {
          if (!reason) throw new Error("reason required when action=set");
          return { story: setBlocker(project_id, story_id, reason, { home }) };
        }
        return { story: clearBlocker(project_id, story_id, { home }) };
      }),
  );

  server.registerTool(
    "harness_story_review",
    {
      description: "Independent review of a story (write). Reviewer must differ from implementer.",
      inputSchema: {
        project_id: z.string(),
        story_id: z.string(),
        by: z.string(),
        verdict: z.enum(["approved", "changes_requested"]),
        notes: z.string().optional(),
      },
    },
    async ({ project_id, story_id, by, verdict, notes }) =>
      wrapWrite(policy, "harness_story_review", () => ({
        story: reviewStory(project_id, story_id, { by, verdict, notes }, { home }),
      })),
  );

  server.registerTool(
    "harness_session_start",
    {
      description: "Start a project session record (write)",
      inputSchema: {
        project_id: z.string(),
        task: z.enum(["research", "story", "implementation", "bugfix"]).optional(),
        story_id: z.string().optional(),
      },
    },
    async ({ project_id, task, story_id }) =>
      wrapWrite(policy, "harness_session_start", () => ({
        session: startSession(project_id, { home, task, storyId: story_id }),
      })),
  );

  server.registerTool(
    "harness_session_end",
    {
      description: "End a project session record (write)",
      inputSchema: {
        project_id: z.string(),
        session_id: z.string(),
        summary: z.string().optional(),
      },
    },
    async ({ project_id, session_id, summary }) =>
      wrapWrite(policy, "harness_session_end", () => ({
        session: endSession(project_id, session_id, { home, summary }),
      })),
  );

  server.registerTool(
    "harness_improve_propose",
    {
      description: "Create improvement proposals from metrics signals (write)",
      inputSchema: {
        project_id: z.string(),
        stale_hours: z.number().optional(),
      },
    },
    async ({ project_id, stale_hours }) =>
      wrapWrite(policy, "harness_improve_propose", () =>
        proposeImprovements(project_id, {
          home,
          staleHours: stale_hours,
        }),
      ),
  );

  server.registerTool(
    "harness_improve_convert",
    {
      description: "Convert an IMP-* proposal into a user story (write)",
      inputSchema: {
        project_id: z.string(),
        proposal_id: z.string(),
      },
    },
    async ({ project_id, proposal_id }) =>
      wrapWrite(policy, "harness_improve_convert", () =>
        convertProposalToStory(project_id, proposal_id, { home }),
      ),
  );

  return { server, policy };
}

export async function serveMcp(opts: {
  home?: string;
  writes?: boolean;
} = {}): Promise<void> {
  const { server, policy } = createAdhMcpServer(opts);
  process.stderr.write(`adh mcp serve mode=${policy.access}\n`);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
