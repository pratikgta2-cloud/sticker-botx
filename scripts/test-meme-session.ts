import dotenv from "dotenv";
dotenv.config();
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!);

async function test() {
  try {
    const tableInfo = await sql`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'meme_sessions';
    `;
    console.log("meme_sessions columns:", tableInfo);

    const rows = await sql`SELECT * FROM meme_sessions LIMIT 5;`;
    console.log("meme_sessions rows count:", rows.length);
  } catch (err) {
    console.error("Error querying meme_sessions:", err);
  }
  process.exit(0);
}

test();
