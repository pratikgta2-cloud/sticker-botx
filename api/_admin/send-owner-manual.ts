import { VercelRequest, VercelResponse } from "@vercel/node";
import { BOT_TOKEN } from "../../src/config.js";
import { Bot } from "grammy";

const OWNER_ID = 8247812602;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = req.query.key;
  if (key !== "Pratik8901" && key !== "Pratik6252") {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = (BOT_TOKEN || "").replace(/["']/g, "").trim();
  if (!token) {
    return res.status(500).json({ error: "Empty bot token" });
  }

  const bot = new Bot(token);

  try {
    const msg1 =
      `👑 *PAW PAW BOT — OWNER COMMANDS & PRESETS MANUAL (PART 1/3)* 👑\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `🎬 *FULL /ani DIRECTOR ENGINE (25 STYLES)*:\n` +
      `• \`/ani sigma\` — Chrome metallic aura, heavy bass pulse 🗿\n` +
      `• \`/ani rage\` — Red fire explosion, camera shake, embers 🔥\n` +
      `• \`/ani vaporwave\` — 90s grid, cyan/magenta tint, VHS 🌴\n` +
      `• \`/ani matrix-glitch\` — Green binary code rain & digital glitch 🟢\n` +
      `• \`/ani phonk-drift\` — 3D neon horizon grid & drift smoke 🏎️\n` +
      `• \`/ani goku-ultra\` — Electric aura rings & cyan lightning ⚡\n` +
      `• \`/ani kawaii-sparkle\` — Soft pastel, sakura petals & sparkles ✨\n` +
      `• \`/ani giga-brain\` — Cyber atom orbit ring & energy glow 🧠\n` +
      `• \`/ani firework-gala\` — Starburst fireworks & gold sparkles 🎆\n` +
      `• \`/ani cosmic-blackhole\` — Rotating galaxy blackhole swirl 🌌\n` +
      `• \`/ani disco-fever\` — 70s retro disco ball rainbow lights 🪩\n` +
      `• \`/ani cyberpunk-hacker\` — Hacker terminal code rain 💻\n` +
      `• \`/ani thunder-storm\` — Dark storm clouds & lightning ⛈️\n` +
      `• \`/ani anime-powerup\` — Golden energy aura & spark fountain ⚡\n` +
      `• \`/ani boss-entry\` — Red dramatic drop & pulse 👹\n` +
      `• \`/ani cursed\` — Dark purple noise & eerie zoom 👁️\n` +
      `• \`/ani glitch-corrupt\` — RGB split noise & digital glitch 👾\n` +
      `• \`/ani celebration\` — Confetti explosion & gold stars 🎉\n` +
      `• \`/ani sad-rain\` — Blue gloom tint & raindrops 🌧️\n` +
      `• \`/ani cinematic-reveal\` — Letterbox bars & lens flare 🎬\n` +
      `• \`/ani jelly\` — Wobbly fluid jelly deform 🍮\n` +
      `• \`/ani love\` — Floating pink heart particles 💖\n` +
      `• \`/ani money\` — Falling cash & golden shine 💸\n` +
      `• \`/ani sleepy\` — Zzz particles & dreamy sway 😴\n` +
      `• \`/ani meme-zoom\` — Sudden dramatic snap zoom 🔍\n\n` +
      `🌀 *10 MESH DEFORMS*: \`melt\`, \`squeeze\`, \`squash\`, \`jelly\`, \`wave\`, \`twist\`, \`tilt3d\`, \`liquid\`, \`bulge\`, \`ripple\`\n` +
      `🌌 *14 BACKGROUND SCENES*: \`matrix\`, \`cybergrid\`, \`swirlvortex\`, \`cyberpunk\`, \`space\`, \`underwater\`, \`sunset\`, \`disco\`, \`fire\`, \`matrix_rain\`, \`grid\`, \`vortex\`, \`stars\`, \`aurora\`\n` +
      `✨ *28 PARTICLE TYPES*: \`matrix\`, \`sakura\`, \`atom\`, \`firework\`, \`feather\`, \`fire\`, \`smoke\`, \`sparks\`, \`hearts\`, \`stars\`, \`bubbles\`, \`dust\`, \`confetti\`, \`rain\`, \`lightning\`, \`glow\`, \`snow\`, \`ember\`, \`laser\`, \`energy\`, \`leaves\`, \`music\`, \`cash\`, \`notes\`, \`flames\`, \`shockwave\`, \`ring\`, \`shards\``;

    await bot.api.sendMessage(OWNER_ID, msg1, { parse_mode: "Markdown" });

    const msg2 =
      `🎨 *TEXT STICKERS, FX & MEDIA TOOLS (PART 2/3)*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `✏️ *TEXT STICKER ENGINE (/txt)*:\n` +
      `• \`/txt <text>\` — 75+ Design styles, 190+ Google fonts\n` +
      `• \`/txts\` — List top popular styles & shortcuts\n` +
      `• \`/styles\` — Catalog of all text sticker styles\n\n` +
      `✨ *VISUAL FILTERS (/fx)*:\n` +
      `• \`/fx glitch\` | \`/fx neon\` | \`/fx pixelate\` | \`/fx gold\` | \`/fx cyber\` | \`/fx fire\` | \`/fx ice\` | \`/fx kawaii\` | \`/fx vintage\` | \`/fx invert\`\n\n` +
      `🎭 *FACESWAP STICKER (/faceswap)*:\n` +
      `• \`/faceswap gigachad\` | \`/faceswap wanted\` | \`/faceswap superhero\` | \`/faceswap mona_lisa\`\n\n` +
      `💬 *QUOTE & HANDWRITING STICKERS*:\n` +
      `• \`/write <text>\` — Realistic handwritten notebook photo\n` +
      `• \`/quote <text>\` — Glassmorphic gradient quote card\n` +
      `• \`/qs [red|blue|pink|purple] <text>\` — Quotly message quote sticker (supports -r, @username, custom colors)\n` +
      `• \`/fakechat <user1> <user2>\` — Fake chat bubble sticker\n\n` +
      `🎵 *TTS VOICE NOTES (/voice & /voices)*:\n` +
      `• \`/voice <text>\` — Convert text to voice note audio\n` +
      `• \`/voice swara <text>\` — Female Indian English voice\n` +
      `• \`/voice madhur <text>\` — Male Hindi voice\n` +
      `• \`/voices\` — View all 28+ available TTS voices\n\n` +
      `📥 *DOWNLOADERS & STICKERS*:\n` +
      `• \`/gen <prompt>\` — AI image generator\n` +
      `• \`/gen1\` — Convert AI image into sticker\n` +
      `• \`/reel <url>\` — Download Instagram reel / video\n` +
      `• \`/yt <url>\` — Download YouTube Shorts / video\n` +
      `• \`/tnr <query>\` — Tenor GIF to animated sticker\n` +
      `• \`/gif <query>\` — Animated WebM sticker search\n` +
      `• \`/kang [emoji]\` — Steal sticker to your pack\n` +
      `• \`/clonekang\` — Clone entire replied sticker pack`;

    await bot.api.sendMessage(OWNER_ID, msg2, { parse_mode: "Markdown" });

    const msg3 =
      `🗣️ *AI CHAT, FUN GAMES & OWNER CONTROLS (PART 3/3)*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `🗣️ *PAW PAW AI CHAT*:\n` +
      `• \`/gpt <message>\` — Paw Paw Savage AI Chatbot\n` +
      `• \`/roast [@user]\` — Savage AI Roast\n` +
      `• \`/psycho [@user]\` — AI Dark Psycho Breakdown Profile\n` +
      `• \`/expose [@user]\` — AI Dark Chat Expose\n` +
      `• \`/clear\` | \`/reset\` — Clear recent chat memory/context\n` +
      `• \`/chatmode on|off\` — Auto chatbot mode (admins)\n\n` +
      `🎭 *MEME MAKERS*:\n` +
      `• \`/mmf <top text>\` — Top meme text\n` +
      `• \`/mms <bottom text>\` — Bottom meme text\n` +
      `• \`/mmf text -style neon -font Bangers -fx glitch\` — Advanced (styles, fonts, filters)\n` +
      `• \`/meme\` — AI auto-suggest funny meme text\n` +
      `• \`/wanted [name]\` — Wanted poster meme\n\n` +
      `🎮 *FUN & GROUP GAMES*:\n` +
      `• \`/rizz <topic>\` — Pickup lines generator\n` +
      `• \`/shayari <type>\` — Romantic / savage / sad AI Shayari\n` +
      `• \`/8ball <question>\` — Magic 8 Ball answer\n` +
      `• \`/dare\` — Random doable but embarrassing dare\n` +
      `• \`/story\` — Group chat movie script\n` +
      `• \`/rap\` — Group rap diss track\n` +
      `• \`/vibe\` — Group vibe check diagnosis\n` +
      `• \`/judge\` — Settle chat arguments with AI verdict\n` +
      `• \`/pepe\` — Group squad review & caricature\n` +
      `• \`/ship\` | \`/crush\` | \`/mkk\` | \`/couple\` — Relationship games\n\n` +
      `📊 *ENGAGEMENT & GROUP MANAGEMENT*:\n` +
      `• \`/wrap\` — Group Wrapped Spotify-style card\n` +
      `• \`/stats\` — Group activity dashboard & mood gauge\n` +
      `• \`/leaderboard\` | \`/mycount\` — Message counters\n` +
      `• \`/roulette\` — Reaction roulette toggle\n` +
      `• \`/all\` | \`/everyone\` — Mention all chat members\n` +
      `• \`/mod\` — Interactive admin mod panel with inline buttons\n\n` +
      `👑 *OWNER EXCLUSIVE CONTROLS*:\n` +
      `• \`/admin\` — Owner control panel\n` +
      `• \`/broadcast <msg>\` — Broadcast message to all bot users & groups\n` +
      `• \`/wri <chat_id> <msg>\` — Send message on behalf of bot\n` +
      `• \`/check <user_id>\` — Inspect user details & shared groups\n` +
      `• \`/rem <count>\` — Delete last N bot messages or replied message\n` +
      `• \`/sync\` — Force sync all bot commands with Telegram API\n` +
      `• \`/toxic\` — Toggle Toxic Mode (full gaali, uncensored savage mode)`;

    await bot.api.sendMessage(OWNER_ID, msg3, { parse_mode: "Markdown" });

    return res.status(200).json({ success: true, message: "Master commands manual sent to owner DM!" });
  } catch (err: any) {
    console.error("Failed to send owner manual:", err);
    return res.status(500).json({ error: err.message });
  }
}
