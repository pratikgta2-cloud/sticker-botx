import dotenv from "dotenv";
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const OWNER_ID = 7482066292;

async function test() {
  console.log("Sending ephemeral test to OWNER_ID:", OWNER_ID);

  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: OWNER_ID,
      text: "🧪 Testing ephemeral message parameter",
      ephemeral_message_parameters: {
        receiver_user_id: OWNER_ID
      }
    })
  });
  const data = await res.json();
  console.log("Telegram API Result:", JSON.stringify(data, null, 2));
}

test();
