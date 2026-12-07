# ADR-0001 — Runtime de agentes y superficies (CLI / MCP)

- Status: `proposed`
- Date: 2026-12-07
- Plan refs: §19 Q1, Q2, Q3

## Context

El harness necesita orquestar trabajo multi-rol sin asumir una API estable de subagentes en Cursor.

## Alternatives

1. Solo Cursor Task/subagents hardwired.
2. Runtime propio con procesos hijos desde el día 1.
3. Modo asistido + adaptador (`assisted` primero; delegación solo si el runtime lo demuestra).

## Recommendation

Opción 3. Contratos en `src/agents.ts`; handoff vía `adh workflow prepare --role`. CLI y núcleo TypeScript son la fuente de verdad; MCP es fachada sobre el mismo núcleo.

## Evidence

- Cursor expone agentes/tareas de producto, no un contrato portable de “spawn agent X with pack Y” para todos los clientes.
- Ya existe MCP de lectura/escritura gated y CLI local-first.

## Risks

- Delegación automática limitada hasta que haya adaptador comprobable.
- El usuario debe lanzar la sesión/agente que ejecuta el pack.

## Decision state

`proposed` — el código ya implementa modo asistido; no inventar aprobación formal.
