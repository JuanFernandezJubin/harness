import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { buildContextPack, buildProjectContext } from "./context.js";
import { getMemoryStatus } from "./memory.js";
import { findProject, listProjects, loadRegistry } from "./registry.js";
import { getStory, listStories } from "./story.js";
import { getWorkflowStatus } from "./workflow.js";
import { runValidation } from "./validate.js";

function text(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export async function serveMcp(opts: { home?: string } = {}): Promise<void> {
  const home = opts.home;
  const server = new McpServer({
    name: "adh",
    version: "0.1.0",
  });

  server.registerTool(
    "harness_project_list",
    {
      description: "List registered ADH projects",
      inputSchema: {},
    },
    async () => text({ projects: listProjects({ home }) }),
  );

  server.registerTool(
    "harness_project_status",
    {
      description: "Show status and document map for a project",
      inputSchema: {
        project_id: z.string(),
      },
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
      text(
        buildContextPack(project_id, {
          home,
          task,
          storyId: story_id,
        }),
      ),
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
      inputSchema: {
        project_id: z.string(),
      },
    },
    async ({ project_id }) => text(getWorkflowStatus(project_id, { home })),
  );

  server.registerTool(
    "harness_memory_status",
    {
      description: "Engram availability / degraded mode",
      inputSchema: {},
    },
    async () => text(getMemoryStatus()),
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

  server.registerTool(
    "harness_project_show",
    {
      description: "Show registry entry for one project",
      inputSchema: {
        project_id: z.string(),
      },
    },
    async ({ project_id }) => {
      const registry = loadRegistry({ home });
      const project = findProject(registry, project_id);
      if (!project) throw new Error(`unknown project: ${project_id}`);
      return text({ project, defaults: registry.defaults });
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
