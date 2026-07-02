# MongoDB Codex Plugin

This repo-local plugin connects Codex to MongoDB through MongoDB's official MCP server.

By default it points at the pharmacy app's local development database:

```text
mongodb://127.0.0.1:27017/premium_pharmacy
```

The MCP server is configured with `--readOnly` and `MDB_MCP_READ_ONLY=true` so Codex can inspect collections, schemas, indexes, and query data without modifying the database.

## Setup

1. Install Node.js `20.19+`, `22.12+`, or `24+`.
2. Start MongoDB locally or update [`.mcp.json`](./.mcp.json) with your Atlas connection string.
3. Use a dedicated read-only MongoDB user for any shared, staging, or production database.
4. Do not commit real credentials. Prefer local environment-specific plugin config for secrets.

For Atlas, replace `MDB_MCP_CONNECTION_STRING` with a read-only connection string:

```json
{
  "MDB_MCP_READ_ONLY": "true",
  "MDB_MCP_CONNECTION_STRING": "mongodb+srv://readonly-user:<password>@cluster.example.mongodb.net/premium_pharmacy"
}
```

## Useful Prompts

- Inspect the MongoDB collections for this pharmacy app.
- Explain the schema for the products collection.
- Find indexes that would improve medicine search and admin filtering.

## Write Access

Keep this plugin read-only unless you are intentionally working against a disposable development database. For pharmacy data, use backend migrations, seed scripts, or admin-reviewed workflows for writes.
