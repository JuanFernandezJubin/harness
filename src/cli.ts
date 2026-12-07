#!/usr/bin/env node
import fs from "node:fs";
import { bootstrapProject } from "./bootstrap.js";
import { buildContextPack, buildProjectContext } from "./context.js";
import { runDoctor } from "./doctor.js";
import { runSetup } from "./setup.js";
import {
  getMemoryContext,
  getMemoryStatus,
  memoryDoctor,
  saveMemory,
  searchMemory,
  type MemoryType,
} from "./memory.js";
import { adhHome, registryPath } from "./paths.js";
import {
  addProject,
  findProject,
  listProjects,
  loadRegistry,
  validateProjectPath,
} from "./registry.js";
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
import type { Priority, StoryStatus } from "./types.js";
import { runValidation } from "./validate.js";
import { getAgentContract, listAgentContracts } from "./agents.js";
import { createFeatureBranch, inspectGit } from "./gitops.js";
import {
  convertProposalToStory,
  listProposals,
  proposeImprovements,
} from "./improve.js";
import { collectMetrics } from "./metrics.js";
import { serveMcp } from "./mcp.js";
import {
  assertHumanApproval,
  assertPrTargetAllowed,
  getPromotionPolicy,
} from "./policy.js";
import { inspectRecovery } from "./recover.js";
import { getWorkflowStatus, prepareAssistedWork } from "./workflow.js";

function printJson(data: unknown): void {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

function usage(): never {
  process.stdout.write(`adh — AI Development Harness

Usage:
  adh doctor [--home <path>] [--json]
  adh setup [--check] [--cursor-mcp <path>] [--no-writes] [--home <path>] [--json]
  adh memory status [--json]
  adh memory search <project-id> --query <text> [--limit N] [--type <t>] [--json]
  adh memory context <project-id> [--query <text>] [--json]
  adh memory save <project-id> --title <t> --content <text> [--type <t>] [--topic <key>] [--json]
  adh memory doctor [project-id] [--json]
  adh init [--home <path>] [--json]

  adh project list|show|add|init|status ...
  adh context build <project-id> [--task research|story|implementation|bugfix] [--story <id>] [--home] [--json]

  adh session start <project-id> [--task <t>] [--story <id>] [--home] [--json]
  adh session end <project-id> <session-id> [--summary <text>] [--home] [--json]

  adh backlog list <project-id> [--status <s>] [--priority <p>] [--home] [--json]
  adh story show|create|claim|transition|report|blocker|review ...

  adh validate <project-id> [--profile <name>] [--story <id>] [--dry-run] [--home] [--json]
  adh workflow status <project-id> [--home] [--json]
  adh workflow prepare <project-id> <story-id> [--role <r>] [--task <t>] [--home] [--json]
  adh agents list [--json]
  adh agents show <role> [--json]
  adh mcp serve [--writes] [--home <path>]
  adh git status <project-id> [--home] [--json]
  adh git feature <project-id> --name <feature/x> [--worktree <path>] [--home] [--json]
  adh git policy <project-id> [--home] [--json]
  adh git check-target <project-id> --target <branch> [--home] [--json]
  adh git require-approval <action> [--approved] [--json]
  adh metrics <project-id> [--stale-hours <n>] [--home] [--json]
  adh recover status <project-id> [--stale-hours <n>] [--home] [--json]
  adh improve propose <project-id> [--stale-hours <n>] [--home] [--json]
  adh improve list <project-id> [--home] [--json]
  adh improve convert <project-id> <imp-id> [--home] [--json]

Env:
  ADH_HOME   Override global config directory (default: ~/.adh)
`);
  process.exit(1);
}

function flagValue(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(name);
}

function fail(message: string, code = 1): never {
  process.stderr.write(`error: ${message}\n`);
  process.exit(code);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") usage();

  const cmd = argv[0];
  const home = flagValue(argv, "--home");
  const asJson = hasFlag(argv, "--json");

  if (cmd === "doctor") {
    const checks = runDoctor({ home });
    const ok = checks.every((c) => c.ok);
    if (asJson) printJson({ ok, checks, home: adhHome(home), registry: registryPath(home) });
    else {
      for (const check of checks) {
        process.stdout.write(`${check.ok ? "PASS" : "FAIL"}  ${check.id}: ${check.message}\n`);
      }
      process.stdout.write(`\n${ok ? "doctor ok" : "doctor found issues"}\n`);
      if (!ok) {
        process.stdout.write("hint: npx tsx src/cli.ts setup\n");
      }
    }
    process.exit(ok ? 0 : 2);
  }

  if (cmd === "setup") {
    try {
      const report = runSetup({
        home,
        cursorMcpPath: flagValue(argv, "--cursor-mcp"),
        apply: !hasFlag(argv, "--check"),
        writes: !hasFlag(argv, "--no-writes"),
      });
      if (asJson) printJson(report);
      else {
        process.stdout.write(`config: ${report.config_path}\n`);
        for (const action of report.actions) process.stdout.write(`- ${action}\n`);
        for (const check of report.checks) {
          process.stdout.write(`${check.ok ? "PASS" : "FAIL"}  ${check.id}: ${check.message}\n`);
        }
        process.stdout.write(
          report.ok
            ? "\nsetup ok — reiniciá/recargá MCP en Cursor si hace falta\n"
            : "\nsetup incomplete\n",
        );
      }
      process.exit(report.ok ? 0 : 2);
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  }

  if (cmd === "memory") {
    const sub = argv[1];
    if (sub === "status") {
      const status = getMemoryStatus();
      if (asJson) printJson(status);
      else process.stdout.write(`${status.mode}: ${status.details}\n`);
      return;
    }
    if (sub === "search") {
      const projectId = argv[2];
      const query = flagValue(argv, "--query");
      if (!projectId || !query) fail("memory search requires <project-id> --query <text>");
      try {
        const result = searchMemory(projectId, query, {
          limit: Number(flagValue(argv, "--limit") ?? "10"),
          type: flagValue(argv, "--type"),
        });
        if (asJson) printJson(result);
        else if (!result.hits.length) {
          process.stdout.write(
            result.degraded_reason
              ? `degraded: ${result.degraded_reason}\n`
              : "(no hits)\n",
          );
        } else {
          for (const hit of result.hits) {
            process.stdout.write(
              `#${hit.id}\t${hit.type}\t${hit.title}\tproject=${hit.project}\n`,
            );
          }
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "context") {
      const projectId = argv[2];
      if (!projectId) fail("project id required");
      try {
        const result = getMemoryContext(projectId, {
          query: flagValue(argv, "--query"),
        });
        if (asJson) printJson(result);
        else {
          process.stdout.write(`mode=${result.mode} hits=${result.hits.length}\n`);
          process.stdout.write(`${result.note}\n`);
          for (const hit of result.hits) {
            process.stdout.write(`- #${hit.id} ${hit.title}\n`);
          }
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "save") {
      const projectId = argv[2];
      const title = flagValue(argv, "--title");
      const content = flagValue(argv, "--content");
      if (!projectId || !title || !content) {
        fail("memory save requires <project-id> --title --content");
      }
      try {
        const result = saveMemory({
          project_id: projectId,
          title,
          content,
          type: (flagValue(argv, "--type") as MemoryType | undefined) ?? "manual",
          topic_key: flagValue(argv, "--topic"),
        });
        if (asJson) printJson(result);
        else {
          process.stdout.write(
            result.ok
              ? `saved '${result.title}' to project ${result.project_id}\n`
              : `not saved (${result.degraded_reason ?? result.output})\n`,
          );
        }
        process.exit(result.ok ? 0 : 2);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
    }
    if (sub === "doctor") {
      const projectId = argv[2];
      const result = memoryDoctor(projectId);
      if (asJson) printJson(result);
      else process.stdout.write(`${result.output || result.degraded_reason || ""}\n`);
      process.exit(result.ok ? 0 : 2);
    }
    usage();
  }

  if (cmd === "init") {
    const homeDir = adhHome(home);
    fs.mkdirSync(homeDir, { recursive: true });
    if (asJson) printJson({ ok: true, home: homeDir, registry: registryPath(home) });
    else process.stdout.write(`ADH home ready: ${homeDir}\nregistry path: ${registryPath(home)}\n`);
    return;
  }

  if (cmd === "project") {
    const sub = argv[1];
    if (!sub) usage();

    if (sub === "list") {
      const projects = listProjects({ home });
      if (asJson) printJson({ projects });
      else if (!projects.length) process.stdout.write("(no projects registered)\n");
      else {
        for (const p of projects) {
          process.stdout.write(
            `${p.id}\t${p.name}\t${p.path}\t${p.enabled === false ? "disabled" : "enabled"}\n`,
          );
        }
      }
      return;
    }

    if (sub === "show") {
      const id = argv[2];
      if (!id) fail("project id required");
      const registry = loadRegistry({ home });
      const project = findProject(registry, id);
      if (!project) fail(`unknown project: ${id}`);
      if (asJson) printJson({ project, defaults: registry.defaults });
      else {
        process.stdout.write(`${project.name} (${project.id})\n`);
        process.stdout.write(`path: ${project.path}\n`);
        process.stdout.write(`config: ${project.config_file}\n`);
      }
      return;
    }

    if (sub === "add") {
      const id = flagValue(argv, "--id");
      const projectPath = flagValue(argv, "--path");
      if (!id || !projectPath) fail("project add requires --id and --path");
      try {
        const { registry, file } = addProject(
          {
            id,
            name: flagValue(argv, "--name") ?? id,
            description: flagValue(argv, "--description") ?? "",
            path: projectPath,
          },
          { home },
        );
        const project = findProject(registry, id)!;
        if (asJson) printJson({ ok: true, file, project });
        else process.stdout.write(`registered ${project.id} -> ${project.path}\nregistry: ${file}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "init") {
      const id = argv[2];
      if (!id) fail("project id required");
      const project = findProject(loadRegistry({ home }), id);
      if (!project) fail(`unknown project: ${id}`);
      try {
        const result = bootstrapProject(project);
        if (asJson) printJson({ ok: true, ...result });
        else {
          process.stdout.write(`bootstrapped ${project.id} at ${result.projectPath}\n`);
          process.stdout.write(`created: ${result.created.length}\nskipped: ${result.skipped.length}\n`);
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "status") {
      const id = argv[2];
      if (!id) fail("project id required");
      try {
        const ctx = buildProjectContext(id, { home });
        const pathCheck = validateProjectPath(ctx.project.path);
        const payload = {
          project: ctx.project,
          path_ok: pathCheck.ok,
          path_issues: pathCheck.issues,
          exists: ctx.exists,
          config_error: ctx.configError,
          documents: ctx.documents,
        };
        if (asJson) printJson(payload);
        else {
          process.stdout.write(`project: ${ctx.project.id}\n`);
          process.stdout.write(`path: ${ctx.project.path} (${pathCheck.ok ? "ok" : "INVALID"})\n`);
          process.stdout.write(`AGENTS.md: ${ctx.exists.agentsMd}\n`);
          process.stdout.write(`config: ${ctx.configError ?? "ok"}\n`);
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    usage();
  }

  if (cmd === "context" && argv[1] === "build") {
    const id = argv[2];
    if (!id) fail("project id required");
    try {
      const pack = buildContextPack(id, {
        home,
        task: flagValue(argv, "--task"),
        storyId: flagValue(argv, "--story"),
      });
      if (asJson) printJson(pack);
      else {
        process.stdout.write(`# Context pack ${pack.project.id} (${pack.task})\n`);
        process.stdout.write(`read now:\n`);
        for (const doc of pack.read_now) process.stdout.write(`- [${doc.role}] ${doc.path}\n`);
        process.stdout.write(`read if needed:\n`);
        for (const doc of pack.read_if_needed) process.stdout.write(`- [${doc.role}] ${doc.path}\n`);
        process.stdout.write(`active stories: ${pack.active_stories.length}\n`);
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
    return;
  }

  if (cmd === "session") {
    const sub = argv[1];
    if (sub === "start") {
      const id = argv[2];
      if (!id) fail("project id required");
      try {
        const session = startSession(id, {
          home,
          task: flagValue(argv, "--task"),
          storyId: flagValue(argv, "--story"),
        });
        if (asJson) printJson({ session });
        else process.stdout.write(`started ${session.session_id} (memory=${session.memory_mode})\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "end") {
      const id = argv[2];
      const sessionId = argv[3];
      if (!id || !sessionId) fail("session end requires <project-id> <session-id>");
      try {
        const session = endSession(id, sessionId, {
          home,
          summary: flagValue(argv, "--summary"),
        });
        if (asJson) printJson({ session });
        else process.stdout.write(`closed ${session.session_id}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    usage();
  }

  if (cmd === "backlog" && argv[1] === "list") {
    const projectId = argv[2];
    if (!projectId) fail("project id required");
    try {
      const stories = listStories(projectId, {
        home,
        status: flagValue(argv, "--status") as StoryStatus | undefined,
        priority: flagValue(argv, "--priority") as Priority | undefined,
      });
      if (asJson) printJson({ stories });
      else if (!stories.length) process.stdout.write("(no stories)\n");
      else {
        for (const s of stories) {
          process.stdout.write(
            `${s.id}\t${s.priority}\t${s.status}\t${s.title}\t${s.assigned_to ?? "-"}\n`,
          );
        }
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
    return;
  }

  if (cmd === "story") {
    const sub = argv[1];
    if (sub === "show") {
      const projectId = argv[2];
      const storyId = argv[3];
      if (!projectId || !storyId) fail("story show requires <project-id> <story-id>");
      try {
        const story = getStory(projectId, storyId, { home });
        if (asJson) printJson({ story });
        else process.stdout.write(`${JSON.stringify(story, null, 2)}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "create") {
      const projectId = argv[2];
      if (!projectId) fail("project id required");
      const title = flagValue(argv, "--title");
      const userStory = flagValue(argv, "--story");
      const priority = flagValue(argv, "--priority") as Priority | undefined;
      const ac = flagValue(argv, "--ac");
      const depends = flagValue(argv, "--depends-on");
      if (!title || !userStory || !priority || !ac) {
        fail("story create requires --title --story --priority --ac");
      }
      if (!["critical", "high", "medium", "low"].includes(priority)) {
        fail("priority must be critical|high|medium|low");
      }
      try {
        const story = createStory(
          projectId,
          {
            title,
            user_story: userStory,
            priority,
            acceptance_criteria: [{ id: "AC-1", then: ac, required: true }],
            depends_on: depends ? depends.split(",").map((s) => s.trim()).filter(Boolean) : [],
          },
          { home },
        );
        if (asJson) printJson({ story });
        else process.stdout.write(`created ${story.id}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "claim") {
      const projectId = argv[2];
      const storyId = argv[3];
      const agent = flagValue(argv, "--agent");
      if (!projectId || !storyId || !agent) {
        fail("story claim requires <project-id> <story-id> --agent <name>");
      }
      try {
        const story = claimStory(projectId, storyId, agent, { home });
        if (asJson) printJson({ story });
        else process.stdout.write(`claimed ${story.id} -> ${story.assigned_to} (${story.status})\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "transition") {
      const projectId = argv[2];
      const storyId = argv[3];
      const to = flagValue(argv, "--to") as StoryStatus | undefined;
      if (!projectId || !storyId || !to) {
        fail("story transition requires <project-id> <story-id> --to <status>");
      }
      try {
        const story = transitionStory(projectId, storyId, to, { home });
        if (asJson) printJson({ story });
        else process.stdout.write(`${story.id} -> ${story.status}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "report") {
      const projectId = argv[2];
      const storyId = argv[3];
      const summary = flagValue(argv, "--summary");
      if (!projectId || !storyId || !summary) {
        fail("story report requires <project-id> <story-id> --summary <text>");
      }
      try {
        const result = writeStoryReport(
          projectId,
          storyId,
          {
            summary,
            agent: flagValue(argv, "--agent"),
            changed_paths: (flagValue(argv, "--paths") ?? "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          },
          { home },
        );
        if (asJson) printJson(result);
        else process.stdout.write(`report ${result.path}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "blocker") {
      const projectId = argv[2];
      const storyId = argv[3];
      const action = argv[4];
      if (!projectId || !storyId || !action) {
        fail("story blocker requires <project-id> <story-id> set|clear");
      }
      try {
        if (action === "set") {
          const reason = flagValue(argv, "--reason");
          if (!reason) fail("--reason required");
          const story = setBlocker(projectId, storyId, reason, { home });
          if (asJson) printJson({ story });
          else process.stdout.write(`blocked ${story.id}: ${reason}\n`);
        } else if (action === "clear") {
          const story = clearBlocker(projectId, storyId, { home });
          if (asJson) printJson({ story });
          else process.stdout.write(`cleared blocker on ${story.id}\n`);
        } else fail("blocker action must be set|clear");
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (sub === "review") {
      const projectId = argv[2];
      const storyId = argv[3];
      const by = flagValue(argv, "--by");
      const verdict = flagValue(argv, "--verdict") as
        | "approved"
        | "changes_requested"
        | undefined;
      if (!projectId || !storyId || !by || !verdict) {
        fail("story review requires <project-id> <story-id> --by <name> --verdict approved|changes_requested");
      }
      if (!["approved", "changes_requested"].includes(verdict)) {
        fail("verdict must be approved|changes_requested");
      }
      try {
        const story = reviewStory(
          projectId,
          storyId,
          { by, verdict, notes: flagValue(argv, "--notes") },
          { home },
        );
        if (asJson) printJson({ story });
        else process.stdout.write(`${story.id} review=${verdict} by ${by} status=${story.status}\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    usage();
  }

  if (cmd === "validate") {
    const projectId = argv[1];
    if (!projectId) fail("project id required");
    try {
      const result = runValidation(projectId, {
        home,
        profile: flagValue(argv, "--profile"),
        storyId: flagValue(argv, "--story"),
        dryRun: hasFlag(argv, "--dry-run"),
      });
      if (asJson) printJson(result);
      else {
        process.stdout.write(
          `${result.validation_id} status=${result.status} passes=${result.passes}\n`,
        );
        for (const step of result.steps) {
          process.stdout.write(`  ${step.status}\t${step.id}\t${step.command ?? ""}\n`);
        }
        process.stdout.write(`report: ${result.report_path}\n`);
      }
      process.exit(result.passes ? 0 : 2);
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  }

  if (cmd === "mcp" && argv[1] === "serve") {
    await serveMcp({ home, writes: hasFlag(argv, "--writes") });
    return;
  }

  if (cmd === "metrics") {
    const projectId = argv[1];
    if (!projectId) fail("project id required");
    const staleHours = Number(flagValue(argv, "--stale-hours") ?? "24");
    try {
      const metrics = collectMetrics(projectId, { home, staleHours });
      if (asJson) printJson(metrics);
      else {
        process.stdout.write(`project: ${metrics.project_id}\n`);
        process.stdout.write(`stories: ${metrics.stories.total}\n`);
        process.stdout.write(
          `validations: passed=${metrics.validations.passed} failed=${metrics.validations.failed}\n`,
        );
        for (const signal of metrics.signals) process.stdout.write(`- ${signal}\n`);
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
    return;
  }

  if (cmd === "recover" && argv[1] === "status") {
    const projectId = argv[2];
    if (!projectId) fail("project id required");
    const staleHours = Number(flagValue(argv, "--stale-hours") ?? "24");
    try {
      const report = inspectRecovery(projectId, { home, staleHours });
      if (asJson) printJson(report);
      else {
        process.stdout.write(`${report.note}\n`);
        if (!report.items.length) process.stdout.write("(nothing to recover)\n");
        for (const item of report.items) {
          process.stdout.write(`[${item.kind}] ${item.id}: ${item.detail}\n  -> ${item.recommended}\n`);
        }
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
    return;
  }

  if (cmd === "improve") {
    const sub = argv[1];
    if (sub === "propose") {
      const projectId = argv[2];
      if (!projectId) fail("project id required");
      const staleHours = Number(flagValue(argv, "--stale-hours") ?? "24");
      try {
        const result = proposeImprovements(projectId, { home, staleHours });
        if (asJson) printJson(result);
        else if (!result.proposals.length) {
          process.stdout.write("no improvement proposals from current signals\n");
        } else {
          for (const p of result.proposals) {
            process.stdout.write(`${p.id}\t${p.title}\n`);
          }
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "list") {
      const projectId = argv[2];
      if (!projectId) fail("project id required");
      try {
        const proposals = listProposals(projectId, { home });
        if (asJson) printJson({ proposals });
        else if (!proposals.length) process.stdout.write("(no proposals)\n");
        else {
          for (const p of proposals) {
            process.stdout.write(`${p.id}\t${p.status}\t${p.title}\t${p.story_id ?? "-"}\n`);
          }
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "convert") {
      const projectId = argv[2];
      const proposalId = argv[3];
      if (!projectId || !proposalId) {
        fail("improve convert requires <project-id> <imp-id>");
      }
      try {
        const result = convertProposalToStory(projectId, proposalId, { home });
        if (asJson) printJson(result);
        else {
          process.stdout.write(
            `converted ${result.proposal.id} -> ${result.story.id}\n`,
          );
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    usage();
  }

  if (cmd === "agents") {
    const sub = argv[1];
    if (sub === "list") {
      const roles = listAgentContracts();
      if (asJson) printJson({ roles });
      else {
        for (const role of roles) {
          process.stdout.write(
            `${role.id}\twrite=${role.permissions.write_code}\t${role.title}\n`,
          );
        }
      }
      return;
    }
    if (sub === "show") {
      const role = argv[2];
      if (!role) fail("agents show requires <role>");
      try {
        const contract = getAgentContract(role);
        if (asJson) printJson(contract);
        else {
          process.stdout.write(`${contract.id} — ${contract.title}\n`);
          process.stdout.write(`may: ${contract.may.join("; ")}\n`);
          process.stdout.write(`may_not: ${contract.may_not.join("; ")}\n`);
          process.stdout.write(
            `perms: write_code=${contract.permissions.write_code} approve_own=${contract.permissions.approve_own_work} push_or_merge=${contract.permissions.push_or_merge}\n`,
          );
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    usage();
  }

  if (cmd === "git") {
    const sub = argv[1];
    if (sub === "status") {
      const projectId = argv[2];
      if (!projectId) fail("project id required");
      try {
        const status = inspectGit(projectId, { home });
        if (asJson) printJson(status);
        else {
          process.stdout.write(
            `${status.project_id} branch=${status.branch} clean=${status.clean} staging_exists=${status.staging_exists} staging_synced=${status.staging_synced}\n`,
          );
          for (const line of status.porcelain) process.stdout.write(`  ${line}\n`);
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "feature") {
      const projectId = argv[2];
      const name = flagValue(argv, "--name");
      if (!projectId || !name) fail("git feature requires <project-id> --name <branch>");
      try {
        const result = createFeatureBranch(projectId, name, {
          home,
          worktreePath: flagValue(argv, "--worktree"),
        });
        if (asJson) printJson(result);
        else {
          process.stdout.write(
            `created ${result.branch} from origin/staging (${result.base.slice(0, 7)})\n`,
          );
          if (result.worktree) process.stdout.write(`worktree: ${result.worktree}\n`);
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "policy") {
      const projectId = argv[2];
      if (!projectId) fail("git policy requires <project-id>");
      try {
        const policy = getPromotionPolicy(projectId, { home });
        if (asJson) printJson(policy);
        else {
          process.stdout.write(
            `${projectId} auto_push=${policy.auto_push} auto_merge=${policy.auto_merge} default_pr=${policy.default_pr_target}\n`,
          );
          process.stdout.write(
            `allowed_pr_targets: ${policy.allowed_pr_targets.join(", ")}\n`,
          );
          process.stdout.write(
            `require_human_approval: ${policy.require_human_approval.join(", ")}\n`,
          );
          for (const step of policy.promotion_path) {
            process.stdout.write(
              `  ${step.from} -> ${step.to} automated=${step.automated}\n`,
            );
          }
          for (const note of policy.notes) process.stdout.write(`note: ${note}\n`);
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "check-target") {
      const projectId = argv[2];
      const target = flagValue(argv, "--target");
      if (!projectId || !target) {
        fail("git check-target requires <project-id> --target <branch>");
      }
      try {
        const policy = getPromotionPolicy(projectId, { home });
        assertPrTargetAllowed(target, policy);
        if (asJson) printJson({ ok: true, target, policy });
        else process.stdout.write(`ok: ${target} allowed\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "require-approval") {
      const action = argv[2] as
        | "push"
        | "merge"
        | "deploy"
        | "force_push"
        | "reset_hard"
        | undefined;
      if (!action) fail("git require-approval requires <action>");
      try {
        assertHumanApproval(action, { humanApproved: hasFlag(argv, "--approved") });
        if (asJson) printJson({ ok: true, action, approved: true });
        else process.stdout.write(`ok: ${action} approved\n`);
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    usage();
  }

  if (cmd === "workflow") {
    const sub = argv[1];
    if (sub === "status") {
      const projectId = argv[2];
      if (!projectId) fail("project id required");
      try {
        const status = getWorkflowStatus(projectId, { home });
        if (asJson) printJson(status);
        else {
          process.stdout.write(`project: ${status.project_id}\n`);
          process.stdout.write(`memory: ${status.memory_mode}\n`);
          process.stdout.write(
            `next: ${status.next_action.kind}${status.next_action.story_id ? ` (${status.next_action.story_id})` : ""}\n`,
          );
          process.stdout.write(`${status.next_action.detail}\n`);
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (sub === "prepare") {
      const projectId = argv[2];
      const storyId = argv[3];
      if (!projectId || !storyId) fail("workflow prepare requires <project-id> <story-id>");
      try {
        const pack = prepareAssistedWork(projectId, storyId, {
          home,
          task: flagValue(argv, "--task"),
          role: flagValue(argv, "--role"),
        });
        if (asJson) printJson(pack);
        else {
          process.stdout.write(
            `assisted pack for ${storyId} role=${pack.role.id}\n`,
          );
          process.stdout.write(`next: ${pack.workflow.next_action.detail}\n`);
          for (const cmdLine of pack.suggested_commands) {
            process.stdout.write(`  ${cmdLine}\n`);
          }
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    usage();
  }

  usage();
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
