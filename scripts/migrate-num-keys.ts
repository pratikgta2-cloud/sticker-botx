import { sql, initDB } from "../src/db/index.js";

async function run() {
  await initDB();
  await sql`ALTER TABLE num_access_keys ADD COLUMN IF NOT EXISTS note TEXT`;
  console.log("✅ Column note ensured in num_access_keys");
  process.exit(0);
}

run().catch(console.error);
