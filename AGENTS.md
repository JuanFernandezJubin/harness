# AGENTS.md — AI Development Harness (ADH)

This repository is the **central harness**, not an application project.

## Source of truth

- Plan: `docs/plan-ai-development-harness.md`
- Schemas: `schemas/`
- Templates: `templates/project/`
- CLI: `src/cli.ts` (`adh`)

## Rules before changing code

1. Prefer the smallest complete change that advances a phase gate.
2. Do not invent approvals for architecture, security, push/merge, or deploy.
3. Keep personal GitHub auth for this repo (`JuanFernandezJubin` via `github-personal`). Never push with Colektia credentials.
4. Do not mark validations passed unless commands actually ran.
5. New non-trivial logic needs at least one test.

## Local commands

```bash
npm install
npm test
npm run build
npx tsx src/cli.ts doctor
```

## Phase gates

Implement by phases in the plan. Current focus: foundations (registry, bootstrap, doctor, schemas).
