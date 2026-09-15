import dotenv from "dotenv";
dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;

async function test() {
  // Test 1: Sending both message_id and ephemeral_message_id
  const res1 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/editEphemeralMessageText`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: -1004391522075,
      receiver_user_id: 8247812602,
      message_id: 999999,
      ephemeral_message_id: 999999,
      text: "updated text"
    })
  });
  console.log("Both message_id & ephemeral_message_id:", await res1.json());

  // Test 2: Sending ONLY ephemeral_message_id (cleaning message_id)
  const res2 = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/editEphemeralMessageText`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: -1004391522075,
      receiver_user_id: 8247812602,
      ephemeral_message_id: 999999,
      text: "updated text"
    })
  });
  console.log("ONLY ephemeral_message_id:", await res2.json());
}

test();
