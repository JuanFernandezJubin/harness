# ADR-0004 — Política de PR/promoción y verificación

- Status: `proposed`
- Date: 2026-12-07
- Plan refs: §19 Q11, Q12

## Context

Destinos de PR y promociones entre development/staging/production no deben automatizarse hasta estar definidos y aprobados.

## Alternatives

1. Auto-merge a staging tras validate.
2. Política configurable + cero auto push/merge (humano siempre).
3. Sin modelo de ramas en el harness.

## Recommendation

Opción 2. `promotion_policy` en project.yml; `adh git policy` / `check-target` / `require-approval`. Feature base = `origin/staging`. Automático: correr checks y registrar evidencia. Humano: interpretación de criterios ambiguos, arquitectura, push, merge, deploy.

## Evidence

- `src/policy.ts`, `.harness/project.yml`, plantilla PR, `adh validate` con estados reales (`not_run` ≠ passed).

## Risks

- Sin automatización de promoción, el throughput depende del humano (aceptable para MVP personal).

## Decision state

`proposed` — valores por defecto operativos; cualquier cambio de política de seguridad requiere OK humano.
