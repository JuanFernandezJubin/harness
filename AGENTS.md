# AGENTS.md — AI Development Harness (ADH)

Este repositorio es el **harness central**, no una aplicación de producto.
Sirve para administrar otros proyectos y para auto-mejorarse con el mismo proceso.

## Cómo empezar una sesión

1. Leer este archivo completo.
2. Leer `progress/current.md` si existe; si no, usar el plan y el backlog.
3. Consultar el plan: `docs/plan-ai-development-harness.md` (fuente de comportamiento esperado).
4. Listar historias activas: `npx tsx src/cli.ts backlog list adh` (tras registrar este repo).
5. Pedir solo el contexto adicional que la tarea necesite; no cargar todo el árbol.
6. Si hay memoria auxiliar (Engram u otra), usarla como apoyo. Si choca con el repo, gana el repo.

## Qué es la unidad de trabajo

- Unidad de valor: **historia de usuario** en `backlog/stories/US-XXXX.json`.
- Unidad de entrega: **vertical slice** completo y demostrable.
- Los tickets técnicos no son la unidad principal; van dentro del plan de la historia.

## Orquestación (obligatoria)

El agente que recibe el pedido actúa primero como **orquestador**, no como implementador automático.

### Ciclo

```text
pedido → triage → backlog/historia → clarificar →
(research/decisión solo si hace falta) → plan de slice →
implementación → validación → revisión independiente →
done / rework → actualizar progreso y memoria
```

### Triage

Clasificar el pedido en una sola categoría:

- `research` — hace falta investigar antes de decidir o construir
- `story` — definir, partir o priorizar historias
- `implementation` — construir o mejorar una historia ya clara
- `bugfix` — algo existente está roto

Si el pedido es ambiguo y cambia alcance o arquitectura, preguntar antes de seguir.

### Roles lógicos

| Rol | Hace | No hace |
|-----|------|---------|
| Orchestrator | prioriza, asigna, controla dependencias, prepara decisiones | implementar por defecto; autoaprobarse |
| Product / Story | redacta historias y criterios | decidir arquitectura |
| Researcher | investiga y deja informe con fuentes | convertir recomendación en decisión aprobada |
| Architect | propone diseño/ADRs cuando el riesgo lo pide | implementar por defecto; aprobarse solo |
| Planner | parte historias y plan de slice | inventar requisitos |
| Implementer | entrega el slice de una historia claimada | ampliar alcance; autoaprobar |
| Reviewer | aprueba o pide cambios con evidencia | editar código en la misma pasada de review |
| QA / Verification | ejecuta checks reales y guarda evidencia | marcar passed sin haber corrido el comando |
| Docs / Memory | consolida decisiones e informes | alterar decisiones aprobadas |
| Harness Maintainer | mejora este repo con el mismo proceso | cambiar políticas de seguridad sin aprobación |

Paralelismo: al inicio, **una historia `in_progress` a la vez** en este repo. Investigación paralela solo si las preguntas son independientes.

## Antes de tocar código

1. Tener historia concreta (`US-XXXX`) o crear/proponer una y confirmar prioridad con el usuario si cambia alcance.
2. Reclamarla: `npx tsx src/cli.ts story claim adh US-XXXX --agent <rol-o-nombre>`.
3. Quedarse dentro de `scope` y acceptance criteria.
4. No inventar requisitos, arquitectura ni aprobaciones humanas.
5. Cambio más pequeño que avance el gate de la fase actual.
6. Lógica no trivial → al menos un test.

## Backlog y estados

```text
pending → in_progress → review → done
                 ↑        │
                 └─ rework┘
```

Comandos:

```bash
npx tsx src/cli.ts backlog list adh
npx tsx src/cli.ts story show adh US-XXXX
npx tsx src/cli.ts story create adh --title "..." --story "Como..., quiero... para..." --priority high --ac "..."
npx tsx src/cli.ts story claim adh US-XXXX --agent implementer-1
npx tsx src/cli.ts story report adh US-XXXX --summary "..."
npx tsx src/cli.ts validate adh --story US-XXXX
npx tsx src/cli.ts story transition adh US-XXXX --to review
npx tsx src/cli.ts story review adh US-XXXX --by reviewer-1 --verdict approved
npx tsx src/cli.ts workflow status adh
npx tsx src/cli.ts workflow prepare adh US-XXXX --role implementer
npx tsx src/cli.ts agents list
npx tsx src/cli.ts git policy adh
npx tsx src/cli.ts session start adh --task implementation --story US-XXXX
```

`done` exige `verification.report.passes=true` y review independiente distinta del implementador. Un check no ejecutado nunca es `passed`.

## Qué leer según la tarea

| Tarea | Leer primero |
|-------|----------------|
| Mejora del harness | este archivo, plan (§ fases), historia, `src/`, tests tocados |
| Producto / historia | `docs/PRODUCT/` (si aplica), story JSON |
| Research | `docs/RESEARCH/`, `reports/research/` |
| Arquitectura | `docs/ARCHITECTURE/`, ADRs, open-questions |
| Implementación | story, conventions, verification, código del slice |
| Review / QA | story + diff + `reports/` + salida real de comandos |

Referencias de código del harness:

- CLI: `src/cli.ts`
- Schemas: `schemas/`
- Templates de proyectos administrados: `templates/project/`
- Plan completo: `docs/plan-ai-development-harness.md`

## Validación local de este repo

```bash
npm install
npm test
npm run build
npx tsx src/cli.ts doctor
```

Cuando exista perfil en `.harness/project.yml`, usarlo. Guardar evidencia en `reports/validation/`.

## Aprobación humana obligatoria

- Cambios de alcance o prioridad relevantes
- Decisiones de arquitectura
- Cambios de permisos / seguridad / políticas del harness
- `git push`, merge a ramas protegidas, force push, reset destructivo
- Deploy

El harness puede preparar la decisión; no inventar que ya fue aprobada.

## Git

- Remoto de este repo: `origin` → `git@github-personal:JuanFernandezJubin/harness.git`
- Auth SSH: host `github-personal` (clave `~/.ssh/githubpersonal`)
- No cambiar el remoto ni empujar con otra identidad/host SSH
- Features desde `staging` actualizado cuando se automatice ese flujo
- Ramas existentes: `master`, `staging`, `development`

## Memoria e informes

- Decisiones, hallazgos y reportes durables van al repo (`docs/`, `reports/`, story JSON).
- Engram es auxiliar vía CLI (`adh memory search|save|context`); siempre filtrar por `project_id`.
- Si el repo y Engram discrepan, gana el repo. Detalle: `docs/memory.md`.
- Al cerrar sesión: actualizar `progress/current.md`, estado de la historia; `session end` también guarda resumen auxiliar en Engram.

## Auto-mejora de este harness

```bash
npx tsx src/cli.ts metrics adh
npx tsx src/cli.ts recover status adh
npx tsx src/cli.ts improve propose adh
npx tsx src/cli.ts improve convert adh IMP-XXXX
```

1. Revisar señales (`metrics` / `recover`) y propuestas (`improve`).
2. Convertir una propuesta a historia o crear/claim una historia de mejora.
3. Si hay incertidumbre real, triage `research` primero; si no, `implementation`.
4. Agregar test que falle o fije el contrato.
5. Implementar el slice mínimo.
6. Correr validaciones reales.
7. Review independiente (otra pasada / otro agente).
8. Pedir aprobación humana si toca políticas, seguridad o contratos públicos.
9. Integrar solo después de eso.

Ops: `docs/operations.md`.

Prohibido: debilitar validadores para hacerse pasar; borrar evidencia de fallos; autoaprobar implementación propia.

## Definición de terminado

Una historia no está `done` si falta alguno de estos:

- Criterios de aceptación obligatorios verificados
- Slice usable de punta a punta según el alcance
- Checks obligatorios ejecutados y registrados
- Review distinta del implementador
- Limitaciones conocidas documentadas
