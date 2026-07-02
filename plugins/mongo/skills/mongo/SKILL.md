---
name: mongo
description: Use the MongoDB MCP plugin to inspect MongoDB collections, schemas, indexes, and query behavior for this project. Prefer read-only database access and avoid direct writes unless the user explicitly requests a development-only operation.
---

# MongoDB Plugin

Use this skill when the task needs MongoDB database context, schema discovery, index inspection, query debugging, or Atlas/MongoDB MCP guidance.

## Workflow

1. Prefer the MongoDB MCP tools exposed by this plugin when they are available.
2. Treat database access as read-only by default.
3. For the pharmacy platform, avoid exposing unnecessary customer, prescription, or medical data. Sample only the smallest amount needed to answer the task.
4. Do not run write operations unless the user explicitly asks for them and confirms the target is development or staging.
5. When recommending schema or index changes, implement them in application code, migrations, or seed scripts rather than editing production data directly.

## Configuration

The local plugin MCP config lives at `./.mcp.json` and uses MongoDB's official MCP server:

```json
{
  "command": "npx",
  "args": ["-y", "mongodb-mcp-server@latest", "--readOnly"]
}
```

Set `MDB_MCP_CONNECTION_STRING` to a local or Atlas MongoDB connection string. Use a read-only database user whenever possible.
