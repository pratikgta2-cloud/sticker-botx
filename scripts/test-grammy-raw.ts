import { Bot } from "grammy";
import dotenv from "dotenv";
dotenv.config();

const bot = new Bot(process.env.BOT_TOKEN!);

async function test() {
  console.log("bot.api.raw:", typeof bot.api.raw);
  console.log("callApi exists:", typeof (bot.api as any).callApi);
  console.log("raw.callApi exists:", typeof (bot.api.raw as any).callApi);
}

test();
