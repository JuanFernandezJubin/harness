# AI Development Harness (ADH)

Harness local-first, multiagente y agnóstico al stack para desarrollar software con agentes de IA.

## Plan

Ver [`docs/plan-ai-development-harness.md`](docs/plan-ai-development-harness.md).

## Quick start

```bash
npm install
npm test
npm run build

# diagnose local install
npx tsx src/cli.ts doctor

# register and bootstrap a project (idempotent; never overwrites existing files)
npx tsx src/cli.ts project add --id my-app --path /absolute/path/to/repo --name "My App"
npx tsx src/cli.ts project init my-app
npx tsx src/cli.ts project status my-app
npx tsx src/cli.ts context build my-app
```

Global registry defaults to `~/.adh/projects.yml` (override with `ADH_HOME` or `--home`).

## GitHub

This repository is personal: [JuanFernandezJubin/harness](https://github.com/JuanFernandezJubin/harness).
Use SSH host `github-personal` (key `~/.ssh/githubpersonal`). Do not mix with Colektia remotes.

## Status

- **Phase 1:** schemas, project registry, idempotent bootstrap, `adh doctor`, context map, tests.
- **Phase 2 (partial):** user stories JSON, claim lock, transitions, backlog/story CLI.

Pending: validation engine, orchestrator/agents, MCP server, git worktree automation, Engram adapter.
