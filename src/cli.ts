#!/usr/bin/env node
import fs from "node:fs";
import { bootstrapProject } from "./bootstrap.js";
import { buildProjectContext } from "./context.js";
import { runDoctor } from "./doctor.js";
import {
  addProject,
  findProject,
  listProjects,
  loadRegistry,
  validateProjectPath,
} from "./registry.js";
import { adhHome, registryPath } from "./paths.js";
import {
  claimStory,
  createStory,
  getStory,
  listStories,
  transitionStory,
} from "./story.js";
import type { Priority, StoryStatus } from "./types.js";

function printJson(data: unknown): void {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

function usage(): never {
  process.stdout.write(`adh — AI Development Harness

Usage:
  adh doctor [--home <path>] [--json]
  adh project list [--home <path>] [--json]
  adh project show <project-id> [--home <path>] [--json]
  adh project add --id <id> --path <dir> [--name <name>] [--description <text>] [--home <path>] [--json]
  adh project init <project-id> [--home <path>] [--json]
  adh project status <project-id> [--home <path>] [--json]
  adh context build <project-id> [--home <path>] [--json]
  adh backlog list <project-id> [--status <s>] [--priority <p>] [--home <path>] [--json]
  adh story show <project-id> <story-id> [--home <path>] [--json]
  adh story create <project-id> --title <t> --story <text> --priority <p> --ac <then> [--home <path>] [--json]
  adh story claim <project-id> <story-id> --agent <name> [--home <path>] [--json]
  adh story transition <project-id> <story-id> --to <status> [--home <path>] [--json]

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
    if (asJson) {
      printJson({ ok, checks, home: adhHome(home), registry: registryPath(home) });
    } else {
      for (const check of checks) {
        process.stdout.write(`${check.ok ? "PASS" : "FAIL"}  ${check.id}: ${check.message}\n`);
      }
      process.stdout.write(`\n${ok ? "doctor ok" : "doctor found issues"}\n`);
    }
    process.exit(ok ? 0 : 2);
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
          const mark = p.enabled === false ? "disabled" : "enabled";
          process.stdout.write(`${p.id}\t${p.name}\t${p.path}\t${mark}\n`);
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
        process.stdout.write(`enabled: ${project.enabled !== false}\n`);
      }
      return;
    }

    if (sub === "add") {
      const id = flagValue(argv, "--id");
      const projectPath = flagValue(argv, "--path");
      if (!id || !projectPath) fail("project add requires --id and --path");
      const name = flagValue(argv, "--name") ?? id;
      const description = flagValue(argv, "--description") ?? "";
      try {
        const { registry, file } = addProject(
          { id, name, description, path: projectPath },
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
      const registry = loadRegistry({ home });
      const project = findProject(registry, id);
      if (!project) fail(`unknown project: ${id}. Run: adh project add --id ${id} --path <dir>`);
      try {
        const result = bootstrapProject(project);
        if (asJson) printJson({ ok: true, ...result });
        else {
          process.stdout.write(`bootstrapped ${project.id} at ${result.projectPath}\n`);
          process.stdout.write(`created: ${result.created.length}\nskipped: ${result.skipped.length}\n`);
          process.stdout.write(`config: ${result.configPath}\n`);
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
          documents: ctx.documents.map((d) => ({ role: d.role, path: d.path })),
        };
        if (asJson) printJson(payload);
        else {
          process.stdout.write(`project: ${ctx.project.id}\n`);
          process.stdout.write(`path: ${ctx.project.path} (${pathCheck.ok ? "ok" : "INVALID"})\n`);
          if (!pathCheck.ok) {
            for (const issue of pathCheck.issues) process.stdout.write(`  - ${issue}\n`);
          }
          process.stdout.write(`AGENTS.md: ${ctx.exists.agentsMd}\n`);
          process.stdout.write(`.harness: ${ctx.exists.harnessDir}\n`);
          process.stdout.write(`backlog: ${ctx.exists.backlog}\n`);
          process.stdout.write(`config: ${ctx.configError ?? "ok"}\n`);
          process.stdout.write(`documents: ${ctx.documents.length}\n`);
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
      const ctx = buildProjectContext(id, { home });
      if (asJson) printJson(ctx);
      else {
        process.stdout.write(`# Context map for ${ctx.project.id}\n`);
        process.stdout.write(`path: ${ctx.project.path}\n`);
        process.stdout.write(`config: ${ctx.configError ?? "loaded"}\n`);
        for (const doc of ctx.documents) {
          process.stdout.write(`- [${doc.role}] ${doc.path}\n`);
        }
        if (!ctx.documents.length) process.stdout.write("(no documents found yet — run project init)\n");
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
    return;
  }

  if (cmd === "init") {
    // Convenience: init harness global home directory only
    const homeDir = adhHome(home);
    fs.mkdirSync(homeDir, { recursive: true });
    if (asJson) printJson({ ok: true, home: homeDir, registry: registryPath(home) });
    else process.stdout.write(`ADH home ready: ${homeDir}\nregistry path: ${registryPath(home)}\n`);
    return;
  }

  if (cmd === "backlog" && argv[1] === "list") {
    const projectId = argv[2];
    if (!projectId) fail("project id required");
    const status = flagValue(argv, "--status") as StoryStatus | undefined;
    const priority = flagValue(argv, "--priority") as Priority | undefined;
    try {
      const stories = listStories(projectId, { home, status, priority });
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

    usage();
  }

  usage();
}

main().catch((err) => {
  fail(err instanceof Error ? err.message : String(err));
});
