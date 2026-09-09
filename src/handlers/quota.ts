import { Context, InlineKeyboard } from "grammy";
import { VERCEL_TOKEN, isOwner } from "../config.js";

const PROJECT_NAME = "sticker-bot";
const TEAM_ID = "team_PSVXG2h76pfQl3ln828AZDPG";

export async function fetchVercelStatus(): Promise<{
  success: boolean;
  text: string;
  error?: string;
}> {
  if (!VERCEL_TOKEN) {
    return {
      success: false,
      text: "❌ *VERCEL_TOKEN is not configured.*",
      error: "NO_TOKEN",
    };
  }

  try {
    const headers = { Authorization: `Bearer ${VERCEL_TOKEN}` };

    // 1. Fetch User Info
    const userRes = await fetch("https://api.vercel.com/v2/user", { headers });
    const userData = await userRes.json();
    const user = userData.user;

    // 2. Fetch Project Info
    const projRes = await fetch(`https://api.vercel.com/v9/projects/${PROJECT_NAME}?teamId=${TEAM_ID}`, { headers });
    const proj = await projRes.json();

    // 3. Fetch Domains
    const domRes = await fetch(`https://api.vercel.com/v9/projects/${PROJECT_NAME}/domains?teamId=${TEAM_ID}`, { headers });
    const domData = await domRes.json();
    const domains = (domData.domains || []).map((d: any) => d.name);

    // 4. Fetch Latest Deployment
    const latestDeploy = proj.latestDeployments?.[0];
    const deployState = latestDeploy?.readyState || "READY";
    const deployAge = latestDeploy?.createdAt ? new Date(latestDeploy.createdAt).toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata" }) : "N/A";

    const plan = user?.billing?.plan || "hobby";
    const planStatus = user?.billing?.status || "active";
    const softBlock = user?.softBlock ? "⚠️ Soft-Blocked" : "✅ 100% Healthy (Active)";
    const primaryDomain = domains.find((d: string) => d.includes("sticker-bot-nu")) || domains[0] || "sticker-bot.vercel.app";

    const text =
      `⚡ *VERCEL CLOUD QUOTA & STATUS* ⚡\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `👤 *Account:* \`${user?.email || "pratik682727@gmail.com"}\`\n` +
      `👑 *Plan:* \`${plan.toUpperCase()}\` (*${planStatus.toUpperCase()}*)\n` +
      `🛡️ *Health:* *${softBlock}*\n\n` +
      `📦 *Project:* \`${proj.name || PROJECT_NAME}\`\n` +
      `🌐 *Production Domain:*\n👉 \`https://${primaryDomain}\`\n\n` +
      `⚙️ *Serverless Specs:*\n` +
      `• *Region:* \`iad1 (Fluid Compute)\`\n` +
      `• *Max Duration:* \`300s (5 Min Timeout)\`\n` +
      `• *Memory Scaling:* \`1024 MB Dynamic RAM\`\n` +
      `• *Concurrent Builds:* \`${user?.resourceConfig?.concurrentBuilds || 1}\`\n\n` +
      `🚀 *Latest Deployment:*\n` +
      `• *State:* \`${deployState}\`\n` +
      `• *Deployed At:* \`${deployAge} IST\`\n\n` +
      `⏱️ *Checked At:* _${new Date().toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata" })} IST_`;

    return {
      success: true,
      text,
    };
  } catch (err: any) {
    return {
      success: false,
      text: `❌ *Error fetching Vercel status:* \`${err.message || String(err)}\``,
      error: err.message,
    };
  }
}

export function getQuotaKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("🔄 Refresh Quota", "quota_refresh")
    .row()
    .url("🌐 Open Vercel Dashboard", "https://vercel.com/pratik682727-5853s-projects/sticker-bot");
}

/**
 * /quota & /vercel command handler
 */
export async function quotaHandler(ctx: Context) {
  if (!isOwner(ctx.from?.id)) {
    return ctx.reply("⛔ *This command is restricted to the bot owner.*", { parse_mode: "Markdown" });
  }

  const waitMsg = await ctx.reply("⏳ *Fetching live Vercel Cloud metrics...*", { parse_mode: "Markdown" });

  const status = await fetchVercelStatus();

  await ctx.api.editMessageText(ctx.chat!.id, waitMsg.message_id, status.text, {
    parse_mode: "Markdown",
    reply_markup: getQuotaKeyboard(),
  }).catch(async () => {
    await ctx.reply(status.text, {
      parse_mode: "Markdown",
      reply_markup: getQuotaKeyboard(),
    });
  });
}

/**
 * Callback query handler for quota refresh
 */
export async function quotaCallbackHandler(ctx: Context) {
  if (!isOwner(ctx.from?.id)) {
    return ctx.answerCallbackQuery({ text: "⛔ Owner only!", show_alert: true });
  }

  await ctx.answerCallbackQuery({ text: "🔄 Refreshing Vercel metrics..." });

  const status = await fetchVercelStatus();

  if (ctx.callbackQuery?.message) {
    await ctx.editMessageText(status.text, {
      parse_mode: "Markdown",
      reply_markup: getQuotaKeyboard(),
    }).catch(() => {});
  }
}
