# Operación y troubleshooting — ADH

## Primer arranque

```bash
npx tsx src/cli.ts setup
npx tsx src/cli.ts doctor
```

`setup` crea `~/.adh/config.yml` y, si hace falta, agrega/actualiza en `~/.cursor/mcp.json` los servers `engram` y `adh` (sin borrar otros MCP). Si Engram no está instalado, lo indica y no inventa el binario.

## Comandos útiles

```bash
npx tsx src/cli.ts doctor
npx tsx src/cli.ts setup --check
npx tsx src/cli.ts metrics <project-id>
npx tsx src/cli.ts recover status <project-id>
npx tsx src/cli.ts improve propose <project-id>
npx tsx src/cli.ts improve convert <project-id> IMP-0001
npx tsx src/cli.ts validate <project-id>
npx tsx src/cli.ts workflow status <project-id>
```

## Señales frecuentes

| Señal | Qué mirar | Qué no hacer |
|-------|-----------|--------------|
| Historia `in_progress` vieja | `adh recover status`, diff git, reports | Marcarla `done` sin evidencia |
| `.lock` huérfano | proceso activo / claim en curso | Borrar el lock si hay writer vivo |
| Validation `failed` | `reports/validation/VAL-*.json` | Poner `passes: true` a mano |
| Sesión `open` | `reports/sessions/` | Cerrar sin summary si el trabajo sigue |
| Proposal `IMP-*` | `reports/improvements/` | Convertir a story sin revisar señales |

## Auto-mejora del harness

1. `adh metrics adh` (si este repo está registrado)
2. `adh improve propose adh`
3. Revisar propuestas
4. `adh improve convert adh IMP-XXXX`
5. Claim → implementar → validate → review independiente → done

Prohibido: debilitar validadores para hacerse pasar; borrar evidencia de fallos.

## Recuperación tras interrupción

`adh recover status` solo detecta. No cambia estado solo.
Reconciliar con evidencia y recién ahí `session end`, `story transition` o limpiar lock.

## MCP

```bash
npx tsx src/cli.ts mcp serve
```

Config de ejemplo: `docs/mcp.md`.
