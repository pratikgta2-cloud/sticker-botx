const postgres = require("postgres");

const dbs = {
  new_cockroach: "postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full",
  old_cockroach: "postgresql://pratik:jQ7lqw_txLEvozse7WEivw@chief-loach-32861.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full",
  supabase: "postgresql://postgres.wzzkhoonadvmrnucmpfr:Pratik%408310@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres",
  neon_archive: "postgresql://neondb_owner:npg_XaO0zni4tWMV@ep-lively-cell-axlb1vw5-pooler.c-4.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
};

async function testAll() {
  for (const [name, url] of Object.entries(dbs)) {
    console.log(`\n=== Testing ${name} ===`);
    try {
      const sql = postgres(url, { ssl: "require", max: 1, connect_timeout: 8 });
      const [v] = await sql`SELECT 1 as ok`;
      console.log(`Connected: OK`);
      
      const tables = await sql`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public'
      `;
      console.log(`Tables (${tables.length}):`, tables.map(t => t.table_name).join(", "));
      
      for (const t of tables) {
        try {
          const [{ count }] = await sql`SELECT count(*) FROM ${sql(t.table_name)}`;
          console.log(`  - ${t.table_name}: ${count} rows`);
        } catch (e) {
          console.log(`  - ${t.table_name}: count failed (${e.message})`);
        }
      }
      await sql.end();
    } catch (err) {
      console.log(`Failed: ${err.message}`);
    }
  }
}

testAll();
