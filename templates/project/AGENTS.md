# AGENTS.md — {{project_name}}

Project id: `{{project_id}}`

{{project_description}}

Este archivo es el mapa de trabajo para agentes. No es una enciclopedia: apunta a documentos específicos.

## Cómo empezar una sesión

1. Leer este archivo.
2. Leer `.harness/project.yml`.
3. Leer `progress/current.md` y las historias activas en `backlog/stories/`.
4. Abrir solo los docs de la tabla según el tipo de tarea.
5. Si el chat o la memoria auxiliar contradicen el repo, gana el repositorio.

## Unidad de trabajo

- Unidad de valor: historia de usuario (`backlog/stories/US-XXXX.json`).
- Unidad de entrega: vertical slice demostrable de punta a punta.
- No convertir trabajo técnico interno en historia principal salvo que el usuario técnico sea el beneficiario real.

## Orquestación

Quien recibe el pedido actúa primero como **orquestador**.

```text
pedido → triage → historia/backlog → clarificar →
(research/decisión si hace falta) → plan de slice →
implementación → validación → revisión independiente →
done / rework → actualizar progreso
```

### Triage

Clasificar el pedido en una sola categoría:

- `research` — hace falta investigar antes de decidir o construir
- `story` — definir, partir o priorizar historias
- `implementation` — construir o mejorar una historia ya clara
- `bugfix` — algo existente está roto

Si el pedido es ambiguo y afecta alcance o arquitectura, preguntar antes de continuar.

### Roles

| Rol | Puede | No puede |
|-----|-------|----------|
| Orchestrator | priorizar, asignar, detectar bloqueos, preparar decisiones | implementar por defecto; autoaprobarse |
| Product / Story | redactar historias y criterios | decidir arquitectura |
| Researcher | investigar con fuentes e informe | aprobar decisiones |
| Architect | proponer diseño/ADRs cuando el riesgo lo justifica | implementarse y autoaprobar |
| Planner | partir historias y plan de slice | inventar requisitos |
| Implementer | entregar una historia claimada | ampliar alcance; autoaprobar |
| Reviewer | `approved` / `changes_requested` con evidencia | editar código en la misma pasada |
| QA | ejecutar checks y guardar evidencia | marcar passed sin ejecutar |
| Docs / Memory | consolidar conocimiento útil | reescribir decisiones aprobadas |

Paralelismo inicial: una sola historia `in_progress` por proyecto, salvo límites de archivos y dependencias claros.

## Antes de cambiar código

- Confirmar `US-XXXX`, alcance y acceptance criteria.
- Reclamar la historia con el harness: `adh story claim {{project_id}} US-XXXX --agent <nombre>`.
- No inventar requisitos ni aprobaciones.
- No marcar terminado sin evidencia de verificación.

## Backlog

Estados permitidos:

```text
pending → in_progress → review → done
                 ↑        │
                 └─ rework┘
```

Prioridades: `critical` | `high` | `medium` | `low`.

```bash
adh backlog list {{project_id}}
adh story show {{project_id}} US-XXXX
adh story create {{project_id}} --title "..." --story "Como..., quiero... para..." --priority high --ac "..."
adh story claim {{project_id}} US-XXXX --agent implementer-1
adh story transition {{project_id}} US-XXXX --to review
```

## Qué leer según la tarea

| Tarea | Leer primero |
|-------|----------------|
| Producto / historia | `docs/PRODUCT/requirements.md`, story JSON |
| Research | `docs/RESEARCH/`, `reports/research/` |
| Arquitectura | `docs/ARCHITECTURE/overview.md`, `open-questions.md`, ADRs |
| Implementación | story, `docs/DEVELOPMENT/conventions.md`, verification, decisiones vinculadas |
| Review / QA | acceptance criteria, diff, `reports/` |

## Validación

- Usar los comandos de `.harness/project.yml` (perfiles de validation).
- Un check no ejecutado es `not_run` / bloqueado, nunca `passed`.
- Guardar evidencia en `reports/validation/`.
- Detalle: `docs/DEVELOPMENT/verification.md`.

## Aprobación humana

Requiere OK explícito del usuario:

- Cambios de alcance/prioridad relevantes
- Decisiones de arquitectura
- Operaciones git destructivas, push/merge a ramas protegidas
- Deploy
- Cambios de seguridad o permisos

## Memoria e informes

- Persistí decisiones y hallazgos en el repo (`docs/`, `reports/`, story).
- La memoria auxiliar no reemplaza archivos versionados.
- Al cerrar: actualizar `progress/current.md` y el estado de la historia.

## Definición de terminado

Una historia solo pasa a `done` cuando:

- Criterios obligatorios verificados
- Flujo prometido funciona de punta a punta
- Checks obligatorios corridos y registrados
- Review independiente distinta del implementador
- Limitaciones conocidas documentadas
