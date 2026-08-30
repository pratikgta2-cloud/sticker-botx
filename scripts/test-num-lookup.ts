import { fetchNumberDetails, formatNumberDetailsHtml, validateAccessKey } from "../src/services/num-lookup.js";

async function test() {
  console.log("Testing key validation...");
  const valid1 = await validateAccessKey("PEPECHU839");
  const valid2 = await validateAccessKey("pawpaw");
  const invalid = await validateAccessKey("wrongkey123");
  console.log(`PEPECHU839 valid: ${valid1} (expected true)`);
  console.log(`pawpaw valid: ${valid2} (expected true)`);
  console.log(`wrongkey123 valid: ${invalid} (expected false)`);

  console.log("\nTesting API fetch with number 9999999999...");
  const res = await fetchNumberDetails("9999999999");
  console.log("API Response summary:", {
    success: res.success,
    count: res.count,
    query: res.query
  });

  const formatted = formatNumberDetailsHtml(res, "TestUser");
  console.log("\nFormatted HTML Output:\n" + formatted);

  console.log("\nChecking for unwanted credits in output...");
  const hasDarkSoul = formatted.includes("INTERNALDARKSOUL");
  console.log(`Contains @INTERNALDARKSOUL: ${hasDarkSoul} (expected false)`);
  const hasPawPaw = formatted.includes("Paw Paw Bot");
  console.log(`Contains Paw Paw Bot credit: ${hasPawPaw} (expected true)`);

  if (!hasDarkSoul && hasPawPaw && valid1 && !invalid) {
    console.log("\n✅ ALL TESTS PASSED SUCCESSFULLY!");
  } else {
    console.error("\n❌ TESTS FAILED!");
  }
}

test().catch(console.error);
