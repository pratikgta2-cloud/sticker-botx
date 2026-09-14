import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import readline from "readline";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const question = (query: string) => new Promise<string>((resolve) => rl.question(query, resolve));

async function main() {
  console.log("\n==================================================");
  console.log("       SangMata Userbot Bridge Session Setup      ");
  console.log("==================================================");
  console.log("This will log in a Telegram account to bridge queries");
  console.log("directly to @SangMataInfo_bot / @SangMata_BOT.\n");

  const defaultApiId = 6;
  const defaultApiHash = "eb06d4abfb49dc3eeb1aeb98ae0f581e";

  const customApiIdStr = await question("Enter API_ID (Press ENTER to use Telegram Android default): ");
  const apiId = customApiIdStr.trim() ? Number(customApiIdStr) : defaultApiId;

  const customApiHash = await question("Enter API_HASH (Press ENTER to use Telegram Android default): ");
  const apiHash = customApiHash.trim() ? customApiHash.trim() : defaultApiHash;

  const phoneNumber = await question("\nEnter your Telegram Phone Number (e.g. +919876543210): ");
  if (!phoneNumber.trim()) {
    console.error("❌ Phone number is required.");
    rl.close();
    process.exit(1);
  }

  const session = new StringSession("");
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
  });

  await client.start({
    phoneNumber: async () => phoneNumber.trim(),
    password: async () => await question("Enter your Telegram 2FA Cloud Password (if enabled, else press ENTER): "),
    phoneCode: async () => await question("\nEnter the Telegram login code (OTP) you just received: "),
    onError: (err) => console.error("Login Error:", err),
  });

  console.log("\n🎉 Successfully logged in to Telegram!");
  const savedSession = client.session.save() as unknown as string;

  // Save to .env and .env.local
  const envLocalPath = path.join(__dirname, "..", ".env.local");
  const envPath = path.join(__dirname, "..", ".env");

  const configContent = [
    `\n# SangMata Official Userbot Bridge`,
    `SANGMATA_API_ID=${apiId}`,
    `SANGMATA_API_HASH=${apiHash}`,
    `SANGMATA_SESSION=${savedSession}`,
  ].join("\n");

  if (fs.existsSync(envLocalPath)) {
    fs.appendFileSync(envLocalPath, configContent);
    console.log("✅ Saved SANGMATA_SESSION into .env.local");
  }
  if (fs.existsSync(envPath)) {
    fs.appendFileSync(envPath, configContent);
    console.log("✅ Saved SANGMATA_SESSION into .env");
  }

  console.log("\n==================================================");
  console.log("   Official SangMata Bridge is now ACTIVE!       ");
  console.log("==================================================");
  rl.close();
  await client.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("Setup failed:", err);
  rl.close();
  process.exit(1);
});
