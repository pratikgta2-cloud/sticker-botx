import type { Context } from "grammy";
import type { InlineQueryResultArticle } from "grammy/types";
import { REACTION_CATEGORIES, REACTION_TITLES } from "../services/waifu.js";

export interface InlineCmdDef {
  cmd: string;
  category: "image" | "meme" | "chat" | "fun" | "waifu" | "relationship" | "engagement" | "mod" | "voice" | "devtools" | "psycho";
  categoryLabel: string;
  title: string;
  description: string;
  messageText: (arg?: string) => string;
}

export const INLINE_COMMANDS: InlineCmdDef[] = [
  // 🎨 IMAGE & STICKER
  { cmd: "gen", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎨 AI Image Generator (/gen)", description: "Flux / Pollinations AI text-to-image", messageText: (q) => `/gen ${q || "a cute cinematic cat in neon city"}` },
  { cmd: "gen1", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🖼️ Convert Image to Sticker (/gen1)", description: "Convert last generated image to sticker", messageText: () => `/gen1` },
  { cmd: "txt", category: "image", categoryLabel: "🎨 Image & Sticker", title: "✏️ Text Sticker Maker (/txt)", description: "Custom typography sticker (75+ styles, 190+ fonts)", messageText: (q) => `/txt ${q || "Hello World"}` },
  { cmd: "txts", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎨 40+ Text Design Styles (/txts)", description: "Catalog of typography styles and fonts", messageText: () => `/txts` },
  { cmd: "ani", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎬 Video Sticker Animator (/ani)", description: "Animate photo/sticker/GIF into video sticker", messageText: (q) => `/ani ${q || "neon pulse glow"}` },
  { cmd: "anistyles", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎭 Animation Presets (/anistyles)", description: "25+ director animation presets (sigma, rage, vaporwave...)", messageText: () => `/anistyles` },
  { cmd: "mirror", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🪞 Mirror Animated Sticker (/ani mirror)", description: "Mirror flip animation — left/right/up/down, transparency kept", messageText: (q) => `/ani mirror ${q || "left"}` },
  { cmd: "rotate", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🔄 360° Rotate Animated Sticker (/ani rotate)", description: "Full 360 degree spin animation, no background change", messageText: (q) => `/ani rotate360 ${q || "fast"}`.trim() },
  { cmd: "upscale", category: "image", categoryLabel: "🎨 Image & Sticker", title: "✨ AI Image Upscaler (/upscale)", description: "2x/4x/8x Real-ESRGAN GPU HD upscaling", messageText: (q) => `/upscale ${q || "4x"}` },
  { cmd: "rmbg", category: "image", categoryLabel: "🎨 Image & Sticker", title: "✂️ Remove Background (/rmbg)", description: "AI background remover for photo or sticker", messageText: () => `/rmbg` },
  { cmd: "emoji", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🚗 Emoji Sticker Maker (/emoji)", description: "Vector emoji sticker from word", messageText: (q) => `/emoji ${q || "cat"}` },
  { cmd: "dubu", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🐻 Cartoon Dubu Sticker (/dubu)", description: "Cute cartoon character sticker", messageText: (q) => `/dubu ${q || "love"}` },
  { cmd: "gif", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎬 WebM Animated GIF (/gif)", description: "Search & generate animated WebM sticker loops", messageText: (q) => `/gif ${q || "cat dance"}` },
  { cmd: "tnr", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎬 Tenor GIF Search (/tnr)", description: "Tenor animated stickers search", messageText: (q) => `/tnr ${q || "laugh"}` },
  { cmd: "write", category: "image", categoryLabel: "🎨 Image & Sticker", title: "✍️ Handwritten Notebook (/write)", description: "Realistic handwritten notebook page photo", messageText: (q) => `/write ${q || "My notes for today..."}` },
  { cmd: "reel", category: "image", categoryLabel: "🎨 Image & Sticker", title: "📹 Instagram Downloader (/reel)", description: "Full quality Instagram video download", messageText: (q) => `/reel ${q || "https://www.instagram.com/reel/..."}` },
  { cmd: "yt", category: "image", categoryLabel: "🎨 Image & Sticker", title: "🎥 YouTube Downloader (/yt)", description: "YouTube Shorts & video downloader", messageText: (q) => `/yt ${q || "https://youtube.com/shorts/..."}` },
  { cmd: "kang", category: "image", categoryLabel: "🎨 Image & Sticker", title: "📎 Kang to Sticker Pack (/kang)", description: "Steal replied media into your personal sticker pack", messageText: (q) => `/kang ${q || "🐱"}` },
  { cmd: "clonekang", category: "image", categoryLabel: "🎨 Image & Sticker", title: "📋 Clone Entire Sticker Pack (/clonekang)", description: "Clone all stickers of replied pack into yours", messageText: () => `/clonekang` },
  { cmd: "shrink", category: "image", categoryLabel: "🎨 Image & Sticker", title: "📏 Mini Sticker Resizer (/shrink)", description: "Shrink replied sticker to mini size", messageText: (q) => `/shrink ${q || "50"}` },
  { cmd: "shrinkpack", category: "image", categoryLabel: "🎨 Image & Sticker", title: "📦 Mini Pack Generator (/shrinkpack)", description: "Shrink entire sticker pack into mini pack", messageText: (q) => `/shrinkpack ${q || "50"}` },
  { cmd: "emojikang", category: "image", categoryLabel: "🎨 Image & Sticker", title: "✨ Kang Premium Emoji (/ek)", description: "Convert premium Telegram emoji to regular sticker", messageText: () => `/emojikang` },
  { cmd: "emojipack", category: "image", categoryLabel: "🎨 Image & Sticker", title: "📦 Clone Emoji Pack (/ep)", description: "Clone premium custom emoji pack as sticker pack", messageText: () => `/emojipack` },

  // 🎭 MEME MAKER
  { cmd: "mmfs", category: "meme", categoryLabel: "🎭 Meme Studio", title: "🎛️ Meme Studio 2.0 (/mmfs)", description: "Interactive Meme Studio with layouts, fonts & live buttons", messageText: (q) => `/mmfs ${q || "When the code works on first run"}` },
  { cmd: "mmf", category: "meme", categoryLabel: "🎭 Meme Studio", title: "📸 Top & Bottom Meme (/mmf)", description: "Classic meme text on replied photo or sticker", messageText: (q) => `/mmf ${q || "TOP TEXT | BOTTOM TEXT"}` },
  { cmd: "mms", category: "meme", categoryLabel: "🎭 Meme Studio", title: "💬 Bottom Caption Meme (/mms)", description: "Caption meme text on photo", messageText: (q) => `/mms ${q || "POV: Me debugging at 3am"}` },
  { cmd: "meme", category: "meme", categoryLabel: "🎭 Meme Studio", title: "🤖 AI Meme Punchlines (/meme)", description: "Auto-generate hilarious meme captions from group chat", messageText: () => `/meme` },

  // 🗣️ AI CHAT & BRAIN
  { cmd: "gpt", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🗣️ Chat with Paw Paw (/gpt)", description: "Smart conversational AI brain & questions", messageText: (q) => `/gpt ${q || "tell me something interesting"}` },
  { cmd: "solve", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🧩 Game & Puzzle Solver (/solve)", description: "Solve riddles, quizzes & game screens from photo or text", messageText: (q) => `/solve ${q || "solve this puzzle"}` },
  { cmd: "chatmode", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🎭 21 AI Personas (/chatmode)", description: "Switch bot persona or toggle group replies", messageText: (q) => `/chatmode ${q || ""}`.trim() },
  { cmd: "genremode", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🔄 Rotating Genre Mode (/genremode)", description: "Toggle dynamic rotating genre chat mode", messageText: (q) => `/genremode ${q || "on"}` },
  { cmd: "groupbrain", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🧠 Group Brain Report (/groupbrain)", description: "Collective group personality, traits & vibe report", messageText: () => `/groupbrain` },
  { cmd: "remember", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "💡 Teach Memory (/remember)", description: "Save personal memory in Paw Paw neural memory", messageText: (q) => `/remember ${q || "My birthday is on 15th August"}` },
  { cmd: "memories", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🧠 View Saved Memories (/memories)", description: "Show your active learned personal memories", messageText: () => `/memories` },
  { cmd: "clear_memory", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🧹 Delete All Memories (/clear_memory)", description: "Wipe all your saved personal memories", messageText: () => `/clear_memory` },
  { cmd: "groupmemory", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "👥 Group Collective Memory (/groupmemory)", description: "View learned memory profile of this group", messageText: () => `/groupmemory` },
  { cmd: "forgetgroup", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🔄 Reset Group Memory (/forgetgroup)", description: "Reset group collective memory profile", messageText: () => `/forgetgroup` },
  { cmd: "pawmood", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🐾 Set Bot Mood (/pawmood)", description: "Temporary group mood flavor (savage, flirty, sigma...)", messageText: (q) => `/pawmood ${q || "savage"}` },
  { cmd: "roast", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🔥 Savage Roast (/roast)", description: "Savage AI roast for replied message or member", messageText: (q) => `/roast ${q || ""}`.trim() },
  { cmd: "clear", category: "chat", categoryLabel: "🗣️ AI Chat & Brain", title: "🧹 Clear Chat Memory (/clear)", description: "Reset recent conversation context in chat", messageText: () => `/clear` },

  // 🎮 FUN ZONE
  { cmd: "rizz", category: "fun", categoryLabel: "🎮 Fun Zone", title: "💝 Rizz Pickup Line (/rizz)", description: "Smooth personalized AI pickup lines", messageText: (q) => `/rizz ${q || ""}`.trim() },
  { cmd: "shayari", category: "fun", categoryLabel: "🎮 Fun Zone", title: "📜 AI Shayari (/shayari)", description: "Romantic, savage, sad or funny Hindi/Urdu Shayari", messageText: (q) => `/shayari ${q || "romantic"}` },
  { cmd: "quote", category: "fun", categoryLabel: "🎮 Fun Zone", title: "💬 Glassmorphic Quote Card (/quote)", description: "Elegant quote card sticker with background", messageText: (q) => `/quote ${q || "Stay humble, work hard."}` },
  { cmd: "q", category: "fun", categoryLabel: "🎮 Fun Zone", title: "💬 Quotly Message Bubble (/q)", description: "Turn message into styled Telegram quote sticker", messageText: (q) => `/q ${q || ""}`.trim() },
  { cmd: "qr", category: "fun", categoryLabel: "🎮 Fun Zone", title: "💬 Quotly Reply Chain (/qr)", description: "Quotly quote including replied message context", messageText: (q) => `/qr ${q || ""}`.trim() },
  { cmd: "qf", category: "fun", categoryLabel: "🎮 Fun Zone", title: "💬 Quotly Fake Quote (/qf)", description: "Fake quote bubble on replied user", messageText: (q) => `/qf ${q || "I agree with everything!"}` },
  { cmd: "qtrf", category: "fun", categoryLabel: "🎮 Fun Zone", title: "💬 Quotly Fake + Reply (/qtrf)", description: "Fake quote with reply chain included", messageText: (q) => `/qtrf ${q || "Sure, no problem!"}` },
  { cmd: "qtop", category: "fun", categoryLabel: "🎮 Fun Zone", title: "🏆 Top Quoted Members (/qtop)", description: "Group Quotly leaderboard", messageText: () => `/qtop` },
  { cmd: "qrand", category: "fun", categoryLabel: "🎮 Fun Zone", title: "🎲 Random Saved Quote (/qrand)", description: "Send random saved quote from group history", messageText: () => `/qrand` },
  { cmd: "dare", category: "fun", categoryLabel: "🎮 Fun Zone", title: "🎯 Spicy Dare (/dare)", description: "Random fun dare for active group members", messageText: () => `/dare` },
  { cmd: "rap", category: "fun", categoryLabel: "🎮 Fun Zone", title: "🎤 Group Rap Diss Track (/rap)", description: "Rap battle & group diss track", messageText: () => `/rap` },
  { cmd: "vibe", category: "fun", categoryLabel: "🎮 Fun Zone", title: "🌡️ Group Vibe Check (/vibe)", description: "Group mood meter & energy analysis", messageText: () => `/vibe` },
  { cmd: "random", category: "fun", categoryLabel: "🎮 Fun Zone", title: "🎲 Surprise Me (/random)", description: "Random card or sticker from collection", messageText: () => `/random` },

  // 🌸 ANIME REACTIONS
  { cmd: "waifu", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "🌸 Anime Reaction GIF (/waifu)", description: "Random anime reaction GIF / sticker", messageText: () => `/waifu` },
  { cmd: "hug", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "🤗 Anime Hug (/hug)", description: "Send warm anime hug", messageText: () => `/hug` },
  { cmd: "pat", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "👋 Anime Headpat (/pat)", description: "Send gentle headpat", messageText: () => `/pat` },
  { cmd: "kiss", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "💋 Anime Kiss (/kiss)", description: "Send sweet anime kiss", messageText: () => `/kiss` },
  { cmd: "cuddle", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "🥰 Anime Cuddle (/cuddle)", description: "Send cozy cuddle", messageText: () => `/cuddle` },
  { cmd: "slap", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "💢 Anime Slap (/slap)", description: "Send anime slap", messageText: () => `/slap` },
  { cmd: "bonk", category: "waifu", categoryLabel: "🌸 Anime Reactions", title: "🔨 Anime Bonk (/bonk)", description: "Send to horny jail with bonk", messageText: () => `/bonk` },

  // 💕 RELATIONSHIPS
  { cmd: "ship", category: "relationship", categoryLabel: "💕 Relationships", title: "💕 Love Compatibility (/ship)", description: "Ship two users to calculate love score", messageText: (q) => `/ship ${q || "@user1 @user2"}` },
  { cmd: "crush", category: "relationship", categoryLabel: "💕 Relationships", title: "💘 Crush of the Day (/crush)", description: "Find your secret random crush in group", messageText: () => `/crush` },
  { cmd: "mkk", category: "relationship", categoryLabel: "💕 Relationships", title: "💍 Marry, Kiss, Kill (/mkk)", description: "Interactive Marry, Kiss, Kill game", messageText: () => `/mkk` },
  { cmd: "couple", category: "relationship", categoryLabel: "💕 Relationships", title: "👑 Best Couple of the Day (/couple)", description: "20-hour couple countdown timer", messageText: () => `/couple` },
  { cmd: "lovequote", category: "relationship", categoryLabel: "💕 Relationships", title: "💌 AI Love Quote (/lovequote)", description: "Generate romantic love quote", messageText: () => `/lovequote` },
  { cmd: "flirt", category: "relationship", categoryLabel: "💕 Relationships", title: "🔥 Flirty Pickup Line (/flirt)", description: "Generate flirty romantic lines", messageText: () => `/flirt` },
  { cmd: "loveadvice", category: "relationship", categoryLabel: "💕 Relationships", title: "💡 Relationship Advice (/loveadvice)", description: "Get AI dating & relationship guidance", messageText: () => `/loveadvice` },
  { cmd: "valentine", category: "relationship", categoryLabel: "💕 Relationships", title: "💝 Valentine Message (/valentine)", description: "Romantic Valentine message generator", messageText: () => `/valentine` },

  // 📢 GROUP ENGAGEMENT
  { cmd: "leaderboard", category: "engagement", categoryLabel: "📢 Group Tools", title: "📊 Daily Leaderboard (/leaderboard)", description: "Top 10 most active chatters today", messageText: () => `/leaderboard` },
  { cmd: "mycount", category: "engagement", categoryLabel: "📢 Group Tools", title: "🔢 My Message Count (/mycount)", description: "Check your daily and lifetime message count", messageText: () => `/mycount` },
  { cmd: "roulette", category: "engagement", categoryLabel: "📢 Group Tools", title: "🎰 Emoji Roulette (/roulette)", description: "Toggle emoji reaction roulette on|off|smart", messageText: (q) => `/roulette ${q || "on"}` },
  { cmd: "all", category: "engagement", categoryLabel: "📢 Group Tools", title: "📢 Tag Everyone (/all)", description: "Mention all members in the group (Admin)", messageText: (q) => `/all ${q || "Attention everyone! 🚨"}` },
  { cmd: "qall", category: "engagement", categoryLabel: "📢 Group Tools", title: "🔕 Toggle Tag All (/qall)", description: "Enable or disable /all mentions in group (Admin)", messageText: () => `/qall` },
  { cmd: "unreg", category: "engagement", categoryLabel: "📢 Group Tools", title: "🚫 Opt-out Tag All (/unreg)", description: "Opt-out from getting tagged in /all mentions", messageText: () => `/unreg` },
  { cmd: "reg", category: "engagement", categoryLabel: "📢 Group Tools", title: "✅ Opt-in Tag All (/reg)", description: "Opt-in back to getting tagged in /all", messageText: () => `/reg` },
  { cmd: "afk", category: "engagement", categoryLabel: "📢 Group Tools", title: "🚶 AFK Status (/afk)", description: "Set Away From Keyboard with auto-replies", messageText: (q) => `/afk ${q || "Sleeping 💤"}` },
  { cmd: "commentary", category: "engagement", categoryLabel: "📢 Group Tools", title: "🏏 IPL Commentary (/commentary)", description: "Live cricket-style chat commentary", messageText: () => `/commentary` },
  { cmd: "judge", category: "engagement", categoryLabel: "📢 Group Tools", title: "⚖️ Kalesh Judge (/judge)", description: "Settle dispute with AI arbitration", messageText: () => `/judge` },
  { cmd: "wrap", category: "engagement", categoryLabel: "📢 Group Tools", title: "🎁 Group Wrapped (/wrap)", description: "Spotify-style group activity wrap card", messageText: () => `/wrap` },
  { cmd: "stats", category: "engagement", categoryLabel: "📢 Group Tools", title: "📈 Group Activity Stats (/stats)", description: "Chat activity dashboard & telemetry", messageText: () => `/stats` },
  { cmd: "support", category: "engagement", categoryLabel: "📢 Group Tools", title: "🆘 Admin Support Ticket (/support)", description: "Open live ticket with bot developers", messageText: (q) => `/support ${q || "Help needed"}` },

  // 🛡️ MODERATION & SHIELD
  { cmd: "mod", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🛡️ Interactive Mod Panel (/mod)", description: "Admin dashboard with quick moderation buttons", messageText: () => `/mod` },
  { cmd: "ban", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🔨 Ban Member (/ban)", description: "Permanently ban member from group", messageText: () => `/ban` },
  { cmd: "dban", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🔨 Ban & Delete (/dban)", description: "Ban member and delete recent messages", messageText: () => `/dban` },
  { cmd: "unban", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "✅ Unban Member (/unban)", description: "Lift ban on a group member", messageText: () => `/unban` },
  { cmd: "mute", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🔇 Mute Member (/mute)", description: "Mute member from sending messages", messageText: () => `/mute` },
  { cmd: "unmute", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🔊 Unmute Member (/unmute)", description: "Allow member to send messages again", messageText: () => `/unmute` },
  { cmd: "kick", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "👢 Kick Member (/kick)", description: "Remove member from group", messageText: () => `/kick` },
  { cmd: "warn", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "⚠️ Warn Member (/warn)", description: "Issue strike/warning to member", messageText: () => `/warn` },
  { cmd: "warns", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "⚠️ Check Warnings (/warns)", description: "View active strikes of user", messageText: () => `/warns` },
  { cmd: "resetwarns", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🔄 Reset Warnings (/resetwarns)", description: "Clear all strikes of user", messageText: () => `/resetwarns` },
  { cmd: "pin", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "📌 Pin Message (/pin)", description: "Pin replied message in chat", messageText: () => `/pin` },
  { cmd: "unpin", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "📌 Unpin Message (/unpin)", description: "Unpin pinned message", messageText: () => `/unpin` },
  { cmd: "purge", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🧹 Purge Messages (/purge)", description: "Bulk delete messages from replied to now", messageText: () => `/purge` },
  { cmd: "del", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🗑️ Delete Message (/del)", description: "Delete replied message", messageText: () => `/del` },
  { cmd: "rem", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "🗑️ Clean Bot Messages (/rem)", description: "Clean last N bot messages without admin needed", messageText: (q) => `/rem ${q || "10"}` },
  { cmd: "save", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "📝 Save Note (/save)", description: "Save reusable shortcut note (#notename)", messageText: (q) => `/save ${q || "#note text"}` },
  { cmd: "notes", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "📋 List Notes (/notes)", description: "List all saved notes in group", messageText: () => `/notes` },
  { cmd: "rules", category: "mod", categoryLabel: "🛡️ Mod & Shield", title: "📜 Group Rules (/rules)", description: "Display group community guidelines", messageText: () => `/rules` },

  // 🎵 VOICE & AUDIO
  { cmd: "say", category: "voice", categoryLabel: "🎵 Voice & Audio", title: "🗣️ Speak Voice Note (/say)", description: "Convert text or replied message into audio voice note", messageText: (q) => `/say ${q || "Hello! Kaise ho aap log?"}` },
  { cmd: "voice", category: "voice", categoryLabel: "🎵 Voice & Audio", title: "🔊 TTS Voice Note (/say)", description: "Synthesize speech in realistic voices (Shweta, Rachel, Adam)", messageText: (q) => `/say ${q || "Hello everyone"}` },
  { cmd: "voices", category: "voice", categoryLabel: "🎵 Voice & Audio", title: "📋 List Voices (/voices)", description: "Catalog of realistic TTS voices (Shweta, Rachel, Adam)", messageText: () => `/voices` },
  { cmd: "tr", category: "voice", categoryLabel: "🎵 Voice & Audio", title: "🎙️ Transcribe Audio (/tr)", description: "Transcribe replied audio or voice note with Whisper AI", messageText: (q) => `/tr ${q || ""}`.trim() },

  // 💻 DEV TOOLS & UTILITIES
  { cmd: "ss", category: "devtools", categoryLabel: "💻 Dev Tools", title: "🌐 Web Screenshot (/ss)", description: "Live website screenshot (mobile, fullpage, dark)", messageText: (q) => `/ss ${q || "https://google.com"}` },
  { cmd: "num", category: "devtools", categoryLabel: "💻 Dev Tools", title: "📱 Mobile Lookup (/num)", description: "Lookup mobile database records & operator info", messageText: (q) => `/num ${q || "9876543210"}` },

  // 🧠 PSYCHO MODE
  { cmd: "psycho", category: "psycho", categoryLabel: "🧠 Psycho Mode", title: "🧠 AI Psycho Profile (/psycho)", description: "Savage psychological breakdown of user", messageText: (q) => `/psycho ${q || "@user"}` },
  { cmd: "expose", category: "psycho", categoryLabel: "🧠 Psycho Mode", title: "🔍 AI Dark Expose (/expose)", description: "Investigative expose of chat secrets", messageText: (q) => `/expose ${q || "@user"}` },
  { cmd: "fakechat", category: "psycho", categoryLabel: "🧠 Psycho Mode", title: "💬 Fake Chat Sticker (/fakechat)", description: "Fake chat bubble sticker between users", messageText: (q) => `/fakechat ${q || "@u1: Hello | @u2: Hey!"}` },
];

export const CATEGORY_MAP: Record<string, InlineCmdDef["category"]> = {
  image: "image",
  images: "image",
  sticker: "image",
  stickers: "image",
  photo: "image",
  art: "image",
  draw: "image",

  meme: "meme",
  memes: "meme",
  mmf: "meme",
  mms: "meme",
  mmfs: "meme",

  ai: "chat",
  chat: "chat",
  gpt: "chat",
  brain: "chat",
  solve: "chat",
  memory: "chat",
  memories: "chat",

  fun: "fun",
  game: "fun",
  games: "fun",
  quote: "fun",
  quotly: "fun",
  rizz: "fun",
  shayari: "fun",

  waifu: "waifu",
  anime: "waifu",
  reaction: "waifu",
  reactions: "waifu",

  love: "relationship",
  relationship: "relationship",
  relationships: "relationship",
  match: "relationship",
  ship: "relationship",
  couple: "relationship",

  group: "engagement",
  engagement: "engagement",
  tools: "engagement",
  leaderboard: "engagement",
  stats: "engagement",

  mod: "mod",
  admin: "mod",
  moderation: "mod",
  shield: "mod",

  voice: "voice",
  audio: "voice",
  tts: "voice",
  speech: "voice",

  devtools: "devtools",
  lookup: "devtools",
  utility: "devtools",

  psycho: "psycho",
  expose: "psycho",
};

export const CATEGORY_DIRECTORIES = [
  { key: "image", title: "🎨 Image & Sticker Suite", desc: "Type '@bot image' — 21 tools (/gen, /txt, /upscale, /ani...)", sample: "/gen a cute cat" },
  { key: "meme", title: "🎭 Meme Maker Studio 2.0", desc: "Type '@bot meme' — /mmfs studio, /mmf, /mms, /meme", sample: "/mmfs Meme Studio" },
  { key: "chat", title: "🗣️ AI Chat & Brain", desc: "Type '@bot ai' — /gpt, /solve, /chatmode, memories & mood", sample: "/gpt hello" },
  { key: "fun", title: "🎮 Fun Zone & Quotly", desc: "Type '@bot fun' — /rizz, /shayari, /quote, /q, /dare, /rap", sample: "/quote Stay awesome" },
  { key: "waifu", title: "🌸 Anime Reactions", desc: "Type '@bot waifu' — 30+ anime reactions (/hug, /pat, /slap)", sample: "/waifu" },
  { key: "relationship", title: "💕 Relationships & Match", desc: "Type '@bot love' — /ship, /crush, /mkk, /couple, /lovequote", sample: "/ship" },
  { key: "engagement", title: "📢 Group Engagement Tools", desc: "Type '@bot group' — /leaderboard, /mycount, /all, /wrap", sample: "/leaderboard" },
  { key: "mod", title: "🛡️ Moderation & Shield", desc: "Type '@bot mod' — /mod panel, /ban, /mute, /warn, /rules", sample: "/mod" },
  { key: "voice", title: "🎵 Voice Notes & Audio", desc: "Type '@bot voice' — /say, /voice, /voices, /tr", sample: "/say Hello everyone" },
  { key: "devtools", title: "💻 Dev Tools & Utilities", desc: "Type '@bot tools' — /ss live screenshot, /num lookup", sample: "/ss https://google.com" },
  { key: "psycho", title: "🧠 Psycho & Dark Mode", desc: "Type '@bot psycho' — /psycho, /expose, /fakechat", sample: "/psycho" },
];

export async function handleInlineQuery(ctx: Context) {
  const query = ctx.inlineQuery?.query.trim() || "";

  // A. Specialized anime reactions: @bot waifu or @bot hug / pat / kiss...
  if (/^(?:waifu|reaction|hug|pat|kiss|cuddle|slap|bonk|dance|feed|bite|poke|wink|pout|smug|handhold)/i.test(query)) {
    const rawSearch = query.toLowerCase().replace(/^(?:waifu|reaction)\s*/i, "").trim();
    const matching = REACTION_CATEGORIES.filter((c) => !rawSearch || c.includes(rawSearch));
    const results: InlineQueryResultArticle[] = (matching.length > 0 ? matching : REACTION_CATEGORIES).slice(0, 25).map((cat) => {
      const meta = REACTION_TITLES[cat];
      return {
        type: "article",
        id: `waifu_${cat}_${Date.now()}_${Math.random()}`,
        title: `${meta.emoji} /${cat} (${meta.category})`,
        description: `Anime reaction: ${meta.action}`,
        input_message_content: {
          message_text: `/${cat}`,
        },
      };
    });
    await ctx.answerInlineQuery(results, { cache_time: 30 }).catch(() => {});
    return;
  }

  // B. Specialized voice note prefix: @bot say <text> or @bot voice <text>
  if (/^(?:say|speak|voice)\s+/i.test(query)) {
    const textToSpeak = query.replace(/^(?:say|speak|voice)\s+/i, "").trim();
    if (textToSpeak) {
      const results: InlineQueryResultArticle[] = [
        {
          type: "article",
          id: `inline_say_auto_${Date.now()}`,
          title: "🗣️ Natural Voice Note",
          description: `Speak: "${textToSpeak}"`,
          input_message_content: { message_text: `/say ${textToSpeak}` },
        },
        {
          type: "article",
          id: `inline_say_swara_${Date.now()}`,
          title: "🌸 Swara (Hindi Female Voice)",
          description: `Speak in Swara: "${textToSpeak}"`,
          input_message_content: { message_text: `/say swara ${textToSpeak}` },
        },
        {
          type: "article",
          id: `inline_say_madhur_${Date.now()}`,
          title: "👨 Madhur (Hindi Male Voice)",
          description: `Speak in Madhur: "${textToSpeak}"`,
          input_message_content: { message_text: `/say madhur ${textToSpeak}` },
        },
        {
          type: "article",
          id: `inline_say_cute_${Date.now()}`,
          title: "🎀 Cute Girl (Anime Voice)",
          description: `Speak in Cute Girl: "${textToSpeak}"`,
          input_message_content: { message_text: `/say cute ${textToSpeak}` },
        },
      ];
      await ctx.answerInlineQuery(results, { cache_time: 0 }).catch(() => {});
      return;
    }
  }

  // C. Specialized transcribe prefix: @bot tr or @bot transcribe
  if (/^(?:tr|v2t|transcribe|stt)\b/i.test(query)) {
    const lang = query.replace(/^(?:tr|v2t|transcribe|stt)\s*/i, "").trim();
    const results: InlineQueryResultArticle[] = [
      {
        type: "article",
        id: `inline_tr_auto_${Date.now()}`,
        title: "🎙️ Transcribe Voice Note (Auto Language)",
        description: "Transcribes replied voice note into text",
        input_message_content: { message_text: `/tr${lang ? " " + lang : ""}` },
      },
      {
        type: "article",
        id: `inline_tr_hi_${Date.now()}`,
        title: "🇮🇳 Transcribe in Hindi / Hinglish",
        description: "Force Hindi transcription",
        input_message_content: { message_text: "/tr hi" },
      },
      {
        type: "article",
        id: `inline_tr_en_${Date.now()}`,
        title: "🇬🇧 Transcribe in English",
        description: "Force English transcription",
        input_message_content: { message_text: "/tr en" },
      },
    ];
    await ctx.answerInlineQuery(results, { cache_time: 0 }).catch(() => {});
    return;
  }

  // D. EMPTY QUERY — Return categorized directories + top featured commands
  if (!query) {
    const results: InlineQueryResultArticle[] = [
      ...CATEGORY_DIRECTORIES.map((cat, idx): InlineQueryResultArticle => ({
        type: "article",
        id: `dir_${cat.key}_${idx}`,
        title: cat.title,
        description: cat.desc,
        input_message_content: {
          message_text: cat.sample,
        },
      })),
      ...INLINE_COMMANDS.filter((c) =>
        ["gen", "txt", "upscale", "mmfs", "gpt", "solve", "say", "tr", "roast", "quote", "wrap", "num", "mod", "leaderboard", "ship"].includes(c.cmd)
      ).map((c, idx): InlineQueryResultArticle => ({
        type: "article",
        id: `featured_${c.cmd}_${idx}`,
        title: c.title,
        description: `${c.categoryLabel} • ${c.description}`,
        input_message_content: {
          message_text: c.messageText(),
        },
      })),
    ];

    await ctx.answerInlineQuery(results.slice(0, 50), { cache_time: 10 }).catch(() => {});
    return;
  }

  // E. CATEGORY QUERY (e.g. "@bot image", "@bot meme", "@bot ai", "@bot mod", "@bot voice"...)
  const lowerQuery = query.toLowerCase();
  const matchedCategory = CATEGORY_MAP[lowerQuery];
  if (matchedCategory) {
    const categoryCommands = INLINE_COMMANDS.filter((c) => c.category === matchedCategory);
    const results: InlineQueryResultArticle[] = [
      {
        type: "article",
        id: `cat_header_${matchedCategory}`,
        title: `📂 Category: ${categoryCommands[0]?.categoryLabel || matchedCategory.toUpperCase()}`,
        description: `Showing all ${categoryCommands.length} commands in this category`,
        input_message_content: {
          message_text: `/help`,
        },
      },
      ...categoryCommands.map((c, idx): InlineQueryResultArticle => ({
        type: "article",
        id: `cat_item_${c.cmd}_${idx}`,
        title: c.title,
        description: c.description,
        input_message_content: {
          message_text: c.messageText(),
        },
      })),
    ];

    await ctx.answerInlineQuery(results.slice(0, 50), { cache_time: 10 }).catch(() => {});
    return;
  }

  // F. SPECIFIC COMMAND / SEARCH QUERY
  const parts = query.split(/\s+/);
  const firstWord = parts[0].toLowerCase().replace(/^\//, "");
  const remainingArg = parts.slice(1).join(" ").trim();

  const directMatch = INLINE_COMMANDS.find((c) => c.cmd === firstWord);
  const searchResults: InlineQueryResultArticle[] = [];

  // If query starts with command word e.g. "@bot upscale 4x" or "@bot num 9876..."
  if (directMatch) {
    searchResults.push({
      type: "article",
      id: `direct_${directMatch.cmd}_${Date.now()}`,
      title: directMatch.title,
      description: remainingArg ? `Execute: ${directMatch.messageText(remainingArg)}` : directMatch.description,
      input_message_content: {
        message_text: directMatch.messageText(remainingArg),
      },
    });

    if (directMatch.cmd === "upscale" && !remainingArg) {
      searchResults.push(
        {
          type: "article",
          id: `upscale_2x_${Date.now()}`,
          title: "✨ Upscale 2x HD",
          description: "Fast 2x GPU upscaling",
          input_message_content: { message_text: "/upscale 2x" },
        },
        {
          type: "article",
          id: `upscale_4x_${Date.now()}`,
          title: "✨ Upscale 4x Ultra HD",
          description: "4x Real-ESRGAN clarity",
          input_message_content: { message_text: "/upscale 4x" },
        },
        {
          type: "article",
          id: `upscale_8x_${Date.now()}`,
          title: "✨ Upscale 8x Maximum Resolution",
          description: "8x high-definition remaster",
          input_message_content: { message_text: "/upscale 8x" },
        }
      );
    }

    if (directMatch.cmd === "mirror" && !remainingArg) {
      searchResults.push(
        {
          type: "article",
          id: `mirror_left_${Date.now()}`,
          title: "🪞 Mirror Left ↔️",
          description: "Horizontal mirror flip animation",
          input_message_content: { message_text: "/ani mirror left" },
        },
        {
          type: "article",
          id: `mirror_right_${Date.now()}`,
          title: "🪞 Mirror Right ↔️",
          description: "Horizontal mirror flip animation",
          input_message_content: { message_text: "/ani mirror right" },
        },
        {
          type: "article",
          id: `mirror_up_${Date.now()}`,
          title: "🪞 Mirror Up ↕️",
          description: "Vertical mirror flip animation",
          input_message_content: { message_text: "/ani mirror up" },
        },
        {
          type: "article",
          id: `mirror_down_${Date.now()}`,
          title: "🪞 Mirror Down ↕️",
          description: "Vertical mirror flip animation",
          input_message_content: { message_text: "/ani mirror down" },
        }
      );
    }

    if (directMatch.cmd === "rotate" && !remainingArg) {
      searchResults.push(
        {
          type: "article",
          id: `rotate_cw_${Date.now()}`,
          title: "🔄 Rotate 360° Clockwise",
          description: "Full smooth 360° spin",
          input_message_content: { message_text: "/ani rotate360 fast" },
        },
        {
          type: "article",
          id: `rotate_ccw_${Date.now()}`,
          title: "🔄 Rotate 360° Anticlockwise",
          description: "Full 360° reverse spin (ulta)",
          input_message_content: { message_text: "/ani ulta rotate360" },
        },
        {
          type: "article",
          id: `rotate_slow_${Date.now()}`,
          title: "🔄 Rotate 360° Slow",
          description: "Slow cinematic full rotation",
          input_message_content: { message_text: "/ani rotate360 slow" },
        }
      );
    }
  }

  // Search across all commands by cmd, title, description, categoryLabel
  const matchingCmds = INLINE_COMMANDS.filter((c) => {
    if (directMatch && c.cmd === directMatch.cmd) return false;
    return (
      c.cmd.toLowerCase().includes(lowerQuery) ||
      c.title.toLowerCase().includes(lowerQuery) ||
      c.description.toLowerCase().includes(lowerQuery) ||
      c.categoryLabel.toLowerCase().includes(lowerQuery)
    );
  });

  for (let i = 0; i < matchingCmds.length; i++) {
    const c = matchingCmds[i];
    searchResults.push({
      type: "article",
      id: `search_${c.cmd}_${i}_${Date.now()}`,
      title: c.title,
      description: `${c.categoryLabel} • ${c.description}`,
      input_message_content: {
        message_text: c.messageText(remainingArg || undefined),
      },
    });
  }

  // Fallback dynamic action cards if no direct/fuzzy matches
  if (searchResults.length === 0) {
    searchResults.push(
      {
        type: "article",
        id: `dyn_gen_${Date.now()}`,
        title: `🎨 Generate Image: "${query}"`,
        description: `Create AI image for: ${query}`,
        input_message_content: { message_text: `/gen ${query}` },
      },
      {
        type: "article",
        id: `dyn_gpt_${Date.now()}`,
        title: `🗣️ Ask AI: "${query}"`,
        description: `Paw Paw AI response for: ${query}`,
        input_message_content: { message_text: `/gpt ${query}` },
      },
      {
        type: "article",
        id: `dyn_txt_${Date.now()}`,
        title: `✏️ Text Sticker: "${query}"`,
        description: `Custom sticker for: ${query}`,
        input_message_content: { message_text: `/txt ${query}` },
      },
      {
        type: "article",
        id: `dyn_quote_${Date.now()}`,
        title: `💬 Quote Card: "${query}"`,
        description: `Quote sticker for: ${query}`,
        input_message_content: { message_text: `/quote ${query}` },
      },
      {
        type: "article",
        id: `dyn_say_${Date.now()}`,
        title: `🗣️ Voice Note: "${query}"`,
        description: `Speak voice note: ${query}`,
        input_message_content: { message_text: `/say ${query}` },
      }
    );
  }

  await ctx.answerInlineQuery(searchResults.slice(0, 50), { cache_time: 0 }).catch(() => {});
}
