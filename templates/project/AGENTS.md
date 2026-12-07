# AGENTS.md — {{project_name}}

Project id: `{{project_id}}`

{{project_description}}

## How to load context

1. Read this file.
2. Read `.harness/project.yml`.
3. Read `progress/current.md` and active stories under `backlog/stories/`.
4. Open only the docs listed for the task type below.
5. Prefer repository files over chat memory when they disagree.

## Before changing code

- Confirm the user story id and acceptance criteria.
- Stay inside the story scope.
- Do not invent product or architecture decisions.
- Do not mark work done without verification evidence.

## Backlog

- Stories live in `backlog/stories/US-XXXX.json`.
- Claim/update stories through the harness (`adh story ...`) when available.
- Unit of value: user story. Unit of delivery: vertical slice.

## What to read by task

| Task | Read first |
|------|------------|
| Product / story | `docs/PRODUCT/requirements.md`, backlog story |
| Research | `docs/RESEARCH/`, related reports |
| Architecture | `docs/ARCHITECTURE/overview.md`, `open-questions.md`, ADRs |
| Implementation | story JSON, conventions, verification, linked decisions |
| Review / QA | story acceptance criteria, `reports/`, diff |

## Validation

- Use commands declared in `.harness/project.yml` validation profiles.
- Never mark a check as passed if it was not executed.
- Save evidence under `reports/validation/`.

## Needs human approval

- Scope/priority changes
- Architecture decisions
- Destructive git operations, force push, merge to protected branches
- Deployments
- Security/permission policy changes

## Memory

- Persist durable decisions and discoveries in repo docs/reports.
- Engram is auxiliary memory, not the source of truth.
