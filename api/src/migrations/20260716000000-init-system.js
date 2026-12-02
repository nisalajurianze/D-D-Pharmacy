/**
 * Migration: 20260716000000-init-system
 * Purpose: Example idempotent initialization schema migration
 */
export async function up(db) {
  console.log("Running migration: 20260716000000-init-system (up)...");
  // idempotent check / operation
  const collections = await db.db.listCollections().toArray();
  const hasMigrationRuns = collections.some(col => col.name === "migration_runs");
  if (!hasMigrationRuns) {
    await db.db.createCollection("migration_runs");
    console.log("Created migration_runs collection.");
  }
}

export async function down(db) {
  console.log("Running migration: 20260716000000-init-system (down)...");
  // rollback operation
}
