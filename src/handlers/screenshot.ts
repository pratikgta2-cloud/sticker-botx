import { Context, InlineKeyboard, InputFile } from "grammy";
import {
  captureWebsiteScreenshot,
  extractTargetUrl,
  parseScreenshotFlags,
  saveScreenshotSession,
  getScreenshotSession,
  ScreenshotOptions,
  ScreenshotResult,
} from "../services/website-screenshot.js";
import { replyEphemeral } from "../utils/ephemeral.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildScreenshotKeyboard(sessionId: string, url: string, options: ScreenshotOptions): InlineKeyboard {
  const kb = new InlineKeyboard();

  // Row 1: Full Page vs Viewport | Mobile vs Desktop
  kb.text(options.fullPage ? "🔲 Viewport" : "📜 Full Page", `ss:t:${sessionId}:f`);
  kb.text(options.isMobile ? "💻 Desktop" : "📱 Mobile", `ss:t:${sessionId}:m`);
  kb.row();

  // Row 2: Dark Mode vs Light Mode | Send as File
  kb.text(options.darkMode ? "☀️ Light Mode" : "🌙 Dark Mode", `ss:t:${sessionId}:d`);
  kb.text("📄 File (HQ)", `ss:doc:${sessionId}`);
  kb.row();

  // Row 3: Open Website URL
  kb.url("🔗 Open Webpage", url);

  return kb;
}

function formatScreenshotCaption(result: ScreenshotResult): string {
  const displayTitle = result.title ? escapeHtml(result.title.trim()) : escapeHtml(result.domain);
  const viewMode = result.isMobile ? "📱 Mobile" : "💻 Desktop";
  const captureScope = result.fullPage ? "📜 Full Page" : "🔲 Viewport";
  const themeMode = result.darkMode ? "🌙 Dark" : "☀️ Light";
  const renderSec = (result.renderDurationMs / 1000).toFixed(1);

  let caption = `🌐 <b>Website Preview</b>: <a href="${escapeHtml(result.url)}">${displayTitle}</a>\n`;

  if (result.description) {
    const cleanDesc = escapeHtml(result.description.trim().slice(0, 140));
    caption += `📝 <i>${cleanDesc}${result.description.length > 140 ? "..." : ""}</i>\n`;
  }

  caption += `━━━━━━━━━━━━━━━━━━━━━\n`;
  caption += `⚙️ <b>Config</b>: ${viewMode} • ${captureScope} • ${themeMode}\n`;
  caption += `⚡ <i>Captured in ${renderSec}s by Paw Paw Bot 🐾</i>`;

  return caption;
}

export async function screenshotHandler(ctx: Context) {
  const rawText = ctx.message?.text || "";
  const replyMsg = ctx.message?.reply_to_message;
  const replyText = replyMsg?.text || replyMsg?.caption || "";

  // Check if flags and URL are in current command or replied message
  let { cleanUrl, options } = parseScreenshotFlags(rawText.replace(/^\/(?:ss|screenshot|webshot|preview|capture)(?:@\w+)?/i, ""));

  if (!cleanUrl && replyText) {
    const extracted = extractTargetUrl(replyText);
    if (extracted) {
      cleanUrl = extracted;
    }
  }

  if (!cleanUrl) {
    await replyEphemeral(
      ctx,
      `🌐 <b>Website Screenshot &amp; Preview</b> 📸\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Kisi bhi website ka live, high-resolution screenshot lo!\n\n` +
      `📌 <b>Usage:</b>\n` +
      `• <code>/ss &lt;website url&gt;</code>\n` +
      `• Reply to any link with <code>/ss</code>\n\n` +
      `✨ <b>Direct Modifiers:</b>\n` +
      `• <code>/ss mobile https://github.com</code> — 📱 Mobile viewport\n` +
      `• <code>/ss full https://news.ycombinator.com</code> — 📜 Full page capture\n` +
      `• <code>/ss dark https://google.com</code> — 🌙 Dark mode capture\n` +
      `• <code>/ss full mobile dark https://reddit.com</code> — Combine multiple flags!\n\n` +
      `<i>Zero key required • Instant render • Vercel serverless powered ⚡</i>`,
      {
        parse_mode: "HTML",
        reply_to_message_id: ctx.message?.message_id,
      }
    );
    return;
  }

  let domain = "webpage";
  try {
    domain = new URL(cleanUrl).hostname.replace(/^www\./, "");
  } catch {}

  const statusMsg = await ctx.reply(
    `🌐 <b>Capturing screenshot for</b> <code>${escapeHtml(domain)}</code>... ⚡`,
    {
      parse_mode: "HTML",
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    }
  );

  try {
    const result = await captureWebsiteScreenshot(cleanUrl, options);
    const sessionId = saveScreenshotSession(cleanUrl, options);
    const kb = buildScreenshotKeyboard(sessionId, cleanUrl, options);
    const caption = formatScreenshotCaption(result);

    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});

    await ctx.replyWithPhoto(new InputFile(result.buffer, `${domain}-preview.png`), {
      caption,
      parse_mode: "HTML",
      reply_markup: kb,
      reply_parameters: ctx.message?.message_id ? { message_id: ctx.message.message_id } : undefined,
    });
  } catch (err: any) {
    console.error("[Screenshot] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ <b>Screenshot capture nahi ho paya!</b>\n\n_Reason: ${escapeHtml(err.message || "Website unreachable or blocking previews")}_`,
        { parse_mode: "HTML" }
      );
    } catch {}
  }
}

export async function screenshotCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data || !data.startsWith("ss:")) return;

  const parts = data.split(":");
  const actionType = parts[1]; // 't' (toggle) or 'doc' (send document)
  const sessionId = parts[2];

  let session = getScreenshotSession(sessionId);
  let targetUrl = session?.url;

  // Fallback: If session expired on cold serverless reboot, recover URL from the message's URL button
  if (!targetUrl && ctx.callbackQuery?.message?.reply_markup?.inline_keyboard) {
    for (const row of ctx.callbackQuery.message.reply_markup.inline_keyboard) {
      for (const btn of row) {
        if ("url" in btn && btn.url) {
          targetUrl = btn.url;
          break;
        }
      }
      if (targetUrl) break;
    }
  }

  if (!targetUrl) {
    await ctx.answerCallbackQuery({
      text: "⚠️ Session expired! Please run /ss <url> again.",
      show_alert: true,
    });
    return;
  }

  // Handle Action: Send as Document / File (HQ PNG)
  if (actionType === "doc") {
    await ctx.answerCallbackQuery({ text: "📄 Generating uncompressed HQ file..." });

    try {
      const options: ScreenshotOptions = session
        ? { fullPage: session.fullPage, isMobile: session.isMobile, darkMode: session.darkMode }
        : {};

      const result = await captureWebsiteScreenshot(targetUrl, options);
      const filename = `${result.domain}-${result.isMobile ? "mobile" : "desktop"}-${result.fullPage ? "full" : "view"}.png`;

      await ctx.replyWithDocument(new InputFile(result.buffer, filename), {
        caption: `📄 <b>HQ Screenshot Document</b>\n🔗 <a href="${escapeHtml(targetUrl)}">${escapeHtml(result.domain)}</a>`,
        parse_mode: "HTML",
        reply_parameters: ctx.callbackQuery?.message?.message_id
          ? { message_id: ctx.callbackQuery.message.message_id }
          : undefined,
      });
    } catch (err: any) {
      console.error("[Screenshot Doc Callback] Error:", err.message);
      await ctx.reply(`❌ File download failed: ${err.message}`);
    }
    return;
  }

  // Handle Action: Toggle Settings (f = fullpage, m = mobile, d = darkmode)
  if (actionType === "t") {
    const toggleTarget = parts[3];
    const currentOptions: ScreenshotOptions = session
      ? { fullPage: session.fullPage, isMobile: session.isMobile, darkMode: session.darkMode }
      : { fullPage: false, isMobile: false, darkMode: false };

    if (toggleTarget === "f") {
      currentOptions.fullPage = !currentOptions.fullPage;
    } else if (toggleTarget === "m") {
      currentOptions.isMobile = !currentOptions.isMobile;
    } else if (toggleTarget === "d") {
      currentOptions.darkMode = !currentOptions.darkMode;
    }

    await ctx.answerCallbackQuery({ text: "🔄 Rendering updated screenshot..." });

    try {
      const result = await captureWebsiteScreenshot(targetUrl, currentOptions);
      const newSessionId = saveScreenshotSession(targetUrl, currentOptions);
      const kb = buildScreenshotKeyboard(newSessionId, targetUrl, currentOptions);
      const caption = formatScreenshotCaption(result);

      try {
        await ctx.editMessageMedia(
          {
            type: "photo",
            media: new InputFile(result.buffer, `${result.domain}-preview.png`),
            caption,
            parse_mode: "HTML",
          },
          {
            reply_markup: kb,
          }
        );
      } catch {
        // If edit media fails, send fresh reply
        await ctx.replyWithPhoto(new InputFile(result.buffer, `${result.domain}-preview.png`), {
          caption,
          parse_mode: "HTML",
          reply_markup: kb,
        });
      }
    } catch (err: any) {
      console.error("[Screenshot Toggle Callback] Error:", err.message);
      await ctx.answerCallbackQuery({
        text: `❌ Render failed: ${err.message || "Try again"}`,
        show_alert: true,
      });
    }
  }
}
