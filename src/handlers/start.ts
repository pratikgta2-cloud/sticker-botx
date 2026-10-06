import { Context, InlineKeyboard } from "grammy";
import { upsertUser, setActive, getUser, getGroupSettings, setGroupSetting, getUserLang, setUserLang, sql } from "../db/index.js";
import { adminCallbackHandler } from "./admin.js";
import { wrapHandler } from "./wrap.js";
import { statsHandler } from "./stats.js";
import { getUpdatePage } from "../utils/update-history.js";
import {
  mainMenuKeyboard,
  backToMenuKeyboard,
  backToCategoryKeyboard,
  toggleKeyboard,
  toggleChatbotKeyboard,
  languageToggleKeyboard,
  imageMenuKeyboard,
  memeMenuKeyboard,
  chatMenuKeyboard,
  funMenuKeyboard,
  groupMenuKeyboard,
  voiceMenuKeyboard,
  devtoolsMenuKeyboard,
  psychoMenuKeyboard,
  settingsMenuKeyboard,
  relationshipMenuKeyboard,
  engagementMenuKeyboard,
  modMenuKeyboard,
} from "../utils/keyboard.js";
import { getLangForContext, getWelcomeMessage, getCategoryMessages, getFeatureInfo, getHelpText, t, type Lang } from "../utils/i18n.js";

import { isOwner, OWNER_IDS } from "../config.js";
import { getAniMainMenu, getAniStylesMenu } from "./ani.js";

const BOT_USERNAME = "PawPawKitten_bot";

// ═══════════════════════════════════════
//  CATEGORY HEADERS
// ═══════════════════════════════════════
const CATEGORY_MESSAGES: Record<string, string> = {
  image:
    `🎨 IMAGE & STICKER SUITE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `AI image, text sticker, anime animations, face swap, reels & sticker packs!\n\n` +
    `👇 Choose a feature to view details & examples:`,

  meme:
    `🎭 MEME MAKER SUITE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Photo pe text lagao, AI meme generator ya Wanted poster banao!\n\n` +
    `👇 Choose:`,

  chat:
    `🗣️ AI CHAT & NEURAL BRAIN\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `21 AI personas, continuous learning memory & group analysis!\n\n` +
    `👇 Choose:`,

  fun:
    `🎮 FUN ZONE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Rizz, Shayari, Quotly cards, Rap battle, Dare & Vibe Check!\n\n` +
    `👇 Choose:`,

  mod:
    `🛡️ MODERATION & GROUP SHIELD\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Ban, Mute, Warn, Pin, Purge, Bot clean, Group notes & Rules management!\n\n` +
    `👇 Choose:`,

  group:
    `📝 GROUP FUN\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Commentary, Kalesh Judge, AFK & Group Wrapped!\n\n` +
    `👇 Choose:`,

  settings:
    `⚙️ SETTINGS & HELP\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Bot configuration, ON/OFF toggle, add to group, and master command manual.\n\n` +
    `👇 Choose:`,

  voice:
    `🎵 VOICE TTS\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Text-to-speech voice notes with 28+ international & regional voice models!\n\n` +
    `👇 Choose:`,

  devtools:
    `💻 DEV TOOLS\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Website screenshot & live preview generator!\n\n` +
    `👇 Choose:`,

  psycho:
    `🧠 PSYCHO MODE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `AI psycho profile, dark expose, aur fake chat screenshot generator!\n\n` +
    `👇 Choose:`,

  relationship:
    `💕 RELATIONSHIP & MATCHES\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Ship, Secret Crush, Marry Kiss Kill, 20h Best Couple & Love quotes!\n\n` +
    `👇 Choose:`,

  engagement:
    `📢 GROUP ENGAGEMENT\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Leaderboard, Message Counter, Reaction Roulette, Tag-All & Live Support!\n\n` +
    `👇 Choose:`,
};

const CATEGORY_KEYBOARDS: Record<string, () => InlineKeyboard> = {
  image: imageMenuKeyboard,
  meme: memeMenuKeyboard,
  chat: chatMenuKeyboard,
  fun: funMenuKeyboard,
  mod: modMenuKeyboard,
  group: groupMenuKeyboard,
  voice: voiceMenuKeyboard,
  devtools: devtoolsMenuKeyboard,
  psycho: psychoMenuKeyboard,
  settings: settingsMenuKeyboard,
  relationship: relationshipMenuKeyboard,
  engagement: engagementMenuKeyboard,
};

// ═══════════════════════════════════════
//  FEATURE INFO — with parent category for back button
// ═══════════════════════════════════════
const FEATURE_INFO: Record<string, { text: string; category: string }> = {
  gen: {
    category: "image",
    text:
      `🎨 IMAGE GENERATION\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /gen <prompt>\n\n` +
      `AI se koi bhi image banwao!\n` +
      `Prompt auto-enhance hota hai.\n\n` +
      `✨ Examples:\n` +
      `• /gen a red sports car\n` +
      `• /gen anime girl with sword\n` +
      `• /gen cyberpunk city at night\n\n` +
      `📤 Baad mein Sticker, Regenerate,\n` +
      `Show Prompt buttons milenge!`,
  },
  sticker: {
    category: "image",
    text:
      `🖼️ STICKER MAKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /gen1\n\n` +
      `Last image ko sticker banao!\n\n` +
      `Steps:\n` +
      `1️⃣ /gen se image banao\n` +
      `2️⃣ /gen1 ya Sticker button dabao\n` +
      `3️⃣ Sticker ready!`,
  },
  txt: {
    category: "image",
    text:
      `✏️ TEXT STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /txt <text>\n\n` +
      `Colorful text sticker banao!\n\n` +
      `✨ Features:\n` +
      `• 30+ random fonts\n` +
      `• Random gradient/solid colors\n` +
      `• Random effects & sparkles\n` +
      `• Har baar naya design!\n\n` +
      `Examples:\n` +
      `• /txt Hello!\n` +
      `• /txt GG WP 🐱🐾\n` +
      `• /txt Bhai kya kar raha hai`,
  },
  emoji: {
    category: "image",
    text:
      `🎭 ULTRA EMOJI STUDIO 2.0\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /emoji <text/emoji>\n\n` +
      `Bada emoji sticker generate karo!\n\n` +
      `✨ Features:\n` +
      `• 🧪 Google Emoji Kitchen (combine 2 emojis)\n` +
      `• 🍎 Official Apple iOS, Google Noto & Twitter HD\n` +
      `• 🤖 3D AI Claymation, Anime, Neon & Gold Mascots\n` +
      `• 🎛️ Live interactive buttons for instant style switch & pack add!\n\n` +
      `Examples:\n` +
      `• /emoji 🤡🔥 (Emoji Kitchen)\n` +
      `• /emoji 🐱🚀 (Emoji Kitchen)\n` +
      `• /emoji 🤡 -apple\n` +
      `• /emoji baby dragon\n` +
      `• /emoji cat -style anime\n` +
      `• /emoji skull -style neon`,
  },
  dubu: {
    category: "image",
    text:
      `🐻🐼 DUBU CARTOON STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /dubu <emoji or action>\n\n` +
      `Cartoon sticker banao!\n\n` +
      `✨ Examples:\n` +
      `• /dubu 😡\n` +
      `• /dubu 😍\n` +
      `• /dubu sleeping`,
  },
  waifu: {
    category: "image",
    text:
      `🌸 ANIME WAIFU & REACTIONS (30 Commands)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /waifu (browse full directory)\n` +
      `📌 Inline: @bot waifu or @bot hug\n\n` +
      `✨ 30 Reactions (reply to anyone):\n` +
      `• Affection: /hug, /pat, /kiss, /cuddle, /handhold, /feed\n` +
      `• Playful: /tickle, /poke, /bite, /wink, /smug, /pout\n` +
      `• Social: /smile, /wave, /dance, /laugh, /highfive, /cheers\n` +
      `• Action: /slap, /bonk, /punch, /yeet, /stare, /run\n` +
      `• Mood: /blush, /cry, /sleep, /think, /shrug, /nom\n\n` +
      `Multi-source animated anime GIFs from PurrBot, OtakuGIFs & Nekos! 💕`,
  },
  tnr: {
    category: "image",
    text:
      `🎬 ANIMATED STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /tnr <search query>\n\n` +
      `Tenor GIF ko animated sticker mein badlo!\n\n` +
      `✨ Examples:\n` +
      `• /tnr cat dance\n` +
      `• /tnr dudu bubu sleep`,
  },
  kang: {
    category: "image",
    text:
      `📎 KANG STICKER & PACK MANAGER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Basic Usage: \`/kang [emoji]\` (reply to sticker/photo/video/GIF)\n` +
      `📌 Kang Settings: \`/kang\` (bina reply ke) ya \`/kangsettings\`\n` +
      `📌 Set Default Pack: \`/kang set <pack_link>\` ya \`/kangset <name>\`\n` +
      `📌 Create Custom Pack: \`/kang new <pack_title>\`\n` +
      `📌 My Packs List: \`/kangpacks\`\n` +
      `📌 Set Default Emoji: \`/kang emoji 🔥\`\n\n` +
      `✨ Features:\n` +
      `• Apne personal sticker pack me instant add karo\n` +
      `• Default pack set karke saare stickers ek pack me auto-collect karo\n` +
      `• 120 (Static) / 50 (Video) limit full hone par auto-rollover\n` +
      `• Inline Control Panel & Switcher`,
  },
  clonekang: {
    category: "image",
    text:
      `📋 CLONE STICKER PACK\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /clonekang (reply to sticker)\n\n` +
      `Kisi bhi sticker pack ka pura clone banao!\n\n` +
      `✨ Steps:\n` +
      `1️⃣ Kisi sticker pack ke sticker pe reply karo\n` +
      `2️⃣ /clonekang likho\n` +
      `3️⃣ Pura pack clone ho jayega!`,
  },
  meme_photo: {
    category: "meme",
    text:
      `📸 PHOTO MEME MAKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Photo pe reply karke:\n\n` +
      `📌 /mmf <text> — Top text\n` +
      `📌 /mms <text> — Bottom text\n` +
      `📌 /mmf <top> | <bottom> — Dono\n\n` +
      `✨ Advanced: /mmf text -style neon -font Bangers -fx glitch\n` +
      `🎨 Styles: classic, neon, gradient, rainbow, shadow, extrude, comic\n` +
      `🤖 Bina text = AI auto-generate!\n\n` +
      `💡 Example:\n` +
      `⬆️ TOP: Bhai tu so raha tha kya\n` +
      `⬇️ BOTTOM: Office mein meeting chal rahi thi`,
  },
  mmfs: {
    category: "meme",
    text:
      `🎛️ MEME STUDIO 2.0 (/mmfs)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /mmfs <text>\n\n` +
      `Interactive live button studio!\n` +
      `• Live layout, font, style, color & position buttons\n` +
      `• AI automatic meme suggestions\n` +
      `• Add directly to pack button`,
  },
  meme_ai: {
    category: "meme",
    text:
      `🤖 AI MEME TEXT\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /meme\n\n` +
      `Chat history se funny meme text!\n\n` +
      `⬆️ TOP text aur ⬇️ BOTTOM text\n` +
      `dono AI generate karta hai.\n\n` +
      `⚠️ Groups only! Kam se kam 2 logon\n` +
      `ki chat honi chahiye.\n\n` +
      `💡 Example output:\n` +
      `⬆️ TOP: Bhai tu so raha tha kya\n` +
      `⬇️ BOTTOM: Office mein meeting chal rahi thi`,
  },
  wanted: {
    category: "meme",
    text:
      `🤠 WANTED POSTER MEME\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /wanted [name]\n\n` +
      `Classic wood/ink WANTED poster!\n\n` +
      `Steps:\n` +
      `1️⃣ Send photo with caption /wanted [name]\n` +
      `2️⃣ Or reply to a photo with /wanted [name]\n` +
      `3️⃣ Separates & sepia-tints photo automatically\n\n` +
      `💡 Note: No photo? Falls back to profile pic!`,
  },
  faceswap: {
    category: "image",
    text:
      `🎭 FACESWAP STICKER (/faceswap)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /faceswap [template]\n\n` +
      `Photo ko 29+ meme poster templates pe chadhao!\n\n` +
      `✨ Usage:\n` +
      `• /faceswap — Random template 🎲\n` +
      `• /faceswap gigachad — Pick a template\n` +
      `• /faceswap list — Saare templates dekho\n\n` +
      `📷 Photo:\n` +
      `• Kisi ki photo pe reply karo\n` +
      `• Ya profile pic auto-use hota hai\n\n` +
      `😹 Funny: gigachad, clown, brain, sus...\n` +
      `😎 Cool: gta, movie, netflix, gaming...\n` +
      `📼 Retro: vaporwave, pixel, matrix...\n` +
      `🎨 Artistic: comic, neon, galaxy, fire...\n` +
      `👑 Status: magazine, gold, royal...`,
  },
  rmbg: {
    category: "image",
    text:
      `✂️ AI BACKGROUND REMOVER (/rmbg)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Instant on-device background removal — koi model download nahi, turant result!\n\n` +
      `✨ Usage:\n` +
      `• Photo ya sticker pe reply karo: /rmbg\n` +
      `• Ya photo ke saath caption me likho: /rmbg\n\n` +
      `🚀 Outputs transparent 512x512 Telegram Sticker + high-res transparent PNG!`,
  },
  rmvg: {
    category: "image",
    text:
      `🎬 VIDEO BACKGROUND REMOVER (/rmvg)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `GIF, Video Sticker, ya MP4 ka background turant hatao (1-2 sec).\n\n` +
      `✨ Usage:\n` +
      `• GIF, MP4, ya Video Sticker pe reply karo: /rmvg\n` +
      `• Ya media ke saath caption me likho: /rmvg\n\n` +
      `🚀 Outputs transparent WebM Video Sticker!`,
  },
  ani: {
    category: "image",
    text:
      `🎬 DIRECTOR ANIMATION (/ani)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /ani <prompt/style>\n\n` +
      `Reply to any sticker, photo, or GIF with /ani <prompt>!\n\n` +
      `✨ Popular Styles:\n` +
      `• /ani matrix-glitch 🟢 (Binary code rain)\n` +
      `• /ani phonk-drift 🏎️ (Neon grid & speed)\n` +
      `• /ani goku-ultra ⚡ (Anime electric aura)\n` +
      `• /ani kawaii-sparkle ✨ (Pastel & sakura)\n` +
      `• /ani giga-brain 🧠 (Cyber atom orbits)\n` +
      `• /ani firework-gala 🎆 (Gold sparkles)\n\n` +
      `🪞 Mirror: /ani mirror left · right · up · down\n` +
      `🔄 Rotate: /ani rotate360 — poora 360° ghumao\n\n` +
      `💡 Use /anistyles to view all 25 director presets!`,
  },
  anistyles: {
    category: "image",
    text:
      `🎭 DIRECTOR STYLES CATALOG (/anistyles)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /anistyles or /anis\n\n` +
      `View all 25 director animation presets:\n\n` +
      `• matrix-glitch, phonk-drift, goku-ultra, kawaii-sparkle, giga-brain, firework-gala, cosmic-blackhole, disco-fever, cyberpunk-hacker, thunder-storm, sigma, rage, vaporwave, anime-powerup, boss-entry, cursed, glitch-corrupt, celebration, sad-rain, cinematic-reveal, jelly, love, money, sleepy, meme-zoom.\n\n` +
      `💡 Reply to any sticker/photo with /ani <style>!`,
  },
  write: {
    category: "image",
    text:
      `✍️ HANDWRITTEN NOTEBOOK (/write)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /write <text>\n\n` +
      `Convert text into a realistic handwritten notebook photo!\n\n` +
      `✨ Examples:\n` +
      `• /write Dear diary, today was awesome!\n` +
      `• /write Math formulas & notes 📝`,
  },
  fx: {
    category: "image",
    text:
      `✨ VISUAL FILTERS & EFFECTS (/fx)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /fx <style>\n\n` +
      `Reply to any photo or sticker to apply FX filters!\n\n` +
      `✨ Styles:\n` +
      `• glitch, neon, pixelate, outline, gold, cyber, fire, ice, kawaii, vintage, invert\n\n` +
      `Example: Reply with /fx glitch`,
  },
  reel: {
    category: "image",
    text:
      `📹 INSTAGRAM REEL DOWNLOADER (/reel)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /reel <url>\n\n` +
      `Download Instagram Reels & Videos at full quality!\n\n` +
      `Example: /reel https://www.instagram.com/reel/...`,
  },
  yt: {
    category: "image",
    text:
      `🎥 YOUTUBE SHORTS DOWNLOADER (/yt)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /yt <url>\n\n` +
      `Download YouTube Shorts & videos directly in chat!`,
  },
  upscale: {
    category: "image",
    text:
      `✨ AI IMAGE UPSCALER (/upscale)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /upscale [2x|4x|8x]\n\n` +
      `Kisi photo ya sticker ko reply karein:\n` +
      `• /upscale — 2x HD Real-ESRGAN GPU upscaling\n` +
      `• /upscale 4x — 4x Ultra HD Clarity\n` +
      `• /upscale 8x — 8x Maximum Resolution`,
  },
  gpt: {
    category: "chat",
    text:
      `🗣️ AI CHAT — Paw Paw Mode\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /gpt <message>\n\n` +
      `Savage + Smart AI chat!\n\n` +
      `✨ Examples:\n` +
      `• /gpt kya haal hai\n` +
      `• /gpt best phone under 20k\n` +
      `• /gpt explain black holes\n\n` +
      `✅ Works in DM + Groups!`,
  },
  solve: {
    category: "chat",
    text:
      `🧩 GAME & PUZZLE SOLVER (/solve)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /solve [question]\n\n` +
      `Image, riddle, quiz, puzzle ya game screenshot pe reply karein:\n` +
      `• /solve — AI image analysis & answer\n` +
      `• /solve <question> — Direct riddle & puzzle solver`,
  },
  roast: {
    category: "chat",
    text:
      `🔥 ROAST\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /roast\n\n` +
      `Kisi ke message pe reply karo\n` +
      `→ Savage roast!\n\n` +
      `Group mein bina reply = random roast\n\n` +
      `✅ DM + Groups!`,
  },
  rizz: {
    category: "fun",
    text:
      `💝 RIZZ — Pickup Lines\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /rizz [topic]\n\n` +
      `Examples:\n` +
      `• /rizz\n` +
      `• /rizz coding\n` +
      `• /rizz biryani\n` +
      `• Reply to someone + /rizz\n\n` +
      `💡 Reply karke lagao toh unke liye\n` +
      `special pickup line generate hota hai!\n\n` +
      `😏 100+ styles — Bollywood, cricket,\n` +
      `gaming, food, anime & more!`,
  },
  shayari: {
    category: "fun",
    text:
      `📜 SHAYARI\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /shayari [type]\n\n` +
      `Types: romantic, funny, sad, savage\n\n` +
      `Examples:\n` +
      `• /shayari\n` +
      `• /shayari romantic\n` +
      `• /shayari savage\n\n` +
      `💡 Hindi/Urdu + English transliteration\n` +
      `ke saath authentic shayari!`,
  },

  quote: {
    category: "fun",
    text:
      `💬 ELEGANT QUOTE CARD\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /quote <text>\n` +
      `📌 Command: /quote <text> | <author>\n\n` +
      `Convert text or replies to gorgeous glassmorphic cards!\n\n` +
      `✨ Features:\n` +
      `• Procedural gradients\n` +
      `• Elegant typography (Courgette / AbrilFatface)\n` +
      `• Styled quotation borders\n\n` +
      `💡 Tip: Reply to any message with /quote to auto-render it!`,
  },
  q: {
    category: "fun",
    text:
      `💬 QUOTLY STICKER SUITE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `Convert messages to Telegram quote bubbles!\n\n` +
      `✨ Commands:\n` +
      `• /q [color] — Generate quote from replied message\n` +
      `• /qr [color] — Reply-chain quote with parent message\n` +
      `• /qf [color] <text> — Fake quote on replied user\n` +
      `• /qtrf [color] <text> — Fake quote + reply chain (-r -f combined)\n` +
      `• /qt -r -f <text> — Inline flags support\n` +
      `• /qtop — Top quoted users in group\n` +
      `• /qrand — Send random saved quote\n` +
      `• /qcolor — Available colors list`,
  },

  random: {
    category: "fun",
    text:
      `🎲 SURPRISE ME\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /random\n\n` +
      `Bina text ke use karo, aur bot aapko ek random surprise design generate kar ke dega!\n\n` +
      `Includes random selections of:\n` +
      `• /txt stickers\n` +
      `• /emoji stickers\n` +
      `• /quote cards\n` +
      `• /wanted posters`,
  },
  dare: {
    category: "fun",
    text:
      `🎯 DARE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /dare\n\n` +
      `Random group member ko\n` +
      `funny dare milega!\n\n` +
      `💡 Examples:\n` +
      `• "Apna DP cat photo karlo 🐱"\n` +
      `• "Status 'I love Jio' rakhlo 💀"\n` +
      `• "Voice note mein dialogue bolo 🎤"\n\n` +
      `😈 Doable but embarrassing!\n\n` +
      `⚠️ Groups only!`,
  },

  rap: {
    category: "fun",
    text:
      `🎤 RAP BATTLE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /rap\n\n` +
      `• Reply + /rap → Diss that person\n` +
      `• /rap in group → Group anthem\n\n` +
      `💡 Emiway/KR$NA/Divine style bars\n` +
      `with punchlines & wordplay!\n\n` +
      `🎤 4-6 bars banger track!`,
  },
  vibe: {
    category: "fun",
    text:
      `🌡️ VIBE CHECK\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /vibe\n\n` +
      `Group ka mood check karo!\n\n` +
      `🔥 Fire se 💀 Dead tak rating\n` +
      `👤 Har member ki energy\n` +
      `💊 Savage diagnosis\n\n` +
      `💡 Chat history padh ke\n` +
      `har kisi ka vibe analyze!\n\n` +
      `⚠️ Groups only!`,
  },
  commentary: {
    category: "group",
    text:
      `📝 IPL COMMENTARY\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /commentary\n\n` +
      `Chat ko IPL-style commentary!\n\n` +
      `🏏 Sarcastic aur funny\n` +
      `🗣️ Hindi-English mix\n\n` +
      `⚠️ Groups only!`,
  },
  judge: {
    category: "group",
    text:
      `⚖️ KALESH JUDGE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /judge\n\n` +
      `Group debate settle karo!\n\n` +
      `🔥 Savage verdict\n` +
      `👉 Kaun sahi, kaun galat\n` +
      `💀 Roast included\n\n` +
      `⚠️ Groups only!`,
  },

  groupbrain: {
    category: "group",
    text:
      `🧠 GROUP BRAIN REPORT (/groupbrain)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /groupbrain\n\n` +
      `Collective group personality report!\n\n` +
      `🎭 Personality label & vibe score\n` +
      `📌 Group traits & signature habit\n` +
      `💬 Paw Paw female verdict\n\n` +
      `⚠️ Groups only!`,
  },



  voice: {
    category: "voice",
    text:
      `🔊 REALISTIC VOICE TTS\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /say <text>\n📌 /say <voice> <text>\n\n` +
      `Realistic voice note banao!\n\n` +
      `✨ 3 voices available:\n` +
      `• Shweta: Sweet Native Hindi Female (Sarvam AI)\n` +
      `• Rachel: Ultra-Realistic Sweet Female (ElevenLabs)\n` +
      `• Adam (adm): Deep Charismatic Male (ElevenLabs)\n\n` +
      `Examples:\n` +
      `• /say kya haal chal\n` +
      `• /say shweta Namaste dosto\n` +
      `• /say rachel How are you?\n` +
      `• /say adm sun bhai`,
  },

  voices: {
    category: "voice",
    text:
      `📋 LIST VOICES\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /voices\n\n` +
      `Saari available voices (Shweta, Rachel, Adam) ki list dekhein!`,
  },
  say: {
    category: "voice",
    text:
      `🗣️ SPEAK TEXT (/say)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /say <text> or /say [voice] <text>\n\n` +
      `Direct voice note banao text ya replied message se!`,
  },
  tr: {
    category: "voice",
    text:
      `🎙️ TRANSCRIBE AUDIO (/tr)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /tr or /tr [lang]\n\n` +
      `Voice note ya audio pe reply karke instant text nikalo (Whisper AI)!`,
  },


  psycho: {
    category: "psycho",
    text:
      `🧠 AI PSYCHO PROFILE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /psycho @user\n\n` +
      `Kisi bhi user ka AI-generated psycho profile!\n\n` +
      `🔥 No limits, pure savage!\n` +
      `🧠 Based on chat history\n` +
      `📊 Dark personality breakdown\n\n` +
      `⚠️ Groups only!`,
  },

  expose: {
    category: "psycho",
    text:
      `🔍 AI DARK EXPOSE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /expose @user\n\n` +
      `User ka AI dark expose karo!\n\n` +
      `🔥 No filter, no limits!\n` +
      `💀 Based on real chat history\n\n` +
      `⚠️ Groups only!`,
  },

  fakechat: {
    category: "psycho",
    text:
      `💬 FAKE CHAT STICKER\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /fakechat @u1: msg | @u2: msg\n\n` +
      `Fake chat bubble sticker banao!\n\n` +
      `✨ Examples:\n` +
      `• /fakechat @pratik: kya haal | @rahul: mast\n` +
      `• /fakechat @A: hey | @B: bye\n\n` +
      `💡 Multiple messages: @user1: msg1 | @user2: msg2 | @user1: msg3`,
  },

  afk: {
    category: "group",
    text:
      `🚶 AWAY FROM KEYBOARD\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /afk [reason]\n\n` +
      `AFK mode ON karo!\n\n` +
      `✨ Features:\n` +
      `• /afk se AFK mode start\n` +
      `• Koi mention kare to bot batayega\n` +
      `• Wapas kuch likho to auto OFF\n\n` +
      `Examples:\n` +
      `• /afk\n` +
      `• /afk khana kha raha\n` +
      `• /afk sleeping zzz`,
  },

  clear: {
    category: "chat",
    text:
      `🧹 CLEAR CHAT HISTORY\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /clear\n\n` +
      `AI ke saath apni chat history saaf karo!\n\n` +
      `• Fresh start se nayi baat\n` +
      `• Memory reset hoti hai`,
  },

  reset: {
    category: "chat",
    text:
      `🔄 RESET AI MEMORY\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /reset\n\n` +
      `AI ka memory puri tarah reset karo!\n\n` +
      `• Fresh conversation start\n` +
      `• Purani context hatati hai`,
  },

  chatmode: {
    category: "chat",
    text:
      `🤖 CHAT MODE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /chatmode on|off\n\n` +
      `Bot ko auto-reply mode mein chalu karo!\n\n` +
      `✨ Features:\n` +
      `• Jab bhi bot ko tag karo → reply\n` +
      `• "Paw Paw Bot" bologe → reply\n` +
      `• Reply to bot message → reply\n` +
      `• AI tone match karta hai\n\n` +
      `⚠️ Admin only!\n` +
      `⚠️ Sirf groups mein kaam karta hai`,
  },

  ship: {
    category: "relationship",
    text:
      `💘 SHIP TWO USERS\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /ship @user1 @user2\n\n` +
      `Do logon ko ship karo aur\n` +
      `dekhao kitni compatibility hai!\n\n` +
      `✨ Features:\n` +
      `• AI compatibility percentage\n` +
      `• Funny ship commentary\n\n` +
      `Examples:\n` +
      `• /ship @pratik @rahul\n\n` +
      `⚠️ Groups only!`,
  },

  crush: {
    category: "relationship",
    text:
      `💗 RANDOM CRUSH\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /crush\n\n` +
      `Aaj ka random crush dekho!\n\n` +
      `✨ Features:\n` +
      `• Random group member select\n` +
      `• AI-generated love confession\n` +
      `• Har baar naya surprise\n\n` +
      `⚠️ Groups only!`,
  },

  mkk: {
    category: "relationship",
    text:
      `💔 MARRY KISS KILL\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /mkk\n\n` +
      `3 random group members\n` +
      `choose karo: Marry, Kiss, ya Kill!\n\n` +
      `✨ Features:\n` +
      `• 3 random members\n` +
      `• AI commentary on your choices\n\n` +
      `⚠️ Groups only!`,
  },

  couple: {
    category: "relationship",
    text:
      `💑 BEST COUPLE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /couple\n\n` +
      `Best couple pick karo!\n\n` +
      `✨ Features:\n` +
      `• Random couple pair\n` +
      `• 20-hour cycle with countdown timer\n` +
      `• Auto-sends at 9 PM\n\n` +
      `⏱️ Couple stays for 20 hours\n\n` +
      `⚠️ Groups only!`,
  },

  lovequote: {
    category: "relationship",
    text:
      `💌 AI LOVE QUOTE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /lovequote\n\n` +
      `AI se romantic love quote banao!\n\n` +
      `✨ Features:\n` +
      `• Unique AI-generated quote\n` +
      `• Hindi/English mix\n` +
      `• Fresh every time`,
  },

  flirt: {
    category: "relationship",
    text:
      `😏 FLIRTY PICKUP LINE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /flirt\n\n` +
      `AI se flirty pickup line banao!\n\n` +
      `✨ Features:\n` +
      `• Funny + smooth lines\n` +
      `• Cringe guaranteed 😂\n` +
      `• Random topics`,
  },

  loveadvice: {
    category: "relationship",
    text:
      `❤️ LOVE ADVICE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /loveadvice\n\n` +
      `AI se romantic advice lo!\n\n` +
      `✨ Features:\n` +
      `• Hinglish advice\n` +
      `• Funny + helpful\n` +
      `• Relationship tips`,
  },

  valentine: {
    category: "relationship",
    text:
      `💝 VALENTINE MESSAGE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /valentine\n\n` +
      `AI se romantic valentine message\n` +
      `banao kisi ke liye!\n\n` +
      `✨ Features:\n` +
      `• Unique love message\n` +
      `• Sweet + funny tone`,
  },

  leaderboard: {
    category: "engagement",
    text:
      `📊 LEADERBOARD\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /leaderboard\n\n` +
      `Aaj ke top 10 active members dekho!\n\n` +
      `✨ Features:\n` +
      `• Daily message count ranking\n` +
      `• AI funny commentary\n` +
      `• Medal system (🥇🥈🥉)\n\n` +
      `⚠️ Groups only!`,
  },

  mycount: {
    category: "engagement",
    text:
      `📈 MY MESSAGE COUNT\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /mycount\n\n` +
      `Apna daily + total count dekho!\n\n` +
      `✨ Features:\n` +
      `• Daily message count\n` +
      `• Total lifetime count\n` +
      `• Fun status messages`,
  },

  roulette: {
    category: "engagement",
    text:
      `🎰 REACTION ROULETTE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /roulette on|off|smart\n\n` +
      `Auto emoji reactions on messages!\n\n` +
      `✨ Modes:\n` +
      `• /roulette on — Random emoji (10-15%)\n` +
      `• /roulette smart — AI picks best emoji\n` +
      `• /roulette off — Disable\n\n` +
      `⚠️ Admin only!`,
  },

  tagall: {
    category: "engagement",
    text:
      `📢 TAG EVERYONE\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /all [message]\n` +
      `📌 /everyone [message]\n` +
      `📌 /tagall [message]\n\n` +
      `Sab members ko ek saath tag karo!\n\n` +
      `✨ Features:\n` +
      `• Single message with all tags\n` +
      `• AI decorates your message\n` +
      `• Custom message support\n\n` +
      `Examples:\n` +
      `• /all Meeting at 5 PM\n` +
      `• /everyone Party tonight!\n\n` +
      `⚠️ Admin only!`,
  },

  txts: {
    category: "image",
    text:
      `🎨 30+ TEXT STYLES CATALOG (/txts)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /txts or /styles\n\n` +
      `Catalog of 30+ typography styles & shortcuts:\n` +
      `• classic, neon, fire, gold, glitch, cyberpunk, kawaii, shadow, rainbow, bubble, ice, matrix, vintage, blood, anime...\n\n` +
      `Example: /txt Hello -style neon -font Bangers`,
  },

  shrink: {
    category: "image",
    text:
      `📏 MINI STICKER RESIZER (/shrink)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /shrink [percent]\n\n` +
      `Reply to any sticker to resize it to mini size!\n\n` +
      `Example: Reply with /shrink 50 (50% smaller)\n` +
      `Supports WebP static and TGS animated stickers!`,
  },

  shrinkpack: {
    category: "image",
    text:
      `📦 MINI STICKER PACK (/shrinkpack)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /shrinkpack [percent]\n\n` +
      `Reply to any sticker to clone and shrink the ENTIRE pack!\n\n` +
      `Example: Reply with /shrinkpack 40`,
  },

  emojikang: {
    category: "image",
    text:
      `✨ CUSTOM EMOJI KANG (/emojikang)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /emojikang or /ek [emoji]\n\n` +
      `Kang any custom Telegram emoji directly into your sticker pack!`,
  },

  emojipack: {
    category: "image",
    text:
      `📦 CUSTOM EMOJI PACK CLONER (/emojipack)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /emojipack or /ep\n\n` +
      `Clone an entire custom emoji pack into your own pack!`,
  },


  remember: {
    category: "chat",
    text:
      `💡 TEACH MEMORY (/remember)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /remember <fact about yourself>\n\n` +
      `Explicitly teach Paw Paw a trait, preference, or habit about you!\n\n` +
      `Example: /remember I love black coffee and coding in TypeScript`,
  },

  memories: {
    category: "chat",
    text:
      `🧠 YOUR LEARNED MEMORIES (/memories)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /memories\n\n` +
      `View all active traits and facts Paw Paw has learned about you.\n\n` +
      `• /forget <fact> — Forget a specific fact\n` +
      `• /clear_memory — Wipe all memories`,
  },

  groupmemory: {
    category: "chat",
    text:
      `👥 GROUP MEMORY PROFILE (/groupmemory)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /groupmemory\n\n` +
      `View collective group memories, inside jokes, and traits.\n\n` +
      `• /forgetgroup — Reset group memories (Admin only)`,
  },

  pawmood: {
    category: "chat",
    text:
      `🐾 BOT MOOD FLAVOR (/pawmood)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /pawmood [mood]\n\n` +
      `Set a temporary mood flavor for Paw Paw in your group!\n\n` +
      `Examples: /pawmood romantic, /pawmood savage, /pawmood sleepy`,
  },

  unreg: {
    category: "engagement",
    text:
      `🙅 OPT-OUT FROM TAG-ALL (/unreg)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /unreg or /tagout\n\n` +
      `Opt out from being tagged when admins use /all or /everyone in the group!`,
  },

  reg: {
    category: "engagement",
    text:
      `🙋 OPT-IN TO TAG-ALL (/reg)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /reg or /tagin\n\n` +
      `Opt back in to receive /all and /everyone notifications in the group!`,
  },

  support: {
    category: "engagement",
    text:
      `🆘 LIVE SUPPORT TICKET (/support)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /support <your issue description>\n\n` +
      `Submit a direct support ticket to the bot owner with your issue or suggestion!`,
  },

  mod: {
    category: "mod",
    text:
      `🛡️ MODERATION & SHIELD PANEL (/mod)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /mod\n\n` +
      `Open the interactive Group Shield & Moderation control panel!\n\n` +
      `Features:\n` +
      `• AI Anti-Raid & Toxic filters\n` +
      `• Antispam, Flood & Mass Delete protection\n` +
      `• Link Scanner & Whitelist\n` +
      `• AI Trust Scores & Appeal system`,
  },

  ban: {
    category: "mod",
    text:
      `🔨 BAN & KICK USERS (/ban /kick)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /ban @user or reply — Ban user from group\n` +
      `📌 /dban — Ban and delete replied message\n` +
      `📌 /tban <time> — Temporary ban (e.g. /tban 1d)\n` +
      `📌 /kick — Kick user (can rejoin)\n` +
      `📌 /unban — Unban user\n\n` +
      `⚠️ Group Admins only!`,
  },

  mute: {
    category: "mod",
    text:
      `🔇 MUTE USERS (/mute /unmute)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /mute @user or reply — Mute user indefinitely\n` +
      `📌 /dmute — Mute and delete replied message\n` +
      `📌 /tmute <time> — Temporary mute (e.g. /tmute 2h)\n` +
      `📌 /unmute — Unmute user\n\n` +
      `⚠️ Group Admins only!`,
  },

  warn: {
    category: "mod",
    text:
      `⚠️ WARNING SYSTEM (/warn /warns)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /warn [reason] — Warn user\n` +
      `📌 /dwarn [reason] — Warn and delete message\n` +
      `📌 /warns — View warnings for user\n` +
      `📌 /resetwarns — Clear warnings for user\n\n` +
      `⚠️ Group Admins only!`,
  },

  pin: {
    category: "mod",
    text:
      `📌 PIN & UNPIN MESSAGES (/pin)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /pin (reply to message) — Pin message to top\n` +
      `📌 /unpin — Unpin current pinned message\n` +
      `📌 /unpinall — Unpin all pinned messages\n\n` +
      `⚠️ Group Admins only!`,
  },

  purge: {
    category: "mod",
    text:
      `🧹 PURGE & DELETE MESSAGES (/purge /del)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /purge (reply to message) — Delete all messages from replied to now\n` +
      `📌 /del (reply to message) — Delete single replied message\n\n` +
      `⚠️ Group Admins only!`,
  },

  rem: {
    category: "mod",
    text:
      `🗑️ CLEAN BOT MESSAGES (/rem)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /rem <count> — Delete last N bot sent messages\n` +
      `📌 /rem (reply to bot message) — Delete that bot message\n\n` +
      `💡 Works without admin permissions! Anyone can clean bot messages.`,
  },

  notes: {
    category: "mod",
    text:
      `📝 GROUP NOTES SYSTEM (/notes /save)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /save <#notename> <text> — Save a note\n` +
      `📌 #notename or /get <#notename> — Retrieve note\n` +
      `📌 /notes — List all saved group notes\n` +
      `📌 /clearnote <#notename> — Delete a note\n\n` +
      `⚠️ Group Admins only to save/delete!`,
  },

  rules: {
    category: "mod",
    text:
      `📜 GROUP RULES SYSTEM (/rules /setrules)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 /rules — Show group rules\n` +
      `📌 /setrules <text> — Set group rules\n` +
      `📌 /clearrules — Clear group rules\n\n` +
      `⚠️ Group Admins only to set/clear!`,
  },

  ss: {
    category: "devtools",
    text:
      `🌐 WEBSITE SCREENSHOT & PREVIEW (/ss)\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 Command: /ss <url> or /screenshot <url>\n\n` +
      `Capture high-resolution live screenshots of any webpage!\n\n` +
      `✨ Modifiers:\n` +
      `• /ss mobile <url> — 📱 Mobile viewport\n` +
      `• /ss full <url> — 📜 Full-page capture\n` +
      `• /ss dark <url> — 🌙 Dark mode capture\n` +
      `• Reply to any message containing a URL with /ss!`,
  },
};

// ═══════════════════════════════════════
//  HANDLERS
// ═══════════════════════════════════════
export async function startHandler(ctx: Context) {
  console.log("[START] Handler called for user:", ctx.from?.id, ctx.from?.first_name);
  const user = ctx.from;
  if (!user) return;

  try {
    // Non-blocking user upsert & activation
    upsertUser(user.id, user.username, user.first_name).catch(() => {});
    setActive(user.id, true).catch(() => {});

    if (ctx.chat?.type === "private") {
      const name = user.first_name || "User";
      const username = user.username ? `@${user.username}` : "no username";
      for (const ownerId of OWNER_IDS) {
        ctx.api
          .sendMessage(
            ownerId,
            `🔔 <b>New user started the bot in DM!</b>\n\n` +
              `👤 <b>Name:</b> ${name.replace(/</g, "&lt;")}\n` +
              `🆔 <b>ID:</b> <code>${user.id}</code>\n` +
              `📛 <b>Username:</b> ${username}\n\n` +
              `[View profile](tg://user?id=${user.id})`,
            { parse_mode: "HTML" }
          )
          .catch(() => {});
      }
    }

    let lang: Lang = "hi";
    try {
      lang = await getLangForContext(ctx);
    } catch {
      lang = "hi";
    }

    // ── Deep-link redirects (e.g., from group /ani to DM interactive studio) ──
    const rawPayload = (typeof (ctx as any).match === "string" && (ctx as any).match.trim())
      ? (ctx as any).match.trim()
      : (ctx.message?.text?.split(" ")[1]?.trim() || "");

    if (rawPayload) {
      if (rawPayload === "ani_help" || rawPayload === "ani") {
        const menuData = getAniMainMenu(user.id);
        await ctx.reply(menuData.text, {
          parse_mode: "Markdown",
          reply_markup: menuData.keyboard,
        });
        console.log("[START] Delivered Ani 2.0 interactive menu via deep-link!");
        return;
      }
      if (rawPayload === "ani_styles" || rawPayload === "anistyles") {
        const menuData = getAniStylesMenu(user.id);
        await ctx.reply(menuData.text, {
          parse_mode: "Markdown",
          reply_markup: menuData.keyboard,
        });
        console.log("[START] Delivered Ani 2.0 styles menu via deep-link!");
        return;
      }
    }

    await ctx.reply(getWelcomeMessage(user.first_name || "User", lang), {
      reply_markup: mainMenuKeyboard(user.id),
    });
    console.log("[START] Reply sent successfully!");
  } catch (err: any) {
    console.error("[START] Error:", err.message);
    try {
      await ctx.reply(getWelcomeMessage(user.first_name || "User", "hi"), {
        reply_markup: mainMenuKeyboard(user.id),
      });
    } catch {}
  }
}

export function getLatestUpdatesMessage(): string {
  return getUpdatePage(0).text;
}

export async function menuHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;

  await ctx.answerCallbackQuery();

  if (data === "menu:updatestatus") {
    const { text, keyboard } = getUpdatePage(0);
    await ctx.editMessageText(text, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
    return;
  }

  if (data.startsWith("upd:")) {
    const page = parseInt(data.split(":")[1], 10);
    if (!isNaN(page)) {
      const { text, keyboard } = getUpdatePage(page);
      await ctx.editMessageText(text, {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
    }
    return;
  }

  // ── Toggle enable/disable ──
  if (data === "toggle:enable" || data === "toggle:disable") {
    const user = ctx.from!;
    const isEnable = data === "toggle:enable";
    await setActive(user.id, isEnable);
    const lang = await getLangForContext(ctx);

    await ctx.editMessageText(
      `⚡ BOT STATUS\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Status: ${isEnable ? "ENABLED ✅" : "DISABLED ❌"}\n\n` +
        `${isEnable ? t(lang, "bot_enabled") : t(lang, "bot_disabled")}`,
      { reply_markup: toggleKeyboard(isEnable) }
    );
    return;
  }

  // ── Language toggle ──
  if (data === "toggle_lang:en" || data === "toggle_lang:hi") {
    const newLang = data.split(":")[1] as Lang;
    if (ctx.chat && ctx.chat.type !== "private") {
      if (!isOwner(ctx.from?.id)) {
        try {
          const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from!.id);
          if (!["creator", "administrator"].includes(member.status)) {
            await ctx.answerCallbackQuery({ text: "Only admins can change language!", show_alert: true });
            return;
          }
        } catch {
          await ctx.answerCallbackQuery({ text: "Permission check failed.", show_alert: true });
          return;
        }
      }
      await setGroupSetting(ctx.chat.id, "lang", newLang);
    } else if (ctx.from) {
      await setUserLang(ctx.from.id, newLang);
    }

    const msgKey = newLang === "en" ? "lang_switched_en" : "lang_switched_hi";
    await ctx.editMessageText(t(newLang, msgKey), {
      reply_markup: languageToggleKeyboard(newLang),
      parse_mode: "Markdown",
    });
    return;
  }

  // ── Toggle Chatbot Mode (ON/OFF) ──
  if (data === "toggle_chatbot:enable" || data === "toggle_chatbot:disable") {
    if (!ctx.chat || ctx.chat.type === "private") {
      await ctx.answerCallbackQuery({ text: "This is a group-only setting!", show_alert: true });
      return;
    }
    if (!isOwner(ctx.from?.id)) {
      try {
        const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from!.id);
        if (!["creator", "administrator"].includes(member.status)) {
          await ctx.answerCallbackQuery({ text: "Only admins can toggle chatbot mode!", show_alert: true });
          return;
        }
      } catch {
        await ctx.answerCallbackQuery({ text: "Permission check failed.", show_alert: true });
        return;
      }
    }

    const isEnable = data === "toggle_chatbot:enable";
    await sql`
      UPDATE group_settings SET chatbot_enabled = ${isEnable}, updated_at = now()
      WHERE chat_id = ${ctx.chat.id}
    `;
    const lang = await getLangForContext(ctx);

    await ctx.editMessageText(
      `🤖 **Group Chatbot Mode**\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Status: ${isEnable ? "ON ✅" : "OFF ❌"}\n\n` +
        `${isEnable ? t(lang, "chatbot_on") : t(lang, "chatbot_off")}`,
      { reply_markup: toggleChatbotKeyboard(isEnable), parse_mode: "Markdown" }
    );
    return;
  }

  // ── Category navigation ──
  if (data.startsWith("cat:")) {
    const category = data.split(":")[1];
    const lang = await getLangForContext(ctx);
    const catMessages = getCategoryMessages(lang);
    if (catMessages[category] && CATEGORY_KEYBOARDS[category]) {
      await ctx.editMessageText(catMessages[category], {
        reply_markup: CATEGORY_KEYBOARDS[category](),
      });
    }
    return;
  }

  // ── Menu navigation ──
  if (!data.startsWith("menu:")) return;
  const action = data.split(":")[1];

  // Back to main menu
  if (action === "back") {
    const user = ctx.from!;
    const lang = await getLangForContext(ctx);
    await ctx.editMessageText(getWelcomeMessage(user.first_name || "User", lang), {
      reply_markup: mainMenuKeyboard(user.id),
    });
    return;
  }

  // Admin panel
  if (action === "admin") {
    await adminCallbackHandler(ctx);
    return;
  }

  // Group Wrapped
  if (action === "wrap") {
    await wrapHandler(ctx);
    return;
  }

  // Group Stats
  if (action === "stats") {
    await statsHandler(ctx);
    return;
  }

  // Toggle sub-menu
  if (action === "toggle") {
    const user = ctx.from!;
    const dbUser = await getUser(user.id);
    const status = dbUser?.is_active !== false;

    await ctx.editMessageText(
      `⚡ BOT STATUS\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Current: ${status ? "ENABLED ✅" : "DISABLED ❌"}\n\n` +
        `Click to toggle:`,
      { reply_markup: toggleKeyboard(status) }
    );
    return;
  }

  // Chatbot Mode settings page
  if (action === "chatmode") {
    const lang = await getLangForContext(ctx);
    if (!ctx.chat || ctx.chat.type === "private") {
      await ctx.editMessageText(
        `🤖 **Chatbot Mode**\n` +
          `━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `${t(lang, "chatbot_group_only")}`,
        {
          reply_markup: backToCategoryKeyboard("settings"),
          parse_mode: "Markdown"
        }
      );
      return;
    }

    if (!isOwner(ctx.from?.id)) {
      try {
        const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from!.id);
        if (!["creator", "administrator"].includes(member.status)) {
          await ctx.answerCallbackQuery({ text: "Only group admins can manage chatbot mode!", show_alert: true });
          return;
        }
      } catch {
        await ctx.answerCallbackQuery({ text: "Permission check failed.", show_alert: true });
        return;
      }
    }

    const settings = await getGroupSettings(ctx.chat.id);
    await ctx.editMessageText(
      `🤖 **Group Chatbot Mode**\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Current: **${settings.chatbot_enabled ? "ON ✅" : "OFF ❌"}**\n\n` +
        `If enabled, the bot automatically talks and reacts when mentioned or replied to.`,
      {
        reply_markup: toggleChatbotKeyboard(settings.chatbot_enabled),
        parse_mode: "Markdown"
      }
    );
    return;
  }

  // Language settings page
  if (action === "language") {
    if (ctx.chat && ctx.chat.type !== "private") {
      if (!isOwner(ctx.from?.id)) {
        try {
          const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from!.id);
          if (!["creator", "administrator"].includes(member.status)) {
            await ctx.answerCallbackQuery({ text: "Only admins can change language!", show_alert: true });
            return;
          }
        } catch {
          await ctx.answerCallbackQuery({ text: "Permission check failed.", show_alert: true });
          return;
        }
      }
    }

    const lang = await getLangForContext(ctx);
    const msgKey = lang === "en" ? "lang_current_en" : "lang_current_hi";
    await ctx.editMessageText(t(lang, msgKey), {
      reply_markup: languageToggleKeyboard(lang),
      parse_mode: "Markdown",
    });
    return;
  }

  // Add to group
  if (action === "addgroup") {
    const botUsername = ctx.me?.username || BOT_USERNAME;
    const addLink = `https://t.me/${botUsername}?startgroup=true`;
    const lang = await getLangForContext(ctx);

    await ctx.editMessageText(
      `➕ ADD TO GROUP\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `${t(lang, "add_to_group")}`,
      {
        reply_markup: new InlineKeyboard()
          .url("➕ Add to Group", addLink)
          .row()
          .text("⬅️ Back", "cat:settings")
          .text("🏠 Menu", "menu:back"),
      }
    );
    return;
  }

  // Help — all commands
  if (action === "help") {
    const lang = await getLangForContext(ctx);
    const helpText = getHelpText(lang);

    await ctx.editMessageText(helpText, {
      reply_markup: backToCategoryKeyboard("settings"),
    });
    return;
  }

  // Feature info pages
  const lang = await getLangForContext(ctx);
  const info = getFeatureInfo(action, lang) || (FEATURE_INFO[action] ? { text: FEATURE_INFO[action].text, category: FEATURE_INFO[action].category } : null);
  if (info) {
    await ctx.editMessageText(info.text, {
      reply_markup: backToCategoryKeyboard(info.category),
    });
    return;
  }
}
