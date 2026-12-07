# ADH MCP server

```bash
# read-only (default)
npx tsx src/cli.ts mcp serve

# enable write tools
npx tsx src/cli.ts mcp serve --writes
# or: ADH_MCP_WRITES=1 npx tsx src/cli.ts mcp serve
```

## Cursor config example

```json
{
  "mcpServers": {
    "adh": {
      "command": "npx",
      "args": [
        "tsx",
        "/absolute/path/to/harness/src/cli.ts",
        "mcp",
        "serve",
        "--writes"
      ],
      "env": {
        "ADH_HOME": "/home/YOU/.adh"
      }
    }
  }
}
```

## Read tools

- `harness_project_list`
- `harness_project_show`
- `harness_project_status`
- `harness_project_context`
- `harness_backlog_list`
- `harness_story_get`
- `harness_workflow_status`
- `harness_memory_status`
- `harness_memory_search`
- `harness_memory_context`
- `harness_memory_doctor`
- `harness_validation_run`

## Write tools (require `--writes` / `ADH_MCP_WRITES=1`)

- `harness_story_create`
- `harness_story_claim`
- `harness_story_transition`
- `harness_story_report`
- `harness_story_blocker`
- `harness_story_review`
- `harness_session_start`
- `harness_session_end`
- `harness_improve_propose`
- `harness_improve_convert`
- `harness_memory_save`

Still denied by policy: push, merge, deploy, arbitrary shell.
All writes go through the same core functions as the CLI (same gates).
