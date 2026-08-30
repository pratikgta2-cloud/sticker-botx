import dotenv from "dotenv";
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;

async function test() {
  const chatId = -1004391522075; // Group where bot is admin
  const userId = 8703900525; // Owner ID

  // Format 1: ephemeral_message_parameters object with receiver_user_id
  const r1 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: "Test 1: ephemeral_message_parameters",
      ephemeral_message_parameters: {
        receiver_user_id: userId
      }
    })
  });
  console.log("Format 1:", await r1.json());

  // Format 2: direct receiver_user_id (Bot API 10.2 legacy parameter)
  const r2 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: "Test 2: direct receiver_user_id",
      receiver_user_id: userId
    })
  });
  console.log("Format 2:", await r2.json());
}

test();
