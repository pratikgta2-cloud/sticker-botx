import { Bot, Context } from "grammy";
import { AsyncLocalStorage } from "async_hooks";
import dotenv from "dotenv";
dotenv.config();

const currentContextStore = new AsyncLocalStorage<Context>();
const bot = new Bot(process.env.BOT_TOKEN!);

bot.api.config.use(async (prev, method, payload, signal) => {
  const ctx = currentContextStore.getStore();
  console.log(`[GLOBAL TRANSFORMER] method=${method}, userId=${ctx?.from?.id}`);
  return prev(method, payload, signal);
});

bot.use(async (ctx, next) => {
  return currentContextStore.run(ctx, () => next());
});

bot.command("test", async (ctx) => {
  console.log("--> INSIDE COMMAND HANDLER");
  await ctx.api.getMe();
});

async function run() {
  await bot.init();
  const dummyUpdate = {
    update_id: 1,
    message: {
      message_id: 1,
      date: 123,
      chat: { id: 123, type: "private" },
      from: { id: 8247812602, is_bot: false, first_name: "test" },
      text: "/test",
      entities: [{ type: "bot_command", offset: 0, length: 5 }]
    }
  };
  await bot.handleUpdate(dummyUpdate as any);
}

run();
