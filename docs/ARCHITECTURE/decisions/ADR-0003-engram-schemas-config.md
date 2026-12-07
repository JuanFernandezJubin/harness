# ADR-0003 — Engram, schemas y precedencia de config

- Status: `proposed`
- Date: 2026-12-07
- Plan refs: §19 Q8, Q9, Q10

## Context

Memoria auxiliar, contratos versionados y config global vs proyecto.

## Alternatives

1. Engram obligatorio.
2. Engram opcional vía CLI/MCP con filtro estricto por `project_id`; repo gana en conflicto.
3. Solo archivos en repo, sin memoria auxiliar.

## Recommendation

Opción 2. Schemas en `schemas/` con `schema_version`; cambios incompatibles = bump + migración explícita. Precedencia: flags CLI > config de proyecto (`.harness/project.yml`) > defaults de `~/.adh` registry.

## Evidence

- `adh memory *`, `adh setup`, doctor degradado sin Engram.
- Ajv sobre story/validation/project schemas.

## Risks

- Operadores de Engram varían por instalación; doctor/setup deben re-detectar.

## Decision state

`proposed`
