import { sql } from './src/db/index.js';
async function main() {
  const users = await sql`SELECT telegram_id, username, first_name FROM users WHERE username ILIKE '%pratik%'`;
  console.log(users);
  process.exit(0);
}
main();
