import { getGroupSettings, getUserLang } from "../db/index.js";
import type { Context } from "grammy";

export type Lang = "hi" | "en";

export async function getLangForContext(ctx: Context): Promise<Lang> {
  if (ctx.chat && ctx.chat.type !== "private") {
    try {
      const settings = await getGroupSettings(ctx.chat.id);
      return (settings?.lang === "en" ? "en" : "hi") as Lang;
    } catch {
      return "hi";
    }
  }
  if (ctx.from) {
    try {
      const userLang = await getUserLang(ctx.from.id);
      return (userLang === "en" ? "en" : "hi") as Lang;
    } catch {
      return "hi";
    }
  }
  return "hi";
}

export function getAILanguageInstruction(lang: Lang): string {
  if (lang === "en") {
    return `\n[LANGUAGE OVERRIDE — STRICT]:
- Reply ONLY in clean, natural English. Do NOT use any Hindi, Hinglish, or Devanagari words.
- Do NOT use Hindi slang (like bhai, yaar, aukaat, dimaag, kalesh, bezzati, etc.) or Bollywood references.
- Use English slang, Gen-Z English, and Western pop culture references instead.
- All verb forms, grammar, and vocabulary must be pure, grammatically correct English.\n`;
  }
  return "";
}

export function getWelcomeMessage(name: string, lang: Lang): string {
  if (lang === "en") {
    return (
      `🐱 *Paw Paw Bot 🐾*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n` +
      `Hey *${name}*! Welcome to Paw Paw Bot — your all-in-one AI Meme, Sticker, Media & Group Shield Assistant.\n\n` +
      `👇 *Choose a category below to explore all 60+ commands:*`
    );
  }
  return (
    `🐱 *Paw Paw Bot 🐾*\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Yo *${name}*! Welcome to Paw Paw Bot — your all-in-one AI Meme, Sticker, Media & Group Shield Assistant.\n\n` +
    `👇 *Choose a category below to explore all 60+ commands:*`
  );
}

export const CATEGORY_MESSAGES_HI: Record<string, string> = {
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
    `21 AI personas, style cloning, continuous learning memory & group analysis!\n\n` +
    `👇 Choose:`,
  fun:
    `🎮 FUN ZONE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Rizz, Shayari, 8Ball, Quotly cards, Dating bio, Story & Rap battle!\n\n` +
    `👇 Choose:`,
  mod:
    `🛡️ MODERATION & GROUP SHIELD\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Ban, Mute, Warn, Pin, Purge, Bot clean, Group notes & Rules management!\n\n` +
    `👇 Choose:`,
  group:
    `📝 GROUP FUN\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Commentary, Kalesh Judge, Squad Review, AFK & Group Wrapped!\n\n` +
    `👇 Choose:`,
  settings:
    `⚙️ SETTINGS & HELP\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Bot configuration, ON/OFF toggle, language, add to group, and master command manual.\n\n` +
    `👇 Choose:`,
  voice:
    `🎵 VOICE TTS\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Text-to-speech voice notes with 28+ international & regional voice models!\n\n` +
    `👇 Choose:`,
  devtools:
    `💻 DEV TOOLS\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Execute JavaScript / TypeScript code securely in chat!\n\n` +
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

export const CATEGORY_MESSAGES_EN: Record<string, string> = {
  image:
    `🎨 IMAGE & STICKER SUITE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `AI image generation, text stickers, anime animations, face swap, reels & sticker packs!\n\n` +
    `👇 Choose a feature to view details & examples:`,
  meme:
    `🎭 MEME MAKER SUITE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Add text on photos, AI meme generator, or create Wanted posters!\n\n` +
    `👇 Choose:`,
  chat:
    `🗣️ AI CHAT & NEURAL BRAIN\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `21 AI personas, style cloning, continuous learning memory & group analysis!\n\n` +
    `👇 Choose:`,
  fun:
    `🎮 FUN ZONE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Rizz, Shayari, 8Ball, Quotly cards, Dating bio, Story & Rap battle!\n\n` +
    `👇 Choose:`,
  mod:
    `🛡️ MODERATION & GROUP SHIELD\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Ban, Mute, Warn, Pin, Purge, Bot clean, Group notes & Rules management!\n\n` +
    `👇 Choose:`,
  group:
    `📝 GROUP FUN\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Commentary, Argument Judge, Squad Review, AFK & Group Wrapped!\n\n` +
    `👇 Choose:`,
  settings:
    `⚙️ SETTINGS & HELP\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Bot configuration, ON/OFF toggle, language, add to group, and master command manual.\n\n` +
    `👇 Choose:`,
  voice:
    `🎵 VOICE TTS\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Text-to-speech voice notes with 28+ international & regional voice models!\n\n` +
    `👇 Choose:`,
  devtools:
    `💻 DEV TOOLS\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `Execute JavaScript / TypeScript code securely in chat!\n\n` +
    `👇 Choose:`,
  psycho:
    `🧠 PSYCHO MODE\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `AI psycho profile, dark expose, and fake chat screenshot generator!\n\n` +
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

export function getCategoryMessages(lang: Lang): Record<string, string> {
  return lang === "en" ? CATEGORY_MESSAGES_EN : CATEGORY_MESSAGES_HI;
}

export function t(lang: Lang, key: string): string {
  return (STRINGS[lang] as Record<string, string>)?.[key] || (STRINGS.hi as Record<string, string>)?.[key] || key;
}

const STRINGS: Record<string, Record<string, string>> = {
  hi: {
    bot_enabled: "Bot ab active hai! 🐱🐾",
    bot_disabled: "Bot band hai. /start se ON karo.",
    chatbot_on: "Paw Paw Bot ab tag ya mention karne pe automatic reply dega! 🐱",
    chatbot_off: "Paw Paw Bot ab automatic reply nahi dega.",
    chatbot_group_only: "Chatbot mode sirf groups mein use hota hai. Bot ko group mein add karein aur settings se toggle karein!",
    add_to_group: "Bot ko apne group mein add karo!",
    admin_only: "Only admins can change this setting!",
    lang_current_hi: "🌐 **Bot Language**\n━━━━━━━━━━━━━━━━━━━━━\n\nCurrent: **Hinglish 🇮🇳**\n\nBot Hinglish (Hindi + English mix) mein reply karta hai.\n\nSwitch karna hai?",
    lang_current_en: "🌐 **Bot Language**\n━━━━━━━━━━━━━━━━━━━━━\n\nCurrent: **English 🇬🇧**\n\nBot replies in clean English.\n\nWant to switch?",
    lang_switched_en: "🌐 **Language Changed**\n━━━━━━━━━━━━━━━━━━━━━\n\nSwitched to: **English 🇬🇧** ✅\n\nAll bot responses will now be in English!",
    lang_switched_hi: "🌐 **Language Changed**\n━━━━━━━━━━━━━━━━━━━━━\n\nSwitched to: **Hinglish 🇮🇳** ✅\n\nBot ab Hinglish mein reply karega!",
  },
  en: {
    bot_enabled: "Bot is now active! 🐱🐾",
    bot_disabled: "Bot is disabled. Use /start to turn it ON.",
    chatbot_on: "Paw Paw Bot will now auto-reply when tagged or mentioned! 🐱",
    chatbot_off: "Paw Paw Bot will no longer auto-reply.",
    chatbot_group_only: "Chatbot mode is only available in groups. Add the bot to a group and toggle from settings!",
    add_to_group: "Add the bot to your group!",
    admin_only: "Only admins can change this setting!",
    lang_current_hi: "🌐 **Bot Language**\n━━━━━━━━━━━━━━━━━━━━━\n\nCurrent: **Hinglish 🇮🇳**\n\nBot replies in Hinglish (Hindi + English mix).\n\nWant to switch?",
    lang_current_en: "🌐 **Bot Language**\n━━━━━━━━━━━━━━━━━━━━━\n\nCurrent: **English 🇬🇧**\n\nBot replies in clean English.\n\nWant to switch?",
    lang_switched_en: "🌐 **Language Changed**\n━━━━━━━━━━━━━━━━━━━━━\n\nSwitched to: **English 🇬🇧** ✅\n\nAll bot responses will now be in English!",
    lang_switched_hi: "🌐 **Language Changed**\n━━━━━━━━━━━━━━━━━━━━━\n\nSwitched to: **Hinglish 🇮🇳** ✅\n\nBot will now reply in Hinglish!",
  },
};

export const WELCOME_FALLBACKS: Record<Lang, string[]> = {
  hi: [
    "Welcome {name}! Aao yaar, aapke aane se group me ronaq badh gayi! 💪🎉",
    "Arre waah, {name} aa gaye! Ab mahfil sajegi! 🥳🔥",
    "Welcome to the club {name}! Mauj-masti shuru karo bina dare! 😎🚀",
    "Swagat hai {name}! Group me shanti banaye rakhein... mazaak kar raha hu, chill karo! 😜🍻",
    "Aaya hai humara naya member {name}! Sab log taaliyan bajao! 👏👏✨",
  ],
  en: [
    "Welcome {name}! Great to have you here, the group just got better! 💪🎉",
    "Hey {name} just dropped in! Let's make some noise! 🥳🔥",
    "Welcome to the squad {name}! Have fun and go wild! 😎🚀",
    "Welcome {name}! Keep the vibes going... just kidding, chill out! 😜🍻",
    "Our newest member {name} is here! Give it up everyone! 👏👏✨",
  ],
};

export const GOODBYE_FALLBACKS: Record<Lang, string[]> = {
  hi: [
    "{name} chale gaye... Alvida dost! 👋",
    "{name} left the group. Ab boring ho jayega! 😢",
    "Bye bye {name}! Kya kara tune... 💔",
    "{name} ne group chhod diya. We'll miss you! 🥺",
    "{name} went away! Ab kiska naam lega bot? 😅",
  ],
  en: [
    "{name} has left... Farewell friend! 👋",
    "{name} left the group. It's gonna be boring now! 😢",
    "Bye bye {name}! What did you do... 💔",
    "{name} left the group. We'll miss you! 🥺",
    "{name} went away! Who's the bot gonna talk about now? 😅",
  ],
};

export function getWelcomeAIPrompt(lang: Lang): string {
  if (lang === "en") {
    return (
      "You are Paw Paw 🐱 — a cute, mischievous kitten who warmly welcomes new members to a Telegram group.\n" +
      "Generate a UNIQUE, creative welcome message every single time.\n\n" +
      "RULES:\n" +
      "- Language: ENGLISH ONLY. Do NOT use any Hindi or Hinglish words.\n" +
      "- 2-3 short lines, each on a NEW LINE (use \\n). NOT one big paragraph.\n" +
      "- Line 1: A warm, excited greeting (like 'Yooo! New member alert!', 'The legend has arrived!', etc.)\n" +
      "- Line 2: Something fun/specific about joining (make it witty, playful, unique)\n" +
      "- Line 3 (optional): A cute invitation to start chatting or have fun\n" +
      "- Use 2-3 emojis naturally (not spam). Cat emojis welcome sparingly 🐱\n" +
      "- Sound like a real excited group member, NOT a template or bot\n" +
      "- NEVER use the same style twice. Be wildly creative each time.\n" +
      "- Output ONLY the welcome text, nothing else."
    );
  }
  return (
    "You are Paw Paw 🐱 — a cute, mischievous kitten who warmly welcomes new members to a Telegram group.\n" +
    "Generate a UNIQUE, creative welcome message every single time.\n\n" +
    "RULES:\n" +
    "- Language: HINGLISH (Hindi + English mix, written in English script)\n" +
    "- 2-3 short lines, each on a NEW LINE (use \\n). NOT one big paragraph.\n" +
    "- Line 1: A warm, excited greeting (like 'Arre waah! Naya member!', 'Boss aagaye!', etc.)\n" +
    "- Line 2: Something fun/specific about joining (make it witty, playful, unique)\n" +
    "- Line 3 (optional): A cute invitation to start chatting or have fun\n" +
    "- Use 2-3 emojis naturally (not spam). Cat emojis welcome sparingly 🐱\n" +
    "- Sound like a real excited group member, NOT a template or bot\n" +
    "- NEVER use the same style twice. Be wildly creative each time.\n" +
    "- Output ONLY the welcome text, nothing else."
  );
}

export function getGoodbyeAIPrompt(lang: Lang): string {
  if (lang === "en") {
    return (
      "You are a funny Telegram group bot that generates goodbye messages when someone leaves. " +
      "Rules: English only, 1-2 lines max, use emojis, be funny/slightly dramatic but not mean. " +
      "Be creative — don't use template-style messages."
    );
  }
  return (
    "You are a funny Telegram group bot that generates goodbye messages when someone leaves. " +
    "Rules: Hinglish tone, 1-2 lines max, use emojis, be funny/slightly dramatic but not mean. " +
    "Be creative — don't use template-style messages."
  );
}

export function getWelcomeBanner(tag: string, lang: Lang): string {
  if (lang === "en") {
    return (
      `<b>✨ ━━━━━━━━━━━━━━━━━━ ✨</b>\n` +
      `  <b>👋 WELCOME, ${tag}! 🎉</b>\n` +
      `<b>✨ ━━━━━━━━━━━━━━━━━━ ✨</b>`
    );
  }
  return (
    `<b>✨ ━━━━━━━━━━━━━━━━━━ ✨</b>\n` +
    `  <b>👋 SWAGAT HAI, ${tag}! 🎉</b>\n` +
    `<b>✨ ━━━━━━━━━━━━━━━━━━ ✨</b>`
  );
}

// ═══════════════════════════════════════
//  FEATURE INFO (HI & EN)
// ═══════════════════════════════════════
export function getFeatureInfo(action: string, lang: Lang = "hi"): { text: string; category: string } | null {
  const isEn = lang === "en";

  const data: Record<string, { category: string; hi: string; en: string }> = {
    gen: {
      category: "image",
      hi: `🎨 IMAGE GENERATION\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /gen <prompt>\n\nAI se koi bhi image banwao!\nPrompt auto-enhance hota hai.\n\n✨ Examples:\n• /gen a red sports car\n• /gen anime girl with sword\n• /gen cyberpunk city at night\n\n📤 Baad mein Sticker, Regenerate,\nShow Prompt buttons milenge!`,
      en: `🎨 IMAGE GENERATION\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /gen <prompt>\n\nGenerate any high-res image using AI!\nPrompts are automatically enhanced.\n\n✨ Examples:\n• /gen a red sports car\n• /gen anime girl with sword\n• /gen cyberpunk city at night\n\n📤 Action buttons include: Sticker,\nRegenerate, and Show Prompt!`,
    },
    sticker: {
      category: "image",
      hi: `🖼️ STICKER MAKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /gen1\n\nLast image ko sticker banao!\n\nSteps:\n1️⃣ /gen se image banao\n2️⃣ /gen1 ya Sticker button dabao\n3️⃣ Sticker ready!`,
      en: `🖼️ STICKER MAKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /gen1\n\nConvert your latest generated image into a sticker!\n\nSteps:\n1️⃣ Generate an image with /gen\n2️⃣ Type /gen1 or press Sticker button\n3️⃣ Transparent sticker is ready!`,
    },
    txt: {
      category: "image",
      hi: `✏️ TEXT STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /txt <text>\n\nColorful text sticker banao!\n\n✨ Features:\n• 30+ random fonts\n• Random gradient/solid colors\n• Random effects & sparkles\n• Har baar naya design!\n\nExamples:\n• /txt Hello!\n• /txt GG WP 🐱🐾\n• /txt Bhai kya kar raha hai`,
      en: `✏️ TEXT STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /txt <text>\n\nCreate vibrant typographic text stickers!\n\n✨ Features:\n• 30+ stylish fonts\n• Dynamic gradient & solid palettes\n• Particle FX & sparkles\n• Fresh unique layout every time!\n\nExamples:\n• /txt Hello World!\n• /txt GG WP 🐱🐾\n• /txt Keep Coding`,
    },
    emoji: {
      category: "image",
      hi: `🚗 EMOJI STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /emoji <text/emoji>\n\nBada emoji sticker generate karo!\n\n✨ Features:\n• Converts keywords to relevant emojis\n• Generates single/collage layout\n• Vector quality render\n\nExamples:\n• /emoji car\n• /emoji love\n• /emoji 🤡🔥`,
      en: `🚗 EMOJI STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /emoji <text/emoji>\n\nGenerate high-res vector emoji stickers!\n\n✨ Features:\n• Converts keywords to matching emojis\n• Supports single or collage layouts\n• Crisp HD vector rendering\n\nExamples:\n• /emoji car\n• /emoji love\n• /emoji 🤡🔥`,
    },
    dubu: {
      category: "image",
      hi: `🐻🐼 DUBU CARTOON STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /dubu <emoji or action>\n\nCartoon sticker banao!\n\n✨ Examples:\n• /dubu 😡\n• /dubu 😍\n• /dubu sleeping`,
      en: `🐻🐼 DUBU CARTOON STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /dubu <emoji or action>\n\nGenerate adorable cartoon bear stickers!\n\n✨ Examples:\n• /dubu 😡\n• /dubu 😍\n• /dubu sleeping`,
    },
    tnr: {
      category: "image",
      hi: `🎬 ANIMATED STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /tnr <search query>\n\nTenor GIF ko animated sticker mein badlo!\n\n✨ Examples:\n• /tnr cat dance\n• /tnr dudu bubu sleep`,
      en: `🎬 ANIMATED STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /tnr <search query>\n\nConvert any Tenor GIF into a smooth Telegram sticker!\n\n✨ Examples:\n• /tnr cat dance\n• /tnr funny gaming moment`,
    },
    kang: {
      category: "image",
      hi: `📎 KANG STICKER & PACK MANAGER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Basic Usage: \`/kang [emoji]\` (reply to sticker/photo/video/GIF)\n📌 Kang Settings: \`/kang\` ya \`/kangsettings\`\n📌 Set Default Pack: \`/kang set <pack_link>\`\n📌 Create Custom Pack: \`/kang new <pack_title>\`\n📌 My Packs List: \`/kangpacks\`\n📌 Set Default Emoji: \`/kang emoji 🔥\``,
      en: `📎 KANG STICKER & PACK MANAGER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Basic Usage: \`/kang [emoji]\` (reply to sticker/photo/video/GIF)\n📌 Kang Settings: \`/kang\` or \`/kangsettings\`\n📌 Set Default Pack: \`/kang set <pack_link>\`\n📌 Create Custom Pack: \`/kang new <pack_title>\`\n📌 My Packs List: \`/kangpacks\`\n📌 Set Default Emoji: \`/kang emoji 🔥\``,
    },
    clonekang: {
      category: "image",
      hi: `📋 CLONE STICKER PACK\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /clonekang (reply to sticker)\n\nKisi bhi sticker pack ka pura clone banao!\n\n✨ Steps:\n1️⃣ Sticker pe reply karo\n2️⃣ /clonekang likho\n3️⃣ Pura pack clone ho jayega!`,
      en: `📋 CLONE STICKER PACK\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /clonekang (reply to sticker)\n\nClone an entire sticker pack into your personal library!\n\n✨ Steps:\n1️⃣ Reply to any sticker in the pack\n2️⃣ Type /clonekang\n3️⃣ Entire pack is duplicated into your collection!`,
    },
    meme_photo: {
      category: "meme",
      hi: `📸 PHOTO MEME MAKER\n━━━━━━━━━━━━━━━━━━━━━\n\nPhoto pe reply karke:\n📌 /mmf <text> — Top text\n📌 /mms <text> — Bottom text\n📌 /mmf <top> | <bottom> — Dono\n\n✨ Styles: classic, neon, gradient, rainbow, shadow, extrude, comic`,
      en: `📸 PHOTO MEME MAKER\n━━━━━━━━━━━━━━━━━━━━━\n\nReply to any photo:\n📌 /mmf <text> — Top text\n📌 /mms <text> — Bottom text\n📌 /mmf <top> | <bottom> — Both\n\n✨ Styles: classic, neon, gradient, rainbow, shadow, extrude, comic`,
    },
    meme_ai: {
      category: "meme",
      hi: `🤖 AI MEME TEXT\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /meme\n\nChat history se funny meme text generate karo!\nTOP aur BOTTOM text dono AI banata hai.`,
      en: `🤖 AI MEME TEXT\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /meme\n\nAI generates funny, witty meme captions based on your recent chat conversation!`,
    },
    wanted: {
      category: "meme",
      hi: `🤠 WANTED POSTER MEME\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /wanted [name]\n\nClassic wood/ink WANTED poster banata hai!`,
      en: `🤠 WANTED POSTER MEME\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /wanted [name]\n\nGenerate a vintage Wild West Wanted poster for any member!`,
    },
    faceswap: {
      category: "image",
      hi: `🎭 FACESWAP STICKER (/faceswap)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /faceswap [template]\n\nPhoto ko 29+ meme poster templates pe chadhao!`,
      en: `🎭 FACESWAP STICKER (/faceswap)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /faceswap [template]\n\nSwap any photo or avatar into 29+ iconic meme templates!`,
    },
    rmbg: {
      category: "image",
      hi: `✂️ AI BACKGROUND REMOVER (/rmbg)\n━━━━━━━━━━━━━━━━━━━━━\n\nInstant on-device background removal!`,
      en: `✂️ AI BACKGROUND REMOVER (/rmbg)\n━━━━━━━━━━━━━━━━━━━━━\n\nInstant on-device background removal for photos and stickers!`,
    },
    rmvg: {
      category: "image",
      hi: `🎬 VIDEO BACKGROUND REMOVER (/rmvg)\n━━━━━━━━━━━━━━━━━━━━━\n\nGIF, Video Sticker, ya MP4 ka background turant hatao.`,
      en: `🎬 VIDEO BACKGROUND REMOVER (/rmvg)\n━━━━━━━━━━━━━━━━━━━━━\n\nInstantly remove background from GIFs, video stickers, and MP4 clips.`,
    },
    ani: {
      category: "image",
      hi: `🎬 DIRECTOR ANIMATION (/ani)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /ani <prompt/style>\n\nSticker ya photo ko animated video sticker mein badlo!`,
      en: `🎬 DIRECTOR ANIMATION (/ani)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /ani <prompt/style>\n\nAnimate any static sticker or photo into an eye-popping video sticker!`,
    },
    gpt: {
      category: "chat",
      hi: `🗣️ AI CHAT — Paw Paw Mode\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /gpt <message>\n\nSavage + Smart AI chat!\n\n✨ Examples:\n• /gpt best phone under 20k\n• /gpt explain black holes`,
      en: `🗣️ AI CHAT — Paw Paw Mode\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /gpt <message>\n\nSmart, witty & fast AI conversation!\n\n✨ Examples:\n• /gpt write an essay on AI\n• /gpt explain quantum computing`,
    },
    roast: {
      category: "chat",
      hi: `🔥 ROAST\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /roast\n\nKisi ke message pe reply karo → Savage roast!`,
      en: `🔥 ROAST\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /roast\n\nReply to any member for an unfiltered, hilarious savage roast!`,
    },
    rizz: {
      category: "fun",
      hi: `💝 RIZZ — Pickup Lines\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /rizz [topic]\n\nSmooth pickup lines generate karo!`,
      en: `💝 RIZZ — Pickup Lines\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /rizz [topic]\n\nGenerate smooth, charming, and funny pickup lines!`,
    },
    shayari: {
      category: "fun",
      hi: `📜 SHAYARI\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /shayari [type]\n\nTypes: romantic, funny, sad, savage`,
      en: `📜 SHAYARI\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /shayari [type]\n\nGenerate rhyming poetry and soulful couplets.`,
    },
    "8ball": {
      category: "fun",
      hi: `🎱 MAGIC 8 BALL\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /8ball <question>\n\nSarcastic aur funny jawab!`,
      en: `🎱 MAGIC 8 BALL\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /8ball <question>\n\nGet witty and sarcastic answers to your yes/no questions!`,
    },
    quote: {
      category: "fun",
      hi: `💬 ELEGANT QUOTE CARD\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /quote <text>\n\nGlassmorphic quote card generate karo!`,
      en: `💬 ELEGANT QUOTE CARD\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /quote <text>\n\nRender gorgeous glassmorphic quote cards from text or replies!`,
    },
    q: {
      category: "fun",
      hi: `💬 QUOTLY STICKER SUITE\n━━━━━━━━━━━━━━━━━━━━━\n\nTelegram quote bubbles banao!\n• /q — Quote reply\n• /qr — Reply chain quote\n• /qf — Fake quote`,
      en: `💬 QUOTLY STICKER SUITE\n━━━━━━━━━━━━━━━━━━━━━\n\nGenerate Telegram message quote stickers!\n• /q — Quote reply\n• /qr — Quote with reply chain\n• /qf — Custom fake quote`,
    },
    random: {
      category: "fun",
      hi: `🎲 SURPRISE ME\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /random\n\nRandom surprise sticker card generate karo!`,
      en: `🎲 SURPRISE ME\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 Command: /random\n\nGenerate an instant surprise random sticker card!`,
    },
    dare: {
      category: "fun",
      hi: `🎯 DARE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /dare\n\nGroup members ke liye funny dare!`,
      en: `🎯 DARE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /dare\n\nAssign hilarious and spicy dares to group members!`,
    },
    story: {
      category: "fun",
      hi: `📖 STORY\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /story\n\nGroup chat pe based funny mini story!`,
      en: `📖 STORY\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /story\n\nGenerate a hilarious story featuring your group members!`,
    },
    rap: {
      category: "fun",
      hi: `🎤 RAP BATTLE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /rap\n\nGroup anthem ya diss track!`,
      en: `🎤 RAP BATTLE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /rap\n\nDrop a high-energy group anthem or diss track!`,
    },
    vibe: {
      category: "fun",
      hi: `🌡️ VIBE CHECK\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /vibe\n\nGroup ka overall vibe score aur mood meter!`,
      en: `🌡️ VIBE CHECK\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /vibe\n\nAnalyze the group's current energy and vibe meter!`,
    },
    commentary: {
      category: "group",
      hi: `📝 IPL COMMENTARY\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /commentary\n\nChat ko IPL commentary style mein badlo!`,
      en: `📝 IPL COMMENTARY\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /commentary\n\nConvert current chat banter into sports commentary!`,
    },
    judge: {
      category: "group",
      hi: `⚖️ KALESH JUDGE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /judge\n\nDebate settle karo with savage verdict!`,
      en: `⚖️ KALESH JUDGE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /judge\n\nSettle group debates with a sarcastic court verdict!`,
    },
    pepe: {
      category: "group",
      hi: `🐱 PAW PAW SQUAD REVIEW\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /pepe\n\nSquad review + AI caricature image!`,
      en: `🐱 PAW PAW SQUAD REVIEW\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /pepe\n\nSavage squad review + AI caricature image generation!`,
    },
    echo: {
      category: "chat",
      hi: `🗣️ AI STYLE CLONE (/echo)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /echo @username <text>\n\nTarget user ke style mein rewrite karo!`,
      en: `🗣️ AI STYLE CLONE (/echo)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /echo @username <text>\n\nRewrite any text in the exact chatting style of target user!`,
    },
    groupbrain: {
      category: "group",
      hi: `🧠 GROUP BRAIN REPORT (/groupbrain)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /groupbrain\n\nGroup personality profile & psychology report!`,
      en: `🧠 GROUP BRAIN REPORT (/groupbrain)\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /groupbrain\n\nComprehensive psychological analysis of your group chat!`,
    },
    voice: {
      category: "voice",
      hi: `🔊 VOICE TTS\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /voice <text>\n\n28+ voices ke saath voice notes generate karo!`,
      en: `🔊 VOICE TTS\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /voice <text>\n\nGenerate realistic voice notes with 28+ international voices!`,
    },
    voices: {
      category: "voice",
      hi: `📋 LIST VOICES\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /voices\n\nAvailable voices ki list dekhein.`,
      en: `📋 LIST VOICES\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /voices\n\nBrowse all available international voice models.`,
    },
    run: {
      category: "devtools",
      hi: `▶️ RUN CODE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /run <code>\n\nJavaScript/TypeScript code run karo!`,
      en: `▶️ RUN CODE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /run <code>\n\nExecute JavaScript / TypeScript code securely in chat!`,
    },
    psycho: {
      category: "psycho",
      hi: `🧠 AI PSYCHO PROFILE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /psycho @user\n\nDark psychological breakdown of any user!`,
      en: `🧠 AI PSYCHO PROFILE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /psycho @user\n\nDeep dark psychological profile based on chat history!`,
    },
    expose: {
      category: "psycho",
      hi: `🔍 AI DARK EXPOSE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /expose @user\n\nExpose hypocrisies and contradictions!`,
      en: `🔍 AI DARK EXPOSE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /expose @user\n\nInvestigative expose uncovering hidden chat hypocrisies!`,
    },
    fakechat: {
      category: "psycho",
      hi: `💬 FAKE CHAT STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /fakechat @u1: msg | @u2: msg\n\nFake chat bubble sticker generate karo!`,
      en: `💬 FAKE CHAT STICKER\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /fakechat @u1: msg | @u2: msg\n\nGenerate custom fake chat bubble stickers!`,
    },
    afk: {
      category: "group",
      hi: `🚶 AWAY FROM KEYBOARD\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /afk [reason]\n\nAuto-replies when someone tags you while away!`,
      en: `🚶 AWAY FROM KEYBOARD\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /afk [reason]\n\nSet your AFK status with automatic notification replies!`,
    },
    clear: {
      category: "chat",
      hi: `🧹 CLEAR CHAT HISTORY\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /clear\n\nAI chat history reset karo.`,
      en: `🧹 CLEAR CHAT HISTORY\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /clear\n\nReset your conversation context with the AI.`,
    },
    ship: {
      category: "relationship",
      hi: `💘 SHIP TWO USERS\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /ship @u1 @u2\n\nCompatibility score & ship report!`,
      en: `💘 SHIP TWO USERS\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /ship @u1 @u2\n\nCalculate compatibility score and relationship forecast!`,
    },
    crush: {
      category: "relationship",
      hi: `💗 RANDOM CRUSH\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /crush\n\nSecret crush of the day!`,
      en: `💗 RANDOM CRUSH\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /crush\n\nDiscover the group's secret crush of the day!`,
    },
    mkk: {
      category: "relationship",
      hi: `💔 MARRY KISS KILL\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /mkk\n\nPick Marry, Kiss, or Kill for 3 members!`,
      en: `💔 MARRY KISS KILL\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /mkk\n\nPlay Marry, Kiss, Kill with 3 random group members!`,
    },
    couple: {
      category: "relationship",
      hi: `💑 BEST COUPLE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /couple\n\n20-hour best couple with countdown timer!`,
      en: `💑 BEST COUPLE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /couple\n\nPick the group's best couple for the next 20 hours!`,
    },
    lovequote: {
      category: "relationship",
      hi: `💌 AI LOVE QUOTE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /lovequote\n\nRomantic AI love quotes!`,
      en: `💌 AI LOVE QUOTE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /lovequote\n\nGenerate heartfelt romantic quotes and love notes!`,
    },
    flirt: {
      category: "relationship",
      hi: `😏 FLIRTY PICKUP LINE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /flirt\n\nFlirty pickup lines!`,
      en: `😏 FLIRTY PICKUP LINE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /flirt\n\nCheesy and smooth flirty pickup lines!`,
    },
    loveadvice: {
      category: "relationship",
      hi: `❤️ LOVE ADVICE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /loveadvice\n\nAI relationship advice!`,
      en: `❤️ LOVE ADVICE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /loveadvice\n\nGet funny yet surprisingly insightful relationship advice!`,
    },
    valentine: {
      category: "relationship",
      hi: `💝 VALENTINE MESSAGE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /valentine\n\nValentine messages!`,
      en: `💝 VALENTINE MESSAGE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /valentine\n\nGenerate heartfelt Valentine's Day wishes!`,
    },
    leaderboard: {
      category: "engagement",
      hi: `📊 LEADERBOARD\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /leaderboard\n\nTop 10 active chatters today!`,
      en: `📊 LEADERBOARD\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /leaderboard\n\nView the top 10 most active members today!`,
    },
    mycount: {
      category: "engagement",
      hi: `📈 MY MESSAGE COUNT\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /mycount\n\nYour daily + lifetime message count!`,
      en: `📈 MY MESSAGE COUNT\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /mycount\n\nCheck your daily and lifetime message statistics!`,
    },
    roulette: {
      category: "engagement",
      hi: `🎰 REACTION ROULETTE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /roulette on|off|smart\n\nAutomatic emoji reactions on messages!`,
      en: `🎰 REACTION ROULETTE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /roulette on|off|smart\n\nAutomatic emoji reactions on messages!`,
    },
    tagall: {
      category: "engagement",
      hi: `📢 TAG EVERYONE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /all [message]\n\nTag all group members with AI decoration!`,
      en: `📢 TAG EVERYONE\n━━━━━━━━━━━━━━━━━━━━━\n\n📌 /all [message]\n\nMention all group members with AI message styling!`,
    },
  };

  const item = data[action];
  if (!item) return null;
  return {
    category: item.category,
    text: isEn ? item.en : item.hi,
  };
}

export function getHelpText(lang: Lang): string {
  if (lang === "en") {
    return (
      `🐱 PAW PAW BOT — ALL COMMANDS 🐾\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `🎨 IMAGE & STICKER\n` +
      `  /gen <prompt> — AI image generator\n` +
      `  /gen1 — Convert last image to sticker\n` +
      `  /txt <text> — Text sticker (fonts, colors, sparkles)\n` +
      `  /txts — Catalog of 30+ text design styles\n` +
      `  /fx <filter> — Visual FX (glitch, neon, gold, cyber...)\n` +
      `  /ani <prompt> — Animate photo/sticker/GIF into video sticker\n` +
      `  /anistyles — Catalog of 25+ animation presets\n` +
      `  /faceswap [template] — 29+ meme poster templates\n` +
      `  /faceswap list — List all faceswap templates\n` +
      `  /emoji <word> — Large vector emoji sticker\n` +
      `  /dubu <emoji> — Cartoon Dubu sticker\n` +
      `  /gif <query> — WebM animated GIF sticker\n` +
      `  /tnr <query> — Tenor animated sticker\n` +
      `  /write <text> — Handwritten notebook photo\n` +
      `  /reel <url> — Instagram Reel & post video downloader\n` +
      `  /yt <url> — YouTube Shorts & video downloader\n` +
      `  /kang [emoji] — Steal photo/video/GIF into personal pack\n` +
      `  /clonekang — Clone entire replied sticker pack\n` +
      `  /shrink [percent] — Resize sticker to mini size\n` +
      `  /shrinkpack [percent] — Resize entire pack to mini pack\n` +
      `  /emojikang [emoji] — Kang custom Telegram emoji\n` +
      `  /emojipack — Clone custom emoji pack\n` +
      `  /wanted [name] — Wild West Wanted poster\n\n` +
      `🎭 MEME MAKER STUDIO 2.0\n` +
      `  /mmgs <text> — Interactive Meme Studio 2.0 (buttons, layouts, styles, fonts)\n` +
      `  /mmg <text> — Top & bottom meme text on photo/sticker\n` +
      `  /mms <text> — Bottom caption meme text on photo\n` +
      `  /meme — AI generated meme punchlines from chat\n\n` +
      `🗣️ AI CHAT & BRAIN\n` +
      `  /gpt <msg> — Chat with Paw Paw thinking brain\n` +
      `  /chatmode [mode] — Switch between 21 AI personas\n` +
      `  /chatmode on|off — Toggle auto group reply (Admin)\n` +
      `  /genremode on|off — Rotating genre chat mode\n` +
      `  /echo @user <text> — Style clone: rewrite text in user's style\n` +
      `  /echo_optout — Opt-out from style cloning\n` +
      `  /groupbrain — Group collective personality & psychology report\n` +
      `  /remember <fact> — Teach Paw Paw a memory about you\n` +
      `  /forget <fact> — Delete a learned memory\n` +
      `  /memories — Show your active learned memories\n` +
      `  /groupmemory — View group learned memory profile\n` +
      `  /pawmood [mood] — Set temporary group mood flavor\n` +
      `  /roast [@user] — Savage personalized roast\n` +
      `  /clear /reset — Clear conversation context\n\n` +
      `🎮 FUN ZONE\n` +
      `  /rizz [@user] — Smooth pickup lines\n` +
      `  /shayari [type] — AI Hindi/Urdu Shayari\n` +
      `  /8ball <q> — Sarcastic Magic 8 Ball\n` +
      `  /quote [text] — Elegant glassmorphic quote card\n` +
      `  /q [color] [count] — Quotly Telegram message bubble\n` +
      `  /qtop /qrand /qcolor — Quotly rankings & color tools\n` +
      `  /datingbio @user — Tinder style dating bio for user\n` +
      `  /dare — Spicy group member dares\n` +
      `  /story — AI group crossover story\n` +
      `  /rap — Group rap battle & diss track\n` +
      `  /vibe — Group vibe check & mood meter\n` +
      `  /random — Surprise random sticker card\n\n` +
      `💕 RELATIONSHIPS\n` +
      `  /ship @u1 @u2 — Compatibility score & ship report\n` +
      `  /crush — Secret crush of the day\n` +
      `  /mkk — Marry, Kiss, Kill game\n` +
      `  /couple — 20-hour best couple with timer\n` +
      `  /lovequote — Romantic AI love quotes\n` +
      `  /flirt — Flirty pickup lines\n` +
      `  /loveadvice — AI relationship advice\n` +
      `  /valentine — Valentine message generator\n\n` +
      `🛡️ MODERATION & SHIELD\n` +
      `  /mod — Interactive Admin Moderation panel\n` +
      `  /ban /dban /tban — Ban member (temporary/delete)\n` +
      `  /unban — Unban member\n` +
      `  /mute /dmute /tmute — Mute member (temporary/delete)\n` +
      `  /unmute — Unmute member\n` +
      `  /kick /dkick — Kick member from group\n` +
      `  /warn /dwarn /warns — Warning system\n` +
      `  /resetwarns — Clear member warnings\n` +
      `  /pin /unpin /unpinall — Pin management\n` +
      `  /purge /del — Delete messages\n` +
      `  /rem <n> — Clean last N bot messages (No admin needed!)\n` +
      `  /save #name <text> — Save group note\n` +
      `  #name /notes /clearnote — Notes system\n` +
      `  /rules /setrules /clearrules — Rules system\n\n` +
      `📢 ENGAGEMENT & GROUP TOOLS\n` +
      `  /leaderboard — Daily top 10 active chatters\n` +
      `  /mycount — Your daily + lifetime message count\n` +
      `  /roulette on|off|smart — Emoji reaction roulette\n` +
      `  /all /everyone [msg] — Tag all members (Admin)\n` +
      `  /unreg /reg — Opt-out / Opt-in to tagall mentions\n` +
      `  /afk [reason] — AFK status with auto-replies\n` +
      `  /commentary — Sports style group commentary\n` +
      `  /judge — Dispute arbitrator\n` +
      `  /pepe — Squad review & caricature rating\n` +
      `  /wrap — Spotify-style Group Wrapped card\n` +
      `  /stats — Group activity dashboard & mood telemetry\n` +
      `  /support <issue> — Open live support ticket\n\n` +
      `🧠 PSYCHO MODE\n` +
      `  /psycho @user — AI psychological breakdown\n` +
      `  /expose @user — Dark investigative expose\n` +
      `  /fakechat @u1: msg | @u2: msg — Fake chat bubble sticker\n\n` +
      `🎵 VOICE & DEV TOOLS\n` +
      `  /voice <text> — TTS voice note (28+ voices)\n` +
      `  /voices — List all 28+ TTS voices\n` +
      `  /run <code> — Run JS/TS code securely\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `💡 Tip: Tap any category button below to explore interactive features!`
    );
  }

  return (
    `🐱 PAW PAW BOT — ALL COMMANDS 🐾\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `🎨 IMAGE & STICKER\n` +
    `  /gen <prompt> — AI image generator\n` +
    `  /gen1 — Convert last image to sticker\n` +
    `  /txt <text> — Text sticker (fonts, colors, sparkles)\n` +
    `  /txts — Catalog of 30+ text design styles\n` +
    `  /fx <filter> — Visual FX (glitch, neon, gold, cyber...)\n` +
    `  /ani <prompt> — Animate photo/sticker/GIF into video sticker\n` +
    `  /anistyles — Catalog of 25+ animation presets\n` +
    `  /faceswap [template] — 29+ meme poster templates\n` +
    `  /faceswap list — List all faceswap templates\n` +
    `  /emoji <word> — Large vector emoji sticker\n` +
    `  /dubu <emoji> — Cartoon Dubu sticker\n` +
    `  /gif <query> — WebM animated GIF sticker\n` +
    `  /tnr <query> — Tenor animated sticker\n` +
    `  /write <text> — Handwritten notebook photo\n` +
    `  /reel <url> — Instagram Reel & post video downloader\n` +
    `  /yt <url> — YouTube Shorts & video downloader\n` +
    `  /kang [emoji] — Steal photo/video/GIF into personal pack\n` +
    `  /clonekang — Clone entire replied sticker pack\n` +
    `  /shrink [percent] — Resize sticker to mini size\n` +
    `  /shrinkpack [percent] — Resize entire pack to mini pack\n` +
    `  /emojikang [emoji] — Kang custom Telegram emoji\n` +
    `  /emojipack — Clone custom emoji pack\n` +
    `  /wanted [name] — Wild West Wanted poster\n\n` +
    `🎭 MEME MAKER STUDIO 2.0\n` +
    `  /mmgs <text> — Interactive Meme Studio 2.0 (buttons, layouts, styles, fonts)\n` +
    `  /mmg <text> — Top & bottom meme text on photo/sticker\n` +
    `  /mms <text> — Bottom caption meme text on photo\n` +
    `  /meme — AI generated meme punchlines from chat\n\n` +
    `🗣️ AI CHAT & BRAIN\n` +
    `  /gpt <msg> — Chat with Paw Paw thinking brain\n` +
    `  /chatmode [mode] — Switch between 21 AI personas\n` +
    `  /chatmode on|off — Toggle auto group reply (Admin)\n` +
    `  /genremode on|off — Rotating genre chat mode\n` +
    `  /echo @user <text> — Style clone: rewrite text in user's style\n` +
    `  /echo_optout — Opt-out from style cloning\n` +
    `  /groupbrain — Group collective personality & psychology report\n` +
    `  /remember <fact> — Teach Paw Paw a memory about you\n` +
    `  /forget <fact> — Delete a learned memory\n` +
    `  /memories — Show your active learned memories\n` +
    `  /groupmemory — View group learned memory profile\n` +
    `  /pawmood [mood] — Set temporary group mood flavor\n` +
    `  /roast [@user] — Savage personalized roast\n` +
    `  /clear /reset — Clear conversation context\n\n` +
    `🎮 FUN ZONE\n` +
    `  /rizz [@user] — Smooth pickup lines\n` +
    `  /shayari [type] — AI Hindi/Urdu Shayari\n` +
    `  /8ball <q> — Sarcastic Magic 8 Ball\n` +
    `  /quote [text] — Elegant glassmorphic quote card\n` +
    `  /q [color] [count] — Quotly Telegram message bubble\n` +
    `  /qtop /qrand /qcolor — Quotly rankings & color tools\n` +
    `  /datingbio @user — Tinder style dating bio for user\n` +
    `  /dare — Spicy group member dares\n` +
    `  /story — AI group crossover story\n` +
    `  /rap — Group rap battle & diss track\n` +
    `  /vibe — Group vibe check & mood meter\n` +
    `  /random — Surprise random sticker card\n\n` +
    `💕 RELATIONSHIPS\n` +
    `  /ship @u1 @u2 — Compatibility score & ship report\n` +
    `  /crush — Secret crush of the day\n` +
    `  /mkk — Marry, Kiss, Kill game\n` +
    `  /couple — 20-hour best couple with timer\n` +
    `  /lovequote — Romantic AI love quotes\n` +
    `  /flirt — Flirty pickup lines\n` +
    `  /loveadvice — AI relationship advice\n` +
    `  /valentine — Valentine message generator\n\n` +
    `🛡️ MODERATION & SHIELD\n` +
    `  /mod — Interactive Admin Moderation panel\n` +
    `  /ban /dban /tban — Ban member (temporary/delete)\n` +
    `  /unban — Unban member\n` +
    `  /mute /dmute /tmute — Mute member (temporary/delete)\n` +
    `  /unmute — Unmute member\n` +
    `  /kick /dkick — Kick member from group\n` +
    `  /warn /dwarn /warns — Warning system\n` +
    `  /resetwarns — Clear member warnings\n` +
    `  /pin /unpin /unpinall — Pin management\n` +
    `  /purge /del — Delete messages\n` +
    `  /rem <n> — Clean last N bot messages (No admin needed!)\n` +
    `  /save #name <text> — Save group note\n` +
    `  #name /notes /clearnote — Notes system\n` +
    `  /rules /setrules /clearrules — Rules system\n\n` +
    `📢 ENGAGEMENT & GROUP TOOLS\n` +
    `  /leaderboard — Daily top 10 active chatters\n` +
    `  /mycount — Your daily + lifetime message count\n` +
    `  /roulette on|off|smart — Emoji reaction roulette\n` +
    `  /all /everyone [msg] — Tag all members (Admin)\n` +
    `  /unreg /reg — Opt-out / Opt-in to tagall mentions\n` +
    `  /afk [reason] — AFK status with auto-replies\n` +
    `  /commentary — Cricket/IPL style group commentary\n` +
    `  /judge — Kalesh dispute arbitrator\n` +
    `  /pepe — Squad review & caricature rating\n` +
    `  /wrap — Spotify-style Group Wrapped card\n` +
    `  /stats — Group activity dashboard & mood telemetry\n` +
    `  /support <issue> — Open live support ticket\n\n` +
    `🧠 PSYCHO MODE\n` +
    `  /psycho @user — AI psychological breakdown (no limits)\n` +
    `  /expose @user — Dark investigative expose\n` +
    `  /fakechat @u1: msg | @u2: msg — Fake chat bubble sticker\n\n` +
    `🎵 VOICE & DEV TOOLS\n` +
    `  /voice <text> — TTS voice note (28+ voices)\n` +
    `  /voices — List all 28+ TTS voices\n` +
    `  /run <code> — Run JS/TS code securely\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `💡 Tip: Tap any category button below to explore with interactive buttons!`
  );
}
