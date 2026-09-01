import { Context, InputFile } from "grammy";
import { renderCodeSticker } from "../services/code-render.js";
import { replyEphemeral } from "../utils/ephemeral.js";

export async function carbonHandler(ctx: Context) {
  const text = ctx.message?.text?.trim();
  if (!text) return;

  const code = text.split(/\s+/).slice(1).join(" ");
  if (!code) {
    await replyEphemeral(
      ctx,
      "💻 *Carbon Code Sticker*\n\n" +
      "`/carbon <code>` — Code ko beautiful sticker mein convert karo\n\n" +
      "Examples:\n" +
      "• `/carbon console.log('hello')`\n" +
      "• `/carbon const x = 42;`\n" +
      "• `/carbon function hello() { return 'world'; }`",
      { parse_mode: "Markdown" }
    );
    return;
  }

  if (code.length > 500) {
    await replyEphemeral(ctx, "❌ Code too long! Max 500 characters.");
    return;
  }

  const statusMsg = await ctx.reply("💻 Rendering code sticker...");

  try {
    const stickerBuffer = await renderCodeSticker(code);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});
    await ctx.replyWithSticker(new InputFile(stickerBuffer, "code.webp"));
  } catch (err: any) {
    console.error("[Carbon] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        "❌ Code sticker ban nahi paya! Try again."
      );
    } catch {}
  }
}
