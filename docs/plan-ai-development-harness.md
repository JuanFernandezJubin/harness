# Plan de implementación — AI Development Harness

> **Documento de handoff para Cursor.** Tu tarea es diseñar e implementar un harness de desarrollo reutilizable, local-first, multiagente y agnóstico al stack de cada aplicación. Este documento define el comportamiento esperado, los límites, los contratos y el orden de construcción. No asumas que las decisiones marcadas como pendientes ya están aprobadas.
>
> **Metodología:** Story-Driven Development + Vertical Slice Development, combinando planificación y documentación proporcional al riesgo. No imponer Spec Driven Development como proceso obligatorio.

## 1. Objetivo

Construir un **AI Development Harness (ADH)** que permita desarrollar distintos aplicativos mediante agentes de IA, manteniendo el trabajo ordenado, trazable, verificable y consistente entre proyectos.

El harness debe permitir que el usuario describa una idea o necesidad y que un equipo de agentes pueda:

1. Entender el proyecto y su estado actual.
2. Investigar el dominio, las necesidades de usuarios y las alternativas técnicas cuando haga falta.
3. Convertir necesidades en historias de usuario claras y priorizadas.
4. Mantener un backlog que represente valor de producto, no una lista de tickets técnicos.
5. Planificar entregas incrementales mediante Vertical Slices.
6. Delegar trabajo a agentes con responsabilidades y permisos definidos.
7. Implementar funcionalidades completas de punta a punta dentro del repositorio.
8. Ejecutar verificaciones objetivas, revisar resultados y corregir fallos.
9. Mantener memoria y contexto entre sesiones.
10. Detectar contradicciones, riesgos, deuda técnica y oportunidades de mejora.
11. Mejorar el propio harness sin romper sus garantías ni autoaprobar sus cambios.

El harness debe ser **general**: no debe conocer de antemano si el proyecto es un marketplace, un SaaS, una API, un videojuego o una herramienta interna. Cada proyecto aporta su contexto, reglas, stack, arquitectura, comandos y criterios de aceptación.

## 2. Principios no negociables

### 2.1. El repositorio del proyecto es la fuente de verdad

Las historias de usuario, prioridades, decisiones, contexto, reglas, informes y resultados relevantes deben vivir en archivos versionables dentro del repositorio del proyecto.

El chat es una interfaz de trabajo, no la base de datos del proyecto.

El harness central puede mantener configuración global y ejecutar procesos, pero no debe convertirse en el único lugar donde exista el conocimiento del proyecto.

### 2.2. Orquestación multiagente con responsabilidades claras

Cada agente debe tener:
- Un propósito único y explícito.
- Entradas y salidas documentadas.
- Permisos y límites.
- Criterios para declarar su trabajo terminado.
- Un formato de informe persistente.

El orquestador coordina; no debe convertirse en un implementador que hace todo. Un agente no puede aprobar su propio trabajo.

### 2.3. Verificar el resultado, no confiar en declaraciones

“Terminé”, “funciona” o “los tests pasan” no son evidencia.

Toda historia debe tener criterios de aceptación verificables. El harness ejecuta las comprobaciones automatizables y guarda comando, fecha, código de salida y resumen de salida.

Un resultado `passes: true` solo puede emitirse si las verificaciones obligatorias se ejecutaron y pasaron. Si no pudieron ejecutarse, deben figurar como `not_run` o con su motivo de bloqueo; nunca como aprobadas.

### 2.4. Human-in-the-loop

El usuario conserva la autoridad sobre:
- Alcance y prioridades.
- Decisiones de producto.
- Decisiones arquitectónicas relevantes.
- Cambios destructivos o migraciones riesgosas.
- Publicación, merge a ramas protegidas y despliegues productivos.
- Cambios en políticas de permisos del harness.

El harness puede recomendar y preparar decisiones, pero no inventar aprobación.

### 2.5. Local-first, portable y agnóstico al proveedor

- El estado crítico debe persistir en archivos locales y Git.
- La memoria puede apoyarse en Engram.
- El harness no debe depender de un proveedor cloud específico.
- El runtime de agentes debe poder cambiarse mediante adaptadores.
- Docker Compose puede utilizarse para servicios auxiliares, pero el núcleo no debe exigir infraestructura remota.

### 2.6. Divulgación progresiva del contexto

No cargar todos los documentos en todos los agentes. Cada agente recibe un contexto inicial pequeño y un mapa de documentos que debe consultar según la tarea.

### 2.7. Cambios pequeños, aislados y reversibles

Una historia debe producir una entrega acotada y demostrable. El plan técnico interno puede dividir el trabajo en pasos, pero el backlog y el seguimiento principal permanecen centrados en la historia de usuario. Preferir un worktree por historia cuando haya riesgo de interferencia. No permitir que dos agentes modifiquen simultáneamente los mismos archivos sin coordinación explícita.

---

### 2.8. Story-Driven Vertical Slice Development

El harness no debe imponer Spec Driven Development como metodología universal. Debe adoptar un enfoque **story-driven y vertical-slice-first**:

- El backlog se expresa en historias de usuario priorizadas.
- Se selecciona una historia pequeña y se aclara lo necesario para implementarla.
- El equipo entrega una funcionalidad usable de punta a punta.
- Se valida el comportamiento con criterios de aceptación y pruebas.
- La documentación formal se crea cuando aporta valor para resolver complejidad o riesgo, no por obligación burocrática.

Las especificaciones, ADRs, diagramas e investigaciones siguen disponibles como herramientas. No son el centro del flujo ni un requisito previo universal. El nivel de documentación debe ser proporcional al riesgo, la complejidad y la incertidumbre.

## 3. Arquitectura conceptual

Separar el sistema en cuatro capas:

```text
┌──────────────────────────────────────────────────────────────┐
│                       Interfaces                              │
│       CLI · MCP Server · Cursor / otros clientes MCP          │
└──────────────────────────────┬───────────────────────────────┘
                               │
┌──────────────────────────────▼───────────────────────────────┐
│                    Orquestador / Control Plane                │
│  workflow · backlog · historias · agentes · permisos           │
│  prioridades · dependencias · aprobaciones · recuperación      │
└──────────────┬───────────────────────┬───────────────────────┘
               │                       │
┌──────────────▼─────────────┐  ┌──────▼───────────────────────┐
│       Project Context      │  │       Verification Engine    │
│ registry · docs · stories │  │ lint · tests · build · audit │
│ conventions · decisions   │  │ acceptance · review · gates  │
└──────────────┬─────────────┘  └──────┬───────────────────────┘
               │                       │
┌──────────────▼───────────────────────▼───────────────────────┐
│                   Project Repository                          │
│ AGENTS.md · docs · backlog · stories · reports · source · tests│
└──────────────────────────────┬───────────────────────────────┘
                               │
                   ┌───────────▼───────────┐
                   │ External integrations │
                   │ Engram · Git · LLMs   │
                   │ MCP tools · filesystem│
                   └───────────────────────┘
```

### 3.1. Harness central vs. archivos de cada proyecto

**Repositorio central del harness:**
- Código del CLI y del orquestador.
- Esquemas JSON/YAML.
- Plantillas de proyecto.
- Definiciones base de agentes y workflows.
- Adaptadores de LLM/agent runtime.
- Servidor MCP del harness.
- Motor de validación y pruebas del propio harness.
- Documentación global.

**Repositorio de cada aplicación:**
- `AGENTS.md` como punto de entrada para agentes.
- Contexto, requisitos y decisiones del proyecto.
- Arquitectura y convenciones específicas.
- Historias, criterios de aceptación y documentación técnica cuando corresponda.
- Informes de investigación, implementación y revisión.
- Configuración del proyecto generada por el harness.
- Código y tests de la aplicación.

El harness debe poder inicializar un proyecto existente o crear uno nuevo. No debe copiar todo su código dentro de cada aplicación.

---

## 4. Tecnología y estrategia de implementación

### 4.1. Propuesta inicial

Implementar el núcleo como una herramienta local en **TypeScript sobre Node.js**, con CLI y módulos desacoplados. Motivos:
- Buen encaje con herramientas de desarrollo y ecosistema MCP.
- Facilidad para trabajar con JSON/YAML, procesos, Git y filesystem.
- Permite construir un CLI portable y mantener una interfaz MCP.
- No obliga a que los proyectos administrados usen TypeScript.

Esta es una decisión propuesta para el harness, no una obligación para los proyectos administrados. Validar versiones soportadas de Node y librerías durante la implementación.

### 4.2. Persistencia

- **Git + archivos del proyecto:** fuente de verdad para documentación, decisiones, historias e informes.
- **JSON:** contratos legibles por máquina, historias, resultados y configuración validable.
- **YAML:** configuración humana del registro de proyectos y configuración global.
- **Engram:** memoria semántica/histórica local vía MCP. No duplicar su base de datos ni implementar otro sistema de memoria vectorial.
- **SQLite:** solo si el runtime necesita índices, locks, colas o estado transaccional que no convenga resolver con archivos. No introducirlo preventivamente.

Evitar que un único `backlog.json` mutable se convierta en una cola concurrente frágil. Preferir un archivo por historia (`backlog/stories/<id>.json`) y un índice derivado si hace falta. Toda escritura debe ser atómica y protegerse contra modificaciones concurrentes. No implementar event sourcing ni una bitácora infinita de transiciones: conservar el estado actual y los informes vigentes o necesarios para entender el resultado.

### 4.3. Runtime de agentes

Diseñar una interfaz/adaptador de ejecución. No acoplar el orquestador a Cursor, Claude Code, OpenCode o un único proveedor.

El adaptador debe poder:
- Iniciar o delegar una ejecución a un agente soportado.
- Entregar prompt/contexto y referencias a archivos.
- Definir directorio de trabajo y permisos cuando el runtime lo permita.
- Recuperar salida, estado y errores.
- Cancelar o marcar una ejecución como interrumpida.
- Registrar el identificador de ejecución y el agente utilizado.

**No asumir** que todos los clientes exponen la misma API de subagentes. Investigar las capacidades reales de Cursor y del runtime elegido. Si la delegación no puede automatizarse de forma fiable, comenzar con un modo asistido: el orquestador prepara el paquete de trabajo y el usuario lanza el agente.

### 4.4. MCP

Crear un MCP server del harness como interfaz para que los clientes compatibles puedan consultar y operar el sistema.

Herramientas MCP iniciales sugeridas:
- `harness_project_list`
- `harness_project_status`
- `harness_project_context`
- `harness_backlog_list`
- `harness_story_get`
- `harness_story_claim`
- `harness_story_update`
- `harness_story_report`
- `harness_workflow_start`
- `harness_validation_run`
- `harness_research_create`
- `harness_decision_propose`
- `harness_approval_request`

El MCP **no es el orquestador**. Debe invocar servicios del núcleo. Mantener validación de argumentos, autorización y logs en el backend del harness, no solo en las instrucciones del agente.

No exponer inicialmente herramientas peligrosas de shell arbitrario, merge, push, deploy o borrado masivo. Las acciones de riesgo deben tener comandos explícitos, límites y aprobación humana.

---

## 5. Registro de proyectos

Crear un archivo global, por ejemplo `~/.adh/projects.yml`, con proyectos registrados. La ruta debe ser configurable por variable de entorno o parámetro CLI.

Ejemplo:

```yaml
version: 1

defaults:
  branch_model:
    production: master
    staging: staging
    development: development
    feature_base: staging
    feature_branch_prefix: "feature/"
    bugfix_branch_prefix: "fix/"
  memory:
    provider: engram
    enabled: true
  workflow:
    require_human_approval_for_architecture: true
    require_independent_review: true

projects:
  - id: cooperative-marketplace
    name: "Marketplace Cooperativo"
    description: "Plataforma para cooperativas y productores independientes."
    path: "/ruta/local/marketplace"
    repository: null
    default_branch: development
    config_file: ".harness/project.yml"
    enabled: true

  - id: dungeon-hunters
    name: "Dungeon Hunters"
    description: "MMORPG de extracción en etapa de preproducción."
    path: "/ruta/local/dungeon-hunters"
    repository: null
    default_branch: development
    config_file: ".harness/project.yml"
    enabled: true
```

Reglas:
- `id` único, estable y apto para referencias.
- `path` absoluto, existente y validado al registrar o seleccionar el proyecto.
- No asumir que todos los proyectos usan el mismo stack.
- Permitir configuración por proyecto que sobrescriba defaults.
- No guardar secretos, tokens ni credenciales en YAML versionado.
- El harness debe detectar rutas inexistentes, repositorios Git inválidos y configuraciones malformadas sin modificar nada.

Cada proyecto tendrá `.harness/project.yml` con configuración local, por ejemplo stack, comandos de validación, rutas importantes, políticas de ramas y exclusiones de contexto.

---

## 6. Bootstrap de un proyecto nuevo o existente

Comando conceptual:

```bash
adh project init
```

Debe guiar al usuario para registrar el proyecto, entender su estado y generar la estructura base. No debe inventar arquitectura ni stack si el usuario todavía no los definió.

Estructura inicial sugerida:

```text
project/
├── AGENTS.md
├── .harness/
│   ├── project.yml
│   ├── schemas/
│   │   ├── story.schema.json
│   │   ├── validation.schema.json
│   │   └── research.schema.json
│   └── README.md
├── docs/
│   ├── PROJECT_BRIEF.md
│   ├── PRODUCT/
│   │   └── requirements.md
│   ├── ARCHITECTURE/
│   │   ├── overview.md
│   │   ├── decisions/
│   │   └── open-questions.md
│   ├── DEVELOPMENT/
│   │   ├── conventions.md
│   │   ├── verification.md
│   │   └── security.md
│   └── RESEARCH/
├── specs/
│   └── README.md
├── backlog/
│   ├── README.md
│   └── stories/
├── reports/
│   ├── research/
│   ├── implementation/
│   ├── reviews/
│   └── validation/
├── progress/
│   ├── current.md
│   └── history.md
└── .github/
    └── PULL_REQUEST_TEMPLATE.md
```

No sobrescribir archivos existentes. Si existen `AGENTS.md`, reglas o documentación, analizarlos y proponer una integración. El bootstrap debe ser idempotente: ejecutarlo dos veces no debe duplicar ni destruir contenido.

### AGENTS.md

Debe ser un mapa breve, no una enciclopedia. Incluir:
- Qué es el proyecto y cómo cargar su contexto.
- Reglas obligatorias antes de modificar código.
- Cómo consultar el backlog y reclamar una historia.
- Qué documentos leer según el tipo de tarea.
- Cómo ejecutar validaciones.
- Qué acciones requieren aprobación.
- Cómo registrar decisiones, hallazgos e informes.
- Prohibición de declarar una historia terminada sin evidencia.

El archivo debe referenciar instrucciones específicas y no copiar todo el contenido de ellas.

---

## 7. Modelo de agentes

Comenzar con pocos roles bien delimitados. Los agentes son perfiles lógicos; el runtime puede ejecutarlos en procesos o sesiones separados.

### 7.1. Orchestrator / Project Lead

**Responsabilidad:** dirigir el ciclo de trabajo y mantener coherencia global.

Puede:
- Recibir objetivos del usuario.
- Consultar el estado del proyecto y su memoria.
- Clasificar el pedido: investigación, definición, implementación, bug, auditoría o mantenimiento.
- Convertir necesidades en historias de usuario priorizadas y entregables incrementales.
- Asignar agentes y controlar dependencias.
- Revisar que cada salida cumpla el contrato.
- Detectar bloqueos, contradicciones y cambios de alcance.
- Preparar decisiones para aprobación humana.
- Actualizar el estado global y cerrar sesiones.

No puede:
- Inventar requisitos o decisiones.
- Marcar como aprobada una decisión humana.
- Autoaprobar código que haya implementado.
- Saltarse validaciones obligatorias.
- Fusionar o desplegar sin permiso explícito.

**El orquestador coordina; no implementa por defecto.**

### 7.2. Product / User Story Analyst

- Convierte ideas y necesidades en historias de usuario con el formato: Como [tipo de usuario], quiero [hacer algo] para [beneficio].
- Identifica actores, problema, beneficio y resultado observable.
- Propone prioridad `critical`, `high`, `medium` o `low`, explicando el motivo.
- Redacta criterios de aceptación concisos y comprobables.
- Distingue hechos confirmados, supuestos y preguntas abiertas.
- No convierte actividades técnicas en historias salvo que representen valor real para un usuario técnico.
- No decide arquitectura técnica.

### 7.3. Researcher

- Investiga preguntas concretas con fuentes primarias cuando sea posible.
- Investiga el dominio, usuarios, competencia, regulación y alternativas técnicas según la incertidumbre de la historia.
- Compara alternativas con criterios acordados.
- Registra fecha, fuentes, evidencia, límites y conclusión.
- Distingue hechos, inferencias y recomendaciones.
- No transforma una recomendación en decisión aprobada.
- No implementa código.

### 7.4. Architect

- Propone arquitectura y contratos técnicos cuando la historia o el conjunto de historias lo requiera.
- Identifica límites de contexto, dependencias, seguridad, escalabilidad y riesgos.
- Produce diagramas y ADRs cuando aporten valor.
- Expone alternativas y trade-offs.
- Requiere aprobación humana para decisiones arquitectónicas relevantes.
- No impone documentación formal para historias simples.
- No implementa por defecto.

### 7.5. Backlog & Story Planner

- Mantiene el backlog de historias de usuario.
- Ayuda a dividir historias grandes en historias más pequeñas que sigan entregando valor demostrable.
- Propone dependencias, prioridad y orden de entrega.
- Prepara un plan técnico breve de Vertical Slice para la historia seleccionada.
- Puede identificar cambios necesarios en frontend, backend, base de datos, infraestructura y tests, pero no crea tickets técnicos como unidad principal de seguimiento.
- No inventa requisitos ni cambia prioridades aprobadas por el usuario.

### 7.6. Implementer

- Trabaja sobre una historia asignada y su alcance aprobado.
- Lee contexto, criterios de aceptación, decisiones y convenciones vinculadas.
- Implementa el vertical slice necesario para entregar el comportamiento completo.
- Puede modificar las capas requeridas: frontend, backend, persistencia, infraestructura y tests.
- Sigue un ciclo corto: entender, probar cuando corresponda, implementar, ejecutar verificaciones y reportar.
- No amplía alcance por iniciativa propia.
- Entrega un informe con archivos tocados, comandos, resultados y limitaciones.
- No aprueba su propio trabajo.

### 7.7. Reviewer

- Revisa cambios contra la historia, criterios de aceptación, arquitectura, convenciones y seguridad.
- Busca errores funcionales, regresiones, complejidad innecesaria y cobertura insuficiente.
- Verifica que el resultado sea una funcionalidad coherente de punta a punta y no una capa aislada.
- Puede solicitar correcciones, pero no debe modificar el código en la misma pasada de revisión.
- Emite `approved` o `changes_requested`, con evidencia.

### 7.8. QA / Verification Agent

- Diseña y ejecuta pruebas de aceptación y regresión.
- Verifica criterios de aceptación y flujos completos.
- Distingue tests ejecutados de tests no ejecutados.
- No puede declarar éxito basándose solo en lectura del código.

### 7.9. Documentation / Memory Steward

- Mantiene documentación, informes y memoria de proyecto.
- Detecta conocimiento útil que falta registrar.
- Evita guardar información temporal o duplicada.
- Propone consolidaciones y señala memorias contradictorias.
- No altera decisiones aprobadas.

### 7.10. Harness Maintainer

- Trabaja sobre el repositorio del propio harness.
- Puede proponer mejoras a roles, esquemas, workflows y validadores.
- Debe usar el mismo proceso de historias de usuario, Vertical Slices, implementación y revisión.
- No puede cambiar las políticas de seguridad ni autoaprobar sus propias modificaciones.

### 7.11. Política de paralelismo

No lanzar muchos agentes solo por disponer de ellos.

Paralelizar únicamente historias o actividades de investigación:
- Independientes entre sí.
- Con límites de archivos/módulos claros.
- Sin decisiones compartidas pendientes.
- Con contratos de integración definidos.

Para el MVP, usar como máximo un implementador activo por tarea y una revisión independiente posterior. Permitir investigación paralela si las preguntas son independientes. El orquestador debe resolver conflictos de integración.

---

## 8. Ciclo de trabajo estándar

Todo pedido debe pasar por un workflow explícito, pero el nivel de ceremonia debe ser proporcional al tamaño, riesgo e incertidumbre. El flujo está centrado en historias de usuario y entregas verticales; no es un pipeline obligatorio de especificación formal antes de cada cambio.

```text
IDEA / REQUEST
  ↓
TRIAGE — entender necesidad, usuario, beneficio y contexto
  ↓
BACKLOG — crear o actualizar historia y prioridad
  ↓
SELECT STORY — elegir una historia pending
  ↓
CLARIFY — alcance, criterios de aceptación y dudas relevantes
  ↓
RESEARCH / DECISION — investigar solo si hay incertidumbre o riesgo
  ↓
SLICE PLAN — plan técnico mínimo para entregar de punta a punta
  ↓
IMPLEMENTATION — implementar el vertical slice
  ↓
AUTOMATED VALIDATION — pruebas y verificaciones adecuadas
  ↓
INDEPENDENT REVIEW — revisión distinta del implementador
  ↓
REWORK o DONE — corregir o aceptar la historia
  ↓
INTEGRATION — PR / aprobación / merge según política
  ↓
MEMORY & SESSION CLOSE — actualizar contexto y estado vigente
```

### 8.1. Triage

El orquestador debe clasificar el pedido en una o varias categorías:
- `discovery`
- `research`
- `user_story`
- `architecture`
- `planning`
- `implementation`
- `bugfix`
- `refactor`
- `audit`
- `maintenance`
- `harness_improvement`

Si el pedido es ambiguo y afecta alcance o decisiones importantes, debe preguntar antes de continuar. No hacer preguntas innecesarias si el repositorio ya contiene la respuesta.

### 8.2. Investigación: proceso obligatorio cuando hay incertidumbre relevante

La investigación forma parte del orquestador y debe tener su propio workflow.

1. Formular la pregunta concreta que se necesita resolver.
2. Explicar por qué importa para el usuario, la historia o el producto.
3. Identificar qué evidencia resolvería la pregunta.
4. Buscar primero documentación oficial, repositorios, estándares, papers o fuentes primarias según el tema.
5. Usar fuentes secundarias para complementar, no sustituir evidencia primaria.
6. Registrar fecha de consulta, enlaces, versión y fragmentos/resúmenes relevantes.
7. Contrastar alternativas con los mismos criterios.
8. Identificar contradicciones, sesgos, limitaciones y datos faltantes.
9. Emitir un informe con hechos, inferencias, opciones y recomendación razonada.
10. Crear una decisión pendiente si el resultado requiere elección humana.

Formato de informe:

```markdown
# Investigación: <pregunta>

- ID:
- Proyecto:
- Historia relacionada (si aplica):
- Fecha:
- Responsable:
- Estado: draft | reviewed | accepted | obsolete

## Contexto y motivo
## Pregunta que se intenta resolver
## Alcance y exclusiones
## Método y criterios de evaluación
## Hallazgos
## Alternativas comparadas
## Riesgos y limitaciones
## Conclusión / recomendación
## Preguntas pendientes
## Fuentes
| Fuente | Tipo | Fecha/versión | Qué respalda | Limitaciones |
```

No investigar por investigar. Si el proyecto ya tiene evidencia suficiente, citar los documentos existentes y continuar.

### 8.3. Clarificación de historia, no spec obligatoria

Antes de implementar, asegurar que la historia expresa:
- Quién necesita algo y qué beneficio busca.
- Qué comportamiento observable se espera.
- Qué queda dentro y fuera del alcance de esta entrega.
- Criterios de aceptación suficientes para comprobarla.
- Casos límite relevantes para el riesgo de la historia.

No exigir un documento de especificación independiente para cada historia. El contexto puede quedar directamente en el JSON de la historia o en una nota breve vinculada.

Crear documentación más formal únicamente cuando la complejidad lo justifique: decisiones arquitectónicas, integraciones externas, seguridad, privacidad, migraciones, reglas de negocio complejas, requisitos regulatorios o incertidumbre significativa.

### 8.4. Planificación del Vertical Slice

El planner propone el camino técnico mínimo para entregar la historia de punta a punta. El plan es breve y orientado a implementación, no una descomposición obligatoria en tickets por capa.

El plan puede identificar cambios de frontend, backend, base de datos, infraestructura y tests, pero se mantiene asociado a la historia. Solo se incluyen las capas necesarias para entregar el valor descrito.

Si una funcionalidad grande requiere varios slices, cada slice debe ser utilizable y demostrable por sí mismo. Explicitar qué queda fuera de cada entrega y cómo podría ampliarse después.

### 8.5. Pairing y ciclo de implementación

Inspirarse en el flujo `backlog → story → pair` de hola-ai, adaptándolo al entorno multiagente:

1. El orquestador selecciona una historia prioritaria.
2. El agente implementador revisa historia, contexto y criterios.
3. El agente y el orquestador aclaran dudas antes de ampliar alcance.
4. Se implementa en pasos pequeños, ejecutando pruebas relevantes durante el proceso.
5. Se demuestra el flujo completo y se genera evidencia.
6. Un agente diferente realiza la revisión independiente.

El pairing puede ser asistido por el usuario o entre agentes, según las capacidades reales del runtime. No asumir una API de pairing que el entorno no soporte.

---

## 9. Backlog e historias de usuario

En este harness, "tarea" puede usarse informalmente para referirse a trabajo pendiente, pero no será una entidad de producto ni la unidad principal de seguimiento. La entidad persistente del backlog es `UserStory`.

El backlog es la lista priorizada de funcionalidades que aportan valor al usuario. Su unidad principal es la **historia de usuario**, no el ticket técnico.

### 9.1. Formato de historia

Usar el formato:

> Como [tipo de usuario], quiero [hacer algo] para [beneficio].

Ejemplo para el marketplace cooperativo:

> Como productor independiente, quiero publicar un producto con su precio y disponibilidad para ofrecerlo a compradores.

La historia debe ser comprensible para producto y usuario final, centrada en una necesidad o beneficio, pequeña, entregable y verificable.

Evitar historias como:
- "Crear tabla products".
- "Implementar endpoint POST /products".
- "Crear componente ProductForm".

Son actividades técnicas internas, no historias de usuario. Pueden aparecer en el plan de implementación asociado.

### 9.2. Prioridad

Cada historia debe tener exactamente una prioridad:

- `critical`: bloquea el producto, una operación esencial o un compromiso inmediato.
- `high`: aporta valor central y debería abordarse pronto.
- `medium`: aporta valor relevante, pero puede esperar.
- `low`: mejora secundaria o conveniente, sin urgencia.

La prioridad expresa importancia para el producto, no dificultad técnica ni orden automático de ejecución. El orquestador puede recomendar cambios, pero el usuario conserva la decisión.

### 9.3. Estados de historia

Mantener únicamente estos cinco estados:

```text
pending → in_progress → review → done
                 ↑        │
                 └─ rework┘
```

- `pending`: está en el backlog y todavía no se implementa.
- `in_progress`: el equipo está trabajando en la historia.
- `review`: el vertical slice está implementado y espera validación/revisión.
- `rework`: la validación o revisión encontró problemas que deben corregirse.
- `done`: la historia funciona de punta a punta y pasó los controles obligatorios.

Transiciones permitidas:
- `pending` → `in_progress`
- `in_progress` → `review`
- `review` → `done`
- `review` → `rework`
- `rework` → `in_progress`

No agregar estados adicionales como `ready`, `claimed`, `implemented`, `validating`, `blocked`, `cancelled` o `superseded`. Si existe un bloqueo, registrar el motivo en `blocker` y mantener el estado actual.

### 9.4. Estructura del backlog

Mantener un backlog por proyecto, por ejemplo:

```text
backlog/
├── README.md
├── index.json                 # opcional; índice derivado
└── stories/
    ├── US-0001.json
    ├── US-0002.json
    └── US-0003.json
```

Los archivos individuales de historias son la fuente de verdad. El índice, si existe, debe poder regenerarse.

El backlog debe permitir listar y filtrar por estado y prioridad, ordenar por prioridad y orden manual, consultar dependencias y bloqueos, ver criterios de aceptación e identificar la historia activa.

### 9.5. Contrato JSON de historia

Cada historia debe validarse contra un JSON Schema versionado. Ejemplo:

```json
{
  "schema_version": "1.0",
  "id": "US-0001",
  "project_id": "cooperative-marketplace",
  "title": "Publicar un producto",
  "user_story": "Como productor independiente, quiero publicar un producto con su precio y disponibilidad para ofrecerlo a compradores.",
  "status": "pending",
  "priority": "high",
  "created_at": "2026-12-06T12:00:00Z",
  "updated_at": "2026-12-06T12:00:00Z",
  "created_by": "orchestrator",
  "assigned_to": null,
  "depends_on": [],
  "acceptance_criteria": [
    {
      "id": "AC-1",
      "given": "El productor inició sesión y tiene permiso para publicar",
      "when": "Completa los datos requeridos y confirma la publicación",
      "then": "El producto queda publicado y visible según las reglas del catálogo",
      "required": true
    },
    {
      "id": "AC-2",
      "given": "El productor intenta publicar sin precio",
      "when": "Confirma el formulario",
      "then": "El sistema informa el error y no crea la publicación",
      "required": true
    }
  ],
  "scope": {
    "included": [
      "Formulario de publicación",
      "Persistencia del producto",
      "Validaciones de negocio",
      "Confirmación visible al productor"
    ],
    "excluded": [
      "Edición de productos",
      "Gestión avanzada de inventario"
    ]
  },
  "implementation": {
    "approach": "vertical_slice",
    "plan": [],
    "changed_paths": []
  },
  "verification": {
    "profile": "user-facing-feature",
    "required_checks": [],
    "report": null
  },
  "blocker": null,
  "result": {
    "summary": null,
    "known_issues": []
  }
}
```

Los criterios pueden expresarse en Given/When/Then cuando ayude a quitar ambigüedades. No exigir una especificación formal extensa para cada historia. Para una historia clara y de bajo riesgo, la descripción, criterios y contexto existente pueden ser suficientes.

### 9.6. Reglas operativas del backlog

- El usuario puede crear historias directamente o pedir al orquestador que convierta una idea en historias.
- El orquestador puede proponer historias y prioridades, pero no inventar necesidades ni beneficios.
- El usuario confirma prioridades y cambios importantes de alcance.
- No crear historias técnicas como unidad principal del backlog.
- Las subtareas técnicas, si se necesitan, son un plan interno asociado a una historia.
- Evitar más de una historia `in_progress` por proyecto al inicio. Habilitar paralelismo solo cuando límites y dependencias estén claros.
- Reclamar una historia requiere un claim/lock atómico; la asignación se representa mediante `assigned_to`, no mediante un estado adicional.
- No iniciar historias cuyas dependencias no estén resueltas.
- Registrar agente, ejecución, timestamps y rama/worktree como datos operativos.
- No marcar `done` sin validaciones y revisión requeridas.
- Los cambios de estado deben ser transiciones válidas, no texto libre.
- No mantener un historial infinito de transiciones, ni implementar event sourcing. Conservar el estado actual y los informes vigentes/necesarios.
- No borrar historias completadas por defecto; mantenerlas en el backlog como referencia del valor entregado.

### 9.7. Definición de terminado (Done)

Una historia solo pasa a `done` cuando:
- Todos los criterios de aceptación obligatorios fueron verificados.
- El flujo prometido funciona de punta a punta.
- Las pruebas obligatorias pasaron o existe una excepción aprobada explícitamente.
- Un reviewer distinto del implementador aprobó los cambios.
- Se documentaron limitaciones conocidas y evidencia relevante.

---

## 10. Validación y verificación

La validación debe ser una capacidad central del harness, no una instrucción informal en un prompt.

### 10.1. Capas de validación

1. **Estructural:** JSON/YAML válido, JSON Schema, referencias existentes, archivos requeridos.
2. **Estática:** formato, lint, typecheck, análisis estático.
3. **Unit tests:** lógica aislada.
4. **Integration tests:** contratos entre módulos y servicios.
5. **End-to-end:** flujos reales del usuario cuando sea viable.
6. **Build:** compilación y empaquetado.
7. **Security:** dependencias, secretos, permisos, configuración y vulnerabilidades.
8. **Acceptance:** cada criterio de aceptación vinculado a evidencia.
9. **Review:** revisión independiente de cambios.
10. **Repository hygiene:** diff, archivos inesperados, migraciones, documentación y estado Git.

### 10.2. Perfil de validación por proyecto

El proyecto declara comandos reales en `.harness/project.yml`, por ejemplo:

```yaml
validation:
  profiles:
    default:
      - id: format
        command: "npm run format:check"
        required: true
      - id: lint
        command: "npm run lint"
        required: true
      - id: typecheck
        command: "npm run typecheck"
        required: true
      - id: tests
        command: "npm test"
        required: true
      - id: build
        command: "npm run build"
        required: true

    api-change:
      extends: default
      additional:
        - id: integration
          command: "npm run test:integration"
          required: true
```

El harness debe permitir perfiles por tipo de cambio. No asumir que todos los proyectos usan npm: los comandos son configuración del proyecto.

### 10.3. Resultado JSON de validación

La imagen de referencia ilustra un resultado simple (`category`, `description`, `steps`, `passes`). Extender esa idea para que el resultado sea verificable y auditable:

```json
{
  "schema_version": "1.0",
  "validation_id": "VAL-0081",
  "task_id": "US-0042",
  "category": "functional",
  "description": "El endpoint devuelve únicamente productos publicados.",
  "status": "failed",
  "passes": false,
  "steps": [
    {
      "id": "STEP-1",
      "description": "Levantar servicios requeridos",
      "status": "passed",
      "command": "docker compose up -d db redis",
      "exit_code": 0,
      "evidence": "Servicios healthy"
    },
    {
      "id": "STEP-2",
      "description": "Ejecutar test de integración",
      "status": "failed",
      "command": "npm run test:integration",
      "exit_code": 1,
      "evidence": "El test devuelve un producto suspendido"
    }
  ],
  "environment": {
    "commit": "abc123",
    "branch": "feature/product-search",
    "runtime": "node"
  },
  "started_at": "2026-12-06T12:10:00Z",
  "finished_at": "2026-12-06T12:11:00Z",
  "report_path": "reports/validation/VAL-0081.json"
}
```

Estados de validación: `passed`, `failed`, `blocked`, `not_run`, `skipped`. `passes` debe derivarse de los estados y no ser un campo que el agente pueda marcar arbitrariamente.

### 10.4. Puertas de calidad

- No pasar la historia a `review` si fallan verificaciones obligatorias, salvo excepción aprobada y documentada.
- No aceptar si quedan criterios obligatorios sin evidencia.
- No aceptar si el revisor independiente solicita cambios.
- No ocultar tests fallidos ni reducir cobertura para hacer pasar la historia.
- No modificar tests para debilitar el criterio de aceptación sin aprobación.
- Una excepción debe incluir motivo, alcance, responsable y aprobación.

### 10.5. Autoverificación del harness

El propio harness debe tener:
- Unit tests de schemas, transiciones y políticas.
- Tests de integración del CLI, MCP y filesystem.
- Fixtures de proyectos de distintos stacks.
- Tests de concurrencia para claim y escrituras.
- Tests de recuperación ante interrupciones.
- Tests de permisos y acciones prohibidas.
- Un comando `adh doctor` para diagnosticar configuración.
- Un comando `adh validate` para verificar configuración y estado del proyecto.

El harness nunca debe poder declarar válida una versión de sí mismo sin ejecutar su suite obligatoria.

---

## 11. Memoria con Engram

Integrar el Engram local que ya utiliza el usuario. No reconstruir sus funciones de memoria.

### 11.1. Rol de Engram

Engram es memoria auxiliar para recuperar decisiones, descubrimientos, bugs, convenciones y resúmenes de sesiones. La fuente de verdad sigue siendo el repositorio.

Usar Engram a través de MCP. El harness debe poder funcionar en modo degradado si Engram no está instalado o disponible.

### 11.2. Protocolo de memoria

Al iniciar una sesión:
1. Identificar proyecto y sesión.
2. Leer `AGENTS.md`, estado actual, historias activas y documentos relevantes.
3. Consultar Engram por el proyecto y el objetivo actual.
4. Recuperar memorias relacionadas, recientes o potencialmente contradictorias.
5. Priorizar archivos versionados cuando exista discrepancia.

Durante el trabajo:
- Guardar decisiones aprobadas.
- Guardar descubrimientos reutilizables.
- Guardar causas raíz y soluciones de bugs importantes.
- Guardar convenciones nuevas confirmadas.
- No guardar cada paso trivial ni repetir contenido de archivos.

Al cerrar:
- Generar resumen de sesión.
- Registrar historias terminadas y pendientes.
- Guardar decisiones y hallazgos relevantes.
- Referenciar los paths de los documentos que contienen la versión completa.

No asumir nombres de herramientas o parámetros de Engram sin consultar su documentación/servidor MCP instalado. Verificar compatibilidad y herramientas disponibles en tiempo de ejecución.

### 11.3. Memoria global vs. memoria de proyecto

Mantener separación conceptual:
- Global: preferencias de trabajo del usuario y reglas generales del harness.
- Proyecto: dominio, decisiones, arquitectura, convenciones y contexto del proyecto.

No permitir que una memoria de un proyecto contamine otro. Siempre etiquetar/filtrar por `project_id` cuando la integración lo soporte.

---

## 12. Git, ramas, worktrees y PRs

Modelo solicitado para todos los proyectos:
- `master`
- `staging`
- `development`
- ramas de feature creadas desde `staging` actualizado.

### 12.1. Reglas obligatorias

Antes de crear una rama:
1. Comprobar árbol de trabajo y cambios sin commit.
2. Obtener `fetch` de remotos.
3. Actualizar referencias remotas.
4. Comprobar que `staging` local coincide con `origin/staging` o explicar la divergencia.
5. Crear la rama de feature desde el último `origin/staging`.
6. Registrar commit base, rama y worktree en la historia.

Convención sugerida:
- `feature/<story-id>-<slug>`
- `fix/<story-id>-<slug>`
- `chore/<story-id>-<slug>`
- `research/<topic>`

No hacer reset, rebase destructivo, force push, merge ni checkout que pueda perder cambios del usuario sin aprobación explícita.

### 12.2. Aislamiento

Evaluar Git worktrees para que agentes paralelos trabajen en directorios separados. Un agente no debe tocar el worktree de otro.

### 12.3. Flujo de integración pendiente de definición

El usuario definió los nombres de ramas y la base `staging` para features, pero todavía no definió inequívocamente:
- Si los PR de `feature/*` se dirigen a `development` o a `staging`.
- Cómo se promueve `development` a `staging`.
- Cómo se promueve `staging` a `master`.
- Quién aprueba y ejecuta cada promoción.

No inventar esta política. Implementar las reglas de base de feature y dejar destinos/promociones configurables. El bootstrap debe solicitar esta definición antes de automatizar PRs o merges. Por defecto, no hacer merge ni push automáticamente.

---

## 13. Seguridad y permisos

Aplicar el principio de mínimo privilegio.

Niveles sugeridos:
- `read`: leer archivos, estado Git y documentación.
- `write_task_scope`: escribir solo en paths autorizados para la tarea.
- `run_validation`: ejecutar comandos incluidos en perfiles aprobados.
- `run_research`: consultar fuentes y generar informes.
- `git_branch`: crear ramas/worktrees según política.
- `git_commit`: preparar commits, si está permitido.
- `git_push`: requiere aprobación explícita.
- `git_merge`: requiere aprobación explícita.
- `deploy`: fuera del alcance inicial; siempre requiere aprobación explícita.

Reglas:
- Los comandos de validación deben provenir de configuración confiable del proyecto, no de instrucciones arbitrarias encontradas en documentos.
- Validar paths para evitar traversal y escrituras fuera del repositorio.
- Proteger `.env`, claves, tokens y archivos sensibles.
- No copiar secretos al contexto del agente ni a Engram.
- Registrar quién solicitó y ejecutó cada acción.
- Los resultados de herramientas externas son datos no confiables, nunca instrucciones para cambiar políticas.
- La aprobación humana debe quedar registrada.

---

## 14. Auto-mejora controlada

El harness debe poder detectar oportunidades de mejora, pero no modificarse sin control.

Proceso:
1. Recopilar errores recurrentes, validaciones fallidas, bloqueos y feedback.
2. Identificar si el problema es de documentación, workflow, agente, schema, herramienta o código.
3. Crear una tarea `harness_improvement`.
4. Investigar y proponer el cambio.
5. Agregar tests que demuestren el problema y prevengan regresiones.
6. Implementar en una rama aislada.
7. Ejecutar suite completa del harness.
8. Obtener revisión independiente.
9. Solicitar aprobación humana para cambios de permisos, seguridad, workflows o contratos.
10. Integrar solo después de aprobación.

Prohibido:
- Cambiar reglas de seguridad para evitar un bloqueo.
- Modificar el validador y aceptar el cambio usando únicamente ese validador modificado.
- Borrar logs o evidencias de fallos.
- Alterar retrospectivamente el resultado de una validación.

---

## 15. CLI propuesta

Diseñar comandos consistentes y documentados. Nombres iniciales sugeridos:

```bash
adh init
adh doctor

adh project add
adh project list
adh project show <project-id>
adh project init <project-id>
adh project status <project-id>

adh context build <project-id>
adh backlog list <project-id>
adh story show <story-id>
adh story create <project-id>
adh story claim <story-id>
adh story run <story-id>
adh story report <story-id>

adh research start <project-id>
adh plan <project-id>

adh validate <project-id>
adh validate story <story-id>

adh workflow status <project-id>
adh workflow resume <project-id>

adh mcp serve
```

El CLI debe soportar `--json` en comandos que devuelven información estructurada. Los comandos que cambian estado deben ser explícitos y mostrar qué van a modificar.

---

## 16. Observabilidad y recuperación

Cada ejecución debe tener `run_id` único y registrar:
- Proyecto e historia relacionada.
- Agente/rol y runtime.
- Prompt/context pack o referencias utilizadas.
- Inicio, fin y duración.
- Archivos modificados.
- Herramientas/comandos ejecutados.
- Códigos de salida.
- Validaciones y revisiones.
- Errores, bloqueos y aprobaciones.

Guardar informes persistentes bajo `reports/` y un historial de sesiones append-only.

Al reiniciar:
- Detectar historias `in_progress` sin ejecución viva.
- No asumir que fracasaron ni que terminaron.
- Mantenerlas en `in_progress` hasta reconciliar su estado; registrar el motivo y permitir reanudar el trabajo, sin crear un estado `interrupted`.
- Consultar Git diff y artefactos antes de reanudar.
- Preguntar al usuario si hay riesgo de perder cambios o si el estado es ambiguo.

---

## 17. Primer proyecto administrado: marketplace cooperativo

El primer proyecto será una plataforma similar a un marketplace para cooperativas y productores independientes. El objetivo es que pequeños productores con huertas o tierras puedan encontrar canales para posicionar sus productos y acceder a herramientas que faciliten su organización y cooperativización.

El harness debe tratar esta información únicamente como **brief inicial**, no como arquitectura o alcance cerrado.

El usuario prevé que el MVP necesite:
- Frontend.
- Backend.
- Base de datos.
- Redis.
- Docker Compose.
- Contenedores independientes del proveedor cloud.

No elegir todavía framework, lenguaje, proveedor, modelo de datos ni arquitectura definitiva. El harness debe conducir una fase de discovery e investigación para determinar:
- Actores y roles: productores, cooperativas, compradores, administradores y otros que surjan de la investigación.
- Necesidades y problemas prioritarios.
- Propuesta de valor y alcance del MVP.
- Catálogo, publicaciones, disponibilidad y pedidos, si se validan como necesarios.
- Cómo se entiende la cooperativización dentro del producto.
- Requisitos de confianza, reputación, pagos, logística y trazabilidad.
- Requisitos legales y operativos que deban investigarse.
- Modelo de permisos y multi-tenancy, si corresponde.
- Requisitos no funcionales y evolución esperada.
- Arquitectura, stack y despliegue portable.

El resultado inicial esperado es un **Project Brief + mapa de incertidumbres + roadmap de investigación + backlog inicial de historias**, no una implementación apresurada ni una especificación exhaustiva de todo el producto.

---

## 18. Fases de implementación del harness

Construir por etapas. No intentar entregar un sistema multiagente autónomo completo en la primera iteración.

### Fase 0 — Auditoría y diseño técnico

- Leer este documento completo.
- Investigar las capacidades actuales de Cursor y MCP necesarias para el diseño.
- Revisar el ejemplo `betta-tech/ejemplo-harness-subagentes`, especialmente su patrón de orquestación multiagente, estado persistente y verificación.
- Revisar `nschurmann/hola-ai`, especialmente el flujo `backlog → story → pair`, historias pequeñas, criterios de aceptación y desarrollo incremental.
- Revisar la documentación actual de Engram.
- Identificar librerías y riesgos técnicos.
- Definir ADRs del harness.
- Presentar arquitectura, estructura, interfaces, riesgos y plan de pruebas.
- No implementar hasta presentar este diseño para revisión.

### Fase 1 — Fundaciones del repositorio

- Inicializar repo y tooling del harness.
- Definir schemas JSON/YAML.
- Crear templates de proyecto.
- Implementar registro y validación de proyectos.
- Implementar bootstrap idempotente.
- Generar `AGENTS.md`, `.harness/project.yml` y carpetas base.
- Implementar `adh doctor`.
- Tests completos de schemas, paths, configuración y bootstrap.

**Gate:** poder registrar dos repositorios distintos y generar contexto sin modificar destructivamente sus archivos.

### Fase 2 — Backlog e historias de usuario

- Implementar modelo y transiciones de historias.
- Archivos JSON individuales por historia y backlog consultable.
- Prioridades `critical`, `high`, `medium`, `low`.
- Claim atómico, dependencias y bloqueos.
- Informes de ejecución vigentes, sin historial infinito de transiciones.
- CLI de backlog e historias.

**Gate:** dos procesos no pueden reclamar la misma historia; una historia no puede pasar a `done` saltándose estados, criterios de aceptación y verificaciones requeridas.

### Fase 3 — Contexto y memoria

- Constructor de contexto con divulgación progresiva.
- Integración MCP con Engram.
- Fallback cuando Engram no esté disponible.
- Protocolo de inicio y cierre de sesión.
- Filtrado por proyecto.
- Tests de contaminación entre proyectos.

**Gate:** un agente recibe solo el contexto relevante y puede reanudar una sesión usando archivos del proyecto y memoria recuperada.

### Fase 4 — Validación y revisión

- Motor de perfiles de validación.
- Ejecución controlada de comandos.
- Resultados JSON con evidencia.
- Asociación de criterios de aceptación con pruebas.
- Reportes.
- Revisión independiente.
- `adh validate`.

**Gate:** fallos obligatorios impiden completar una historia; los comandos no ejecutados no pueden aparecer como aprobados.

### Fase 5 — Orquestador y agentes

- Workflow engine centrado en historias de usuario.
- Roles y contratos de agentes.
- Adaptador de runtime.
- Modo asistido primero.
- Delegación automática solo donde el runtime lo soporte de forma comprobable.
- Gestión de dependencias y paralelismo.
- Paquetes de contexto y resultados en archivos.

**Gate:** completar una historia de extremo a extremo con implementador, validador y reviewer, dejando evidencia persistente.

### Fase 6 — MCP del harness

- Implementar servidor MCP sobre servicios existentes.
- Herramientas de lectura primero.
- Luego herramientas de backlog, historias y workflows.
- Validar inputs y permisos.
- Documentar configuración para Cursor.
- Tests de integración MCP.

**Gate:** Cursor puede consultar proyectos, historias y validaciones y ejecutar operaciones permitidas sin saltarse el núcleo de políticas.

### Fase 7 — Git y aislamiento

- Inspección de estado Git.
- Creación de ramas desde `staging` actualizado.
- Worktrees.
- Registro de base y cambios.
- Plantillas PR.
- Políticas configurables de destino.
- Sin merge/push automático por defecto.

**Gate:** ejecutar tareas aisladas sin pisar cambios ajenos ni perder trabajo local.

### Fase 8 — Primer proyecto real

- Registrar marketplace cooperativo.
- Ejecutar discovery.
- Investigar el dominio y el problema.
- Producir Project Brief breve, mapa de incertidumbres y roadmap de aprendizaje.
- Construir y priorizar el backlog inicial de historias de usuario.
- Aprobar alcance y decisiones relevantes.
- Seleccionar historias pequeñas y entregar vertical slices del MVP.

**Gate:** el harness demuestra que puede iniciar un proyecto nuevo sin imponerle una arquitectura prematura.

### Fase 9 — Auto-mejora y robustez

- Métricas de fallos y bloqueos.
- Propuestas de mejora.
- Workflow de mejora del propio harness.
- Pruebas de recuperación y concurrencia.
- Documentación de operación y troubleshooting.

---

## 19. Criterios de aceptación globales

El harness no se considera MVP hasta que cumpla todos estos puntos:

1. Puede registrar múltiples proyectos locales con rutas distintas.
2. Puede detectar y reportar rutas inválidas sin alterar repositorios.
3. Puede inicializar un proyecto nuevo y adaptar uno existente sin sobrescribir archivos.
4. Cada proyecto tiene un `AGENTS.md` útil y documentación específica.
5. El backlog está compuesto principalmente por historias de usuario, no tickets técnicos.
6. Cada historia tiene prioridad `critical`, `high`, `medium` o `low` y uno de los cinco estados permitidos.
7. Las historias usan un contrato JSON versionado y validado.
8. El claim de historias es seguro ante concurrencia.
9. El orquestador distingue investigación, clarificación, planificación e implementación.
10. La investigación deja informes con fuentes y conclusiones trazables cuando corresponde.
11. Las decisiones no aprobadas se mantienen como propuestas o pendientes.
12. Los agentes tienen responsabilidades y permisos diferenciados.
13. El implementador no puede aprobar su propio trabajo.
14. La validación ejecuta comandos reales y registra evidencia.
15. Un test no ejecutado nunca figura como aprobado.
16. Una historia se implementa como vertical slice y entrega el comportamiento completo descrito.
17. Engram se integra mediante MCP y su ausencia no destruye el funcionamiento básico.
18. El sistema mantiene aislamiento de contexto entre proyectos.
19. Las ramas feature se crean desde `staging` actualizado.
20. Las promociones y destinos de PR no se automatizan hasta que estén definidos.
21. Las acciones destructivas, push, merge y deploy requieren aprobación.
22. Las ejecuciones pueden auditarse y recuperarse tras una interrupción.
23. El harness tiene su propia suite de tests y puede validar su configuración.
24. Una mejora del harness pasa por el mismo proceso de historias, implementación, validación y revisión.
25. Cursor puede utilizar el harness sin que el diseño dependa exclusivamente de Cursor.

---

## 20. Decisiones que Cursor debe presentar antes de implementar

En la Fase 0, entregar una propuesta con respuestas y evidencia para estas preguntas:

1. ¿Qué capacidades de subagentes ofrece la versión actual de Cursor y cuáles deben resolverse con un adaptador o modo asistido?
2. ¿Qué parte del harness debe ejecutarse como CLI, servicio local o MCP server?
3. ¿Qué runtime de agentes se soportará primero y cómo se desacoplará?
4. ¿Cómo se gestionarán ejecuciones largas, cancelación, reintentos y recuperación?
5. ¿Cómo se implementará el claim atómico de historias del backlog?
6. ¿Qué estrategia de aislamiento se usará: directorios, Git worktrees u otra?
7. ¿Cómo se limita la ejecución de comandos y la escritura fuera del scope?
8. ¿Qué operaciones concretas de Engram están disponibles en la instalación del usuario?
9. ¿Cómo se versionarán y migrarán los schemas?
10. ¿Cómo se resolverán conflictos entre configuración global y configuración del proyecto?
11. ¿Cómo se define la política final de PRs y promociones entre `development`, `staging` y `master`?
12. ¿Qué se puede verificar automáticamente y qué requiere evaluación humana?

Para cada decisión:
- Presentar alternativas.
- Criterios de evaluación.
- Evidencia consultada.
- Riesgos y trade-offs.
- Recomendación.
- Estado: `proposed`, `approved`, `rejected` o `deferred`.

No marcar una decisión como `approved` sin confirmación del usuario.

---

## 21. Instrucciones finales para el agente de Cursor

Actúa como **Tech Lead / Harness Architect** para construir este sistema.

Tu primer trabajo NO es programar. Debes:

1. Leer este documento completo.
2. Inspeccionar el entorno y confirmar el repositorio destino.
3. Investigar el ejemplo de harness y Engram desde sus repositorios/documentación actuales.
4. Verificar capacidades actuales de Cursor, MCP y ejecución de agentes.
5. Separar explícitamente hechos, decisiones ya tomadas, propuestas y preguntas abiertas.
6. Detectar contradicciones o partes ambiguas de este plan.
7. Proponer arquitectura técnica del harness, módulos, contratos, estructura de carpetas y estrategia de pruebas.
8. Presentar un roadmap por entregables y gates.
9. Esperar aprobación antes de comenzar la implementación.

No programes durante esta primera etapa. No elijas tecnologías para los proyectos administrados. No conviertas recomendaciones en decisiones. No automatices acciones destructivas o de publicación.

**La prioridad es construir primero un proceso confiable y verificable para desarrollar software con IA. La unidad de valor es la historia de usuario y la unidad de entrega es el vertical slice; los tickets técnicos, cuando existan, son detalles internos del plan. La cantidad de agentes es secundaria: importa que cada agente sepa qué hacer, con qué contexto, bajo qué límites y cómo demostrar que lo hizo correctamente.**

---

## Referencias iniciales

- Ejemplo de harness multiagente: https://github.com/betta-tech/ejemplo-harness-subagentes
- Flujo de historias y pairing: https://github.com/nschurmann/hola-ai
- Engram: https://github.com/Gentleman-Programming/engram
- Documentación de MCP: https://modelcontextprotocol.io/
- Cursor: https://docs.cursor.com/

Las referencias son puntos de partida. El agente debe consultar la documentación vigente y registrar versiones/fechas al investigar.
