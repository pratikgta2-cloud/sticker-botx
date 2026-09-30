const postgres = require("postgres");
const sql = postgres("postgresql://pratik:PXj4ql8IF-S12WwuFuGYgw@leaner-buffalo-34862.j77.aws-ap-south-1.cockroachlabs.cloud:26257/defaultdb?sslmode=verify-full", {
  ssl: "require", max: 1, connect_timeout: 10
});

sql`SELECT 1 AS ok`.then(r => {
  console.log("New DB connection OK:", r);
  return sql`SELECT current_database(), version()`;
}).then(r => {
  console.log("DB info:", r[0]);
  sql.end();
}).catch(e => {
  console.log("Connection FAILED:", e.message);
  sql.end();
});
