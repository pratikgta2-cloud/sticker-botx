import { validateAccessKey } from "../src/services/num-lookup.js";
import { sql, initDB } from "../src/db/index.js";

async function testFullKeyFlow() {
  await initDB();

  console.log("1. Creating temporary test key in DB...");
  const testKeyCode = `TESTKEY_${Date.now().toString().slice(-6)}`;
  
  // Create 1-day key with 2 max lookups
  await sql`
    INSERT INTO num_access_keys (key_code, created_by, max_uses, uses_count, is_active, note, expires_at)
    VALUES (${testKeyCode}, 8703900525, 2, 0, true, 'Test Unit Key', NOW() + INTERVAL '1 day')
  `;
  console.log(`Created key: ${testKeyCode} (Max uses: 2)`);

  // First use
  const res1 = await validateAccessKey(testKeyCode);
  console.log("First check (use #1):", res1);
  if (!res1.valid) throw new Error("First check failed");

  // Second use
  const res2 = await validateAccessKey(testKeyCode);
  console.log("Second check (use #2):", res2);
  if (!res2.valid) throw new Error("Second check failed");

  // Third use (should fail with limit reached)
  const res3 = await validateAccessKey(testKeyCode);
  console.log("Third check (use #3 - limit reached):", res3);
  if (res3.valid) throw new Error("Third check should have failed limit");

  // Cleanup test key
  await sql`DELETE FROM num_access_keys WHERE key_code = ${testKeyCode}`;
  console.log("Cleaned up test key.");

  console.log("\n✅ ALL KEY FLOW & LIMIT TESTS PASSED!");
  process.exit(0);
}

testFullKeyFlow().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
