# Verification — AI Development Harness

Validation commands are declared in `.harness/project.yml`.

Rules:

- `passes: true` only after required checks actually ran and passed.
- Unrun checks are `not_run` / blocked, never approved.
- Store reports under `reports/validation/`.
