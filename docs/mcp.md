# ADH MCP server

```bash
npx tsx src/cli.ts mcp serve
```

## Cursor config example

```json
{
  "mcpServers": {
    "adh": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/harness/src/cli.ts", "mcp", "serve"],
      "env": {
        "ADH_HOME": "/home/YOU/.adh"
      }
    }
  }
}
```

## Tools (initial)

- `harness_project_list`
- `harness_project_show`
- `harness_project_status`
- `harness_project_context`
- `harness_backlog_list`
- `harness_story_get`
- `harness_workflow_status`
- `harness_memory_status`
- `harness_validation_run`

Mutating story claim/transition tools are intentionally limited in this first MCP slice; use the CLI for writes until permissions are hardened.
