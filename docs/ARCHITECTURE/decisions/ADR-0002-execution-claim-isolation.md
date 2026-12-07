# ADR-0002 — Ejecuciones largas, claim e aislamiento

- Status: `proposed`
- Date: 2026-12-07
- Plan refs: §19 Q4, Q5, Q6, Q7

## Context

Hace falta recuperación tras interrupciones, claim seguro y límites de escritura.

## Alternatives

1. Base de datos de locks distribuidos.
2. Locks de archivo + story JSON + recovery report (MVP).
3. Solo convención documental sin enforcement.

## Recommendation

Opción 2: claim atómico con `.lock` en la story; `adh recover status` detecta stale/open sessions sin auto-cerrar; worktrees opcionales en `adh git feature --worktree`; validación y políticas en el núcleo (no solo prompts).

## Evidence

- `src/story.ts` claim + lock; `src/recover.ts`; `src/gitops.ts` worktree path.

## Risks

- Locks locales no cubren dos máquinas.
- Scope de escritura sigue dependiendo de disciplina del agente + review.

## Decision state

`proposed`
