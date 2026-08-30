import { InlineKeyboard } from "grammy";

// ═══════════════════════════════════════
//  MAIN MENU — Clean 3x2 Category Grid
// ═══════════════════════════════════════
import { isOwner } from "../config.js";

export function mainMenuKeyboard(userId?: number) {
  const kb = new InlineKeyboard()
    .text("🎨 Image & Sticker", "cat:image")
    .text("🎭 Meme", "cat:meme")
    .row()
    .text("🗣️ AI Chat & Brain", "cat:chat")
    .text("🎮 Fun Zone", "cat:fun")
    .row()
    .text("💕 Relationship", "cat:relationship")
    .text("📢 Engagement", "cat:engagement")
    .row()
    .text("🛡️ Mod & Shield", "cat:mod")
    .text("📊 Group Wrapped", "menu:wrap")
    .row()
    .text("🎵 Voice", "cat:voice")
    .text("💻 Dev Tools", "cat:devtools")
    .row()
    .text("🧠 Psycho", "cat:psycho")
    .text("⚙️ Settings & Help", "cat:settings")
    .row()
    .url("🆘 Live Support", "https://t.me/Pratik8901");

  if (isOwner(userId)) {
    kb.row().text("👑 Admin Panel", "menu:admin");
  }

  return kb;
}

// ═══════════════════════════════════════
//  CATEGORY SUB-MENUS
// ═══════════════════════════════════════
export function imageMenuKeyboard() {
  return new InlineKeyboard()
    .text("🎨 Generate Image", "menu:gen")
    .text("🎬 Animate (/ani)", "menu:ani")
    .row()
    .text("🎭 Ani Styles (/anistyles)", "menu:anistyles")
    .text("✏️ Text Sticker", "menu:txt")
    .row()
    .text("🎨 30+ Text Styles", "menu:txts")
    .text("✍️ Handwritten (/write)", "menu:write")
    .row()
    .text("✨ Visual FX (/fx)", "menu:fx")
    .text("🚗 Emoji Sticker", "menu:emoji")
    .row()
    .text("🐻 Dubu Sticker", "menu:dubu")
    .text("🎬 Tenor GIF (/tnr)", "menu:tnr")
    .row()
    .text("📹 Instagram (/reel)", "menu:reel")
    .text("🎥 YouTube (/yt)", "menu:yt")
    .row()
    .text("📎 Kang Sticker", "menu:kang")
    .text("📋 Clone Pack", "menu:clonekang")
    .row()
    .text("📏 Mini Sticker (/shrink)", "menu:shrink")
    .text("📦 Mini Pack (/shrinkpack)", "menu:shrinkpack")
    .row()
    .text("✨ Emoji Kang (/ek)", "menu:emojikang")
    .text("📦 Emoji Pack (/ep)", "menu:emojipack")
    .row()
    .text("🤠 Wanted Poster", "menu:wanted")
    .text("🎭 FaceSwap", "menu:faceswap")
    .row()
    .text("✂️ Remove BG (/rmbg)", "menu:rmbg")
    .text("🎬 Video BG (/rmvg)", "menu:rmvg")
    .row()
    .text("🌐 Web Screenshot (/ss)", "menu:ss")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function memeMenuKeyboard() {
  return new InlineKeyboard()
    .text("📸 Photo Meme (/mmf /mms)", "menu:meme_photo")
    .row()
    .text("🤖 AI Meme Text (/meme)", "menu:meme_ai")
    .text("🤠 Wanted Poster", "menu:wanted")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function wrapMenuKeyboard(period: "daily" | "weekly" | "monthly" | "all" = "daily", groupId: number) {
  const isDaily = period === "daily";
  const isWeekly = period === "weekly";
  const isMonthly = period === "monthly";
  const isAll = period === "all";

  return new InlineKeyboard()
    .text(isDaily ? "✅ Daily" : "☀️ Daily", `cat:wrap:daily:${groupId}`)
    .text(isWeekly ? "✅ Weekly" : "📅 Weekly", `cat:wrap:weekly:${groupId}`)
    .row()
    .text(isMonthly ? "✅ Monthly" : "📆 Monthly", `cat:wrap:monthly:${groupId}`)
    .text(isAll ? "✅ All-Time" : "🗓️ All-Time", `cat:wrap:all:${groupId}`)
    .row()
    .url("🐱 Add Paw Paw to Group", "https://t.me/PawPawKitten_bot?startgroup=true");
}

export function wrapGroupSelectKeyboard(groups: { chat_id: number; title: string }[]) {
  const kb = new InlineKeyboard();
  groups.forEach((g) => {
    const title = g.title.length > 25 ? g.title.substring(0, 23) + "..." : g.title;
    kb.text(`👥 ${title}`, `cat:wrap:all:${g.chat_id}`).row();
  });
  kb.text("⬅️ Main Menu", "menu:back");
  return kb;
}

export function chatMenuKeyboard() {
  return new InlineKeyboard()
    .text("🗣️ Chat with Paw Paw", "menu:gpt")
    .text("🎭 21 Chat Modes", "menu:chatmode")
    .row()
    .text("🗣️ Style Clone (/echo)", "menu:echo")
    .text("🧠 Group Brain (/gbrain)", "menu:groupbrain")
    .row()
    .text("🧠 My Memories", "menu:memories")
    .text("💡 Teach Memory (/remember)", "menu:remember")
    .row()
    .text("👥 Group Memory", "menu:groupmemory")
    .text("🐾 Bot Mood (/pawmood)", "menu:pawmood")
    .row()
    .text("🔥 Roast Someone", "menu:roast")
    .text("🧹 Clear Memory", "menu:clear")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function funMenuKeyboard() {
  return new InlineKeyboard()
    .text("💝 Rizz", "menu:rizz")
    .text("📜 Shayari", "menu:shayari")
    .row()
    .text("🎱 8ball", "menu:8ball")
    .text("💬 Quote Card", "menu:quote")
    .row()
    .text("💬 Quotly Sticker (/q)", "menu:q")
    .text("📱 Dating Bio", "menu:datingbio")
    .row()
    .text("🎯 Dare", "menu:dare")
    .text("📖 Story", "menu:story")
    .row()
    .text("🎤 Rap", "menu:rap")
    .text("🌡️ Vibe Check", "menu:vibe")
    .row()
    .text("🗣️ Style Clone (/echo)", "menu:echo")
    .text("🧠 Group Brain", "menu:groupbrain")
    .row()
    .text("🎲 Surprise Me", "menu:random")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function modMenuKeyboard() {
  return new InlineKeyboard()
    .text("🛡️ Open Mod Panel (/mod)", "mod:main")
    .row()
    .text("🔨 Ban & Kick (/ban /kick)", "menu:ban")
    .text("🔇 Mute (/mute)", "menu:mute")
    .row()
    .text("⚠️ Warn System (/warn)", "menu:warn")
    .text("📌 Pin Messages (/pin)", "menu:pin")
    .row()
    .text("🧹 Purge & Del (/purge)", "menu:purge")
    .text("🗑️ Bot Clean (/rem)", "menu:rem")
    .row()
    .text("📝 Group Notes (/notes)", "menu:notes")
    .text("📜 Group Rules (/rules)", "menu:rules")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function groupMenuKeyboard() {
  return new InlineKeyboard()
    .text("📝 IPL Commentary", "menu:commentary")
    .text("🧠 Group Brain", "menu:groupbrain")
    .row()
    .text("⚖️ Kalesh Judge", "menu:judge")
    .text("🐱 Squad Review", "menu:pepe")
    .row()
    .text("🚶 AFK", "menu:afk")
    .text("📊 Group Wrapped", "menu:wrap")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function voiceMenuKeyboard() {
  return new InlineKeyboard()
    .text("🔊 Voice TTS (/voice)", "menu:voice")
    .row()
    .text("📋 List 28+ Voices (/voices)", "menu:voices")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function devtoolsMenuKeyboard() {
  return new InlineKeyboard()
    .text("▶️ Run Code (/run)", "menu:run")
    .text("🌐 Web Screenshot (/ss)", "menu:ss")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function psychoMenuKeyboard() {
  return new InlineKeyboard()
    .text("🧠 Psycho Profile (/psycho)", "menu:psycho")
    .row()
    .text("🔍 Dark Expose (/expose)", "menu:expose")
    .row()
    .text("💬 Fake Chat Bubble (/fakechat)", "menu:fakechat")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function relationshipMenuKeyboard() {
  return new InlineKeyboard()
    .text("💘 Ship Two Users", "menu:ship")
    .text("💗 Random Crush", "menu:crush")
    .row()
    .text("💔 Marry Kiss Kill", "menu:mkk")
    .text("💑 Best Couple", "menu:couple")
    .row()
    .text("💌 AI Love Quote", "menu:lovequote")
    .text("😏 Flirty Line", "menu:flirt")
    .row()
    .text("❤️ Love Advice", "menu:loveadvice")
    .text("💝 Valentine Msg", "menu:valentine")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function engagementMenuKeyboard() {
  return new InlineKeyboard()
    .text("📊 Leaderboard (/leaderboard)", "menu:leaderboard")
    .text("📈 My Count (/mycount)", "menu:mycount")
    .row()
    .text("🎰 Reaction Roulette (/roulette)", "menu:roulette")
    .row()
    .text("📢 Tag Everyone (/all)", "menu:tagall")
    .row()
    .text("🙅 Opt-Out Tag (/unreg)", "menu:unreg")
    .text("🙋 Opt-In Tag (/reg)", "menu:reg")
    .row()
    .text("🆘 Support Ticket (/support)", "menu:support")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function settingsMenuKeyboard() {
  return new InlineKeyboard()
    .text("⚡ ON/OFF Toggle", "menu:toggle")
    .text("🌐 Language", "menu:language")
    .row()
    .text("🤖 Chatbot Mode", "menu:chatmode")
    .text("➕ Add to Group", "menu:addgroup")
    .row()
    .url("💬 Contact Support", "https://t.me/Pratik8901")
    .row()
    .text("❓ All Commands", "menu:help")
    .row()
    .text("⬅️ Main Menu", "menu:back");
}

export function languageToggleKeyboard(currentLang: string) {
  const kb = new InlineKeyboard();
  if (currentLang === "en") {
    kb.text("🇮🇳 Switch to Hinglish", "toggle_lang:hi");
  } else {
    kb.text("🇬🇧 Switch to English", "toggle_lang:en");
  }
  kb.row()
    .text("⬅️ Back", "cat:settings")
    .text("🏠 Menu", "menu:back");
  return kb;
}

export function toggleChatbotKeyboard(isActive: boolean) {
  const kb = new InlineKeyboard();
  if (isActive) {
    kb.text("🔕 Disable Chatbot", "toggle_chatbot:disable");
  } else {
    kb.text("🔔 Enable Chatbot", "toggle_chatbot:enable");
  }
  kb.row()
    .text("⬅️ Back", "cat:settings")
    .text("🏠 Menu", "menu:back");
  return kb;
}

// ═══════════════════════════════════════
//  BACK BUTTONS
// ═══════════════════════════════════════
export function backToMenuKeyboard() {
  return new InlineKeyboard().text("⬅️ Back to Menu", "menu:back");
}

export function backToCategoryKeyboard(category: string) {
  return new InlineKeyboard()
    .text("⬅️ Back", `cat:${category}`)
    .text("🏠 Menu", "menu:back");
}

export function toggleKeyboard(isActive: boolean) {
  const kb = new InlineKeyboard();
  if (isActive) {
    kb.text("🔕 Disable Bot", "toggle:disable");
  } else {
    kb.text("🔔 Enable Bot", "toggle:enable");
  }
  kb.row()
    .text("⬅️ Back", "cat:settings")
    .text("🏠 Menu", "menu:back");
  return kb;
}

// ═══════════════════════════════════════
//  POST-ACTION KEYBOARDS
// ═══════════════════════════════════════
export function afterGenKeyboard() {
  return new InlineKeyboard()
    .text("🖼️ Sticker", "action:sticker")
    .text("🔄 Regenerate", "action:regenerate")
    .row()
    .text("📝 Show Prompt", "action:showprompt")
    .text("🏠 Menu", "menu:back");
}

export function afterStickerKeyboard() {
  return new InlineKeyboard()
    .text("🎨 New Image", "action:newimage")
    .text("🏠 Menu", "menu:back");
}

export function afterCommentaryKeyboard() {
  return new InlineKeyboard()
    .text("🔄 Another", "action:commentary")
    .text("🏠 Menu", "menu:back");
}

export function afterJudgeKeyboard() {
  return new InlineKeyboard()
    .text("⚖️ Re-Judge", "action:judge")
    .text("🏠 Menu", "menu:back");
}

export function afterPepeKeyboard() {
  return new InlineKeyboard()
    .text("🐱 Again", "action:pepe")
    .text("🏠 Menu", "menu:back");
}

export function afterMemeKeyboard() {
  return new InlineKeyboard()
    .text("🎭 Another", "action:meme")
    .text("🏠 Menu", "menu:back");
}

export function afterMemeMakerKeyboard() {
  return new InlineKeyboard()
    .text("🖼️ Sticker", "action:sticker")
    .text("🏠 Menu", "menu:back");
}

export function afterWriteKeyboard() {
  return new InlineKeyboard()
    .text("🔄 Regenerate", "action:write:regenerate")
    .text("🖋️ New Ink", "action:write:ink")
    .row()
    .text("🏠 Menu", "menu:back");
}
