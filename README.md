# AI Development Harness (ADH)

Harness local-first, multiagente y agnóstico al stack para desarrollar software con agentes de IA.

## Plan

Ver [`docs/plan-ai-development-harness.md`](docs/plan-ai-development-harness.md).

## Quick start

```bash
npm install
npm test
npm run build

# detect/configure Engram + harness MCP for Cursor
npx tsx src/cli.ts setup
npx tsx src/cli.ts doctor

# register and bootstrap a project (idempotent; never overwrites existing files)
npx tsx src/cli.ts project add --id my-app --path /absolute/path/to/repo --name "My App"
npx tsx src/cli.ts project init my-app
npx tsx src/cli.ts project status my-app
npx tsx src/cli.ts context build my-app
```

Global registry defaults to `~/.adh/projects.yml` (override with `ADH_HOME` or `--home`).

## Git remote

- https://github.com/JuanFernandezJubin/harness
- SSH: `git@github-personal:JuanFernandezJubin/harness.git` (host `github-personal`)

## Status

- **Phase 1:** schemas, registry, bootstrap, doctor, templates, tests.
- **Phase 2:** stories JSON, depends/blocker, claim lock, report, independent review gate, CLI.
- **Phase 3:** context pack by task, session start/end, Engram detect+degraded fallback.
- **Phase 4:** `adh validate` with real commands, JSON evidence, attach to story.
- **Phase 5 (assisted):** `workflow status|prepare` — recommends next step; no auto-delegation yet.
- **Phase 6:** `adh mcp serve` read tools + write tools behind `--writes`. See `docs/mcp.md`.

- **Phase 7 (partial):** `adh git status` and `adh git feature` from `origin/staging` (optional worktree).
- **Phase 8:** `adh metrics`, `adh recover status`, `adh improve propose|list|convert`, ops doc.

- **Engram:** CLI-backed search/save/context/doctor, project-scoped filtering, session hooks. See `docs/memory.md`.

Pending: full agent runtime delegation, PR promotion policy automation.
