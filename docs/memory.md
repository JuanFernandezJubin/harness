# Memoria Engram en ADH

Engram es memoria auxiliar. La fuente de verdad sigue siendo el repositorio.

## Integración

ADH usa el CLI local `engram` (no reimplementa su DB):

- `engram search ... --project <id>`
- `engram save ... --project <id>`
- `engram context <id>` (post-filtrado)
- `engram doctor --json --project <id>`

Si el binario o `~/.engram` no están disponibles, el harness sigue en modo `degraded` solo con archivos del repo.

## Comandos

```bash
npx tsx src/cli.ts memory status
npx tsx src/cli.ts memory search harness --query "AGENTS"
npx tsx src/cli.ts memory context harness --query "validation"
npx tsx src/cli.ts memory save harness --title "Decision X" --content "**What**: ...\n**Why**: ..." --type decision
npx tsx src/cli.ts memory doctor harness
```

## Protocolo de sesión

- `session start` consulta Engram filtrado por `project_id` y guarda `memory_hits` en el JSON de sesión.
- `session end` guarda un resumen auxiliar en Engram (`type=learning`) salvo `--no-memory` (si se agrega) / `saveMemory:false` en API.

## Aislamiento

Toda búsqueda/guardado lleva `project_id`. Los hits de otros proyectos se descartan aunque Engram los mezcle en `context`.

## MCP

- Lectura: `harness_memory_status|search|context|doctor`
- Escritura: `harness_memory_save` (requiere `mcp serve --writes`)
