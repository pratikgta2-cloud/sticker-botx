import { Context } from "grammy";
import { getChatHistoryAsync, getLatestMessageIdForUser } from "../services/chat-history.js";
import { assembleContext } from "../services/context-builder.js";
import { generateAntiRepeatResponse } from "../services/anti-repeat.js";
import { runMemoryExtraction } from "../services/memory-engine.js";
import { ChatMessage as AiChatMessage } from "../services/ai-client.js";
import { ROAST_SYSTEM, qualityProviders } from "../services/fun-ai.js";
import { pickRoastGenre, describeGenre } from "../services/roast-genres.js";
import { getUserMessagesFromDb } from "../db/index.js";
import { getLangForContext } from "../utils/i18n.js";
import { filterProfanityAndToxicity } from "../utils/text-sanitizer.js";

const OWNER_ID = 8703900525;

const ROAST_LOADING_MSGS = [
  "🍳 Kadhai garam ho rahi hai, deep fry hone wale ho...",
  "🍲 Dhaba kitchen mein aapka order lag chuka hai...",
  "🔪 Chef ne chhuri tez kar li hai, katne ki baari...",
  "🔥 Tandoor ka taap badh raha hai, roast ready ho raha hai...",
  "🌶️ Masale aur Mirchi peesi ja rahi hai, tadka lagne wala hai..."
];

export async function roastHandler(ctx: Context) {
  const msg = ctx.message;
  const reply = msg?.reply_to_message;
  const chatId = ctx.chat?.id;

  let targetUserId: number | undefined;
  let targetName = "";
  let targetUsername = "";
  let repliedText = "";
  let explicitReplyId: number | undefined;

  // Option 1: Reply to someone
  if (reply && reply.from) {
    if (reply.from.id === ctx.me?.id || reply.from.is_bot) {
      const replyToId = reply.message_id || msg?.message_id;
      await ctx.reply("🤖 *Apne hi Masterchef Paw Paw ko fry karega?!* Main toh 5-star biryani hoon! Kisi baasi/jale huye snack ko tag karo! 😼🍲", {
        parse_mode: "Markdown",
        reply_parameters: replyToId ? { message_id: replyToId } : undefined,
      });
      return;
    }
    targetUserId = reply.from.id;
    targetName = reply.from.first_name || "Unknown";
    targetUsername = reply.from.username || "";
    repliedText = reply.text || "";
    explicitReplyId = reply.message_id;
  }

  // Option 2: Mention someone in command (e.g. /roast @username)
  if (!targetUserId && msg?.text) {
    const mentionMatch = msg.text.match(/@([a-zA-Z0-9_]{5,32})/);
    if (mentionMatch) {
      const username = mentionMatch[1].toLowerCase();
      // Try to find this user in the history logs of the chat
      if (chatId) {
        const history = await getChatHistoryAsync(chatId, 150);
        const matched = history.find((m) => m.username?.toLowerCase() === username);
        if (matched) {
          targetUserId = matched.userId;
          targetName = matched.name;
          targetUsername = matched.username || "";
        }
      }
    }
  }

  // Owner is off-limits (unless the owner is roasting himself)
  if (targetUserId === OWNER_ID && ctx.from?.id !== OWNER_ID) {
    await ctx.reply("🍲 *Mere malik ko fry karun?!* Unhi ke diye huye ration se mera kitchen chalta hai! 🐱🫡", {
      parse_mode: "Markdown",
      reply_to_message_id: explicitReplyId || msg?.message_id,
    });
    return;
  }

  // Scenario A: Resolved target (by reply or mention)
  if (targetUserId && chatId) {
    // Read extensive chat history (up to 300)
    const history = (await getChatHistoryAsync(chatId, 300)).filter((m) => m.userId !== OWNER_ID);

    // Fetch deep database history for ammo (150+ messages)
    const dbArchive = await getUserMessagesFromDb(chatId, targetUserId, 150);
    const liveMsgs = history.filter((m) => m.userId === targetUserId).map((m) => m.text);
    const pastMessages = Array.from(new Set([...dbArchive, ...liveMsgs]))
      .filter((t) => t !== repliedText)
      .slice(-100);

    const fallbackContent = pastMessages.length > 0
      ? `\n- ` + pastMessages.join("\n- ")
      : "No recent messages";

    // Build user tag for notification
    const userTag = targetUsername
      ? `@${targetUsername}`
      : `<a href="tg://user?id=${targetUserId}">${targetName}</a>`;

    // Reply to TARGET message
    const targetReplyId = explicitReplyId || getLatestMessageIdForUser(chatId, targetUserId) || msg?.message_id;

    const loadingMsg = ROAST_LOADING_MSGS[Math.floor(Math.random() * ROAST_LOADING_MSGS.length)];
    const statusMsg = await ctx.reply(loadingMsg, {
      reply_to_message_id: targetReplyId,
    });

    try {
      // Compile chat context
      const chatContext = history.map((m) => ({
        name: m.name || "Unknown",
        text: m.text,
        userId: m.userId,
        username: m.username,
      }));

      // 1. Assemble system prompt (Modes + Memories + Genres)
      const { systemPrompt } = await assembleContext(chatId, targetUserId, ROAST_SYSTEM);

      // 2. Pick a never-repeating food genre combo (persona × format × spice)
      const genre = pickRoastGenre(chatId);
      const randomSeed = Math.floor(Math.random() * 1000000);
      console.log(`[Roast] food_genre=${genre.key}`);

      const contextStr = chatContext.length > 0
        ? `\n\nRecent chat (kitchen context):\n${chatContext.slice(-120).map((m) => {
            const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
            const suffix = identity ? ` (${identity})` : "";
            return `${m.name}${suffix}: ${m.text}`;
          }).join("\n")}`
        : "";

      // The tagged message is the main dish; past messages from DB are rotten ingredients/ammo.
      const taggedSection = repliedText
        ? `🎯 TAGGED ORDER / DISH — THE MAIN DISH (they served THIS exact disastrous message):
"${repliedText}"

📜 THEIR OWN PAST MESSAGES from the group database archive (100+ message history ammo — use the most embarrassing ones as callbacks):${fallbackContent}`
        : `WHAT THEY SAID: "${fallbackContent}"`;

      const lang = await getLangForContext(ctx);
      const missionText = lang === "en"
        ? `MISSION: DESTROY ${targetName} with an authentic, direct, and savage roast in clean English.${repliedText ? ` Directly attack what they said ("${repliedText}") in sharp language. Connect their past messages as callbacks and ammo.` : " Quote their worst database messages and destroy their ego."} Make it feel like an authentic, hilarious, brutal group roast with sharp food metaphors.\nCRITICAL: Speak in clean, direct, natural English. Pure savage comedy in English with zero Hindi words!\n🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, food-themed comedy!`
        : `MISSION: DESTROY ${targetName} with an authentic, direct, and savage Hinglish roast.${repliedText ? ` Directly attack what they said ("${repliedText}") in straight, sharp language. Connect their past messages as callbacks and ammo.` : " Quote their worst database messages and destroy their ego."} Make it feel like an authentic, hilarious, brutal group roast with sharp food metaphors.\nCRITICAL: Speak in clean, direct, natural Hinglish. Seedhi aur sidhe language me solid bezzati!\n🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, food-themed comedy!`;

      const prompt = `TARGET: ${targetName}
${taggedSection}${contextStr}

${describeGenre(genre, lang)}
🎲 Unique Seed: ${randomSeed}

${missionText}

Write 5-7 SHORT, devastating, direct punchlines. Straight language, pure savage comedy. 🔥`;

      const promptMessages: AiChatMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ];

      // 3. Call generator with Anti-Repeat Guard
      const roast = await generateAntiRepeatResponse(
        chatId,
        "roast",
        promptMessages,
        { temperature: 0.98, maxTokens: 450 },
        qualityProviders
      );

      // Clean HTML tags and sanitize toxic profanity
      let cleanedRoast = roast
        .replace(/<\/?b>/g, (m) => m.toLowerCase())
        .replace(/<\/?i>/g, (m) => m.toLowerCase())
        .replace(/<\/?a[^>]*>/g, (m) => m.toLowerCase());
      cleanedRoast = filterProfanityAndToxicity(cleanedRoast);

      const finalMessage = `${userTag} 🍳🔥\n\n${cleanedRoast}`;
      await ctx.reply(finalMessage, {
        reply_to_message_id: targetReplyId,
        parse_mode: "HTML",
      });

      await ctx.api.deleteMessage(chatId, statusMsg.message_id);

      // 4. Trigger background memory extraction check (fire-and-forget)
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    } catch (err: any) {
      console.error("Roast error:", err);
      try {
        await ctx.api.deleteMessage(chatId, statusMsg.message_id);
      } catch (e) {}
    }
    return;
  }

  // Scenario B: No reply and no mention — roast based on recent chat (random target)
  if (chatId && ctx.chat?.type !== "private") {
    const history = (await getChatHistoryAsync(chatId, 300)).filter((m) => m.userId !== OWNER_ID);
    let filteredHistory = history.filter((m) => m.userId !== ctx.me?.id);

    if (filteredHistory.length === 0 && ctx.from) {
      filteredHistory = [
        {
          name: ctx.from.first_name || ctx.from.username || "Member",
          text: ctx.message?.text || "roast me",
          userId: ctx.from.id,
          username: ctx.from.username,
          timestamp: Date.now(),
          messageId: ctx.message?.message_id || 0,
        },
      ];
    }

    const randomMsg = filteredHistory[Math.floor(Math.random() * filteredHistory.length)];
    const randomUserId = randomMsg.userId;
    const randomUserName = randomMsg.name;

    const dbArchive = await getUserMessagesFromDb(chatId, randomUserId, 150);
    const liveMsgs = history.filter((m) => m.userId === randomUserId).map((m) => m.text);
    const userMessages = Array.from(new Set([...dbArchive, ...liveMsgs]));

    const targetMessageContent = userMessages.length > 1
      ? `\n- ` + userMessages.slice(-100).join("\n- ")
      : (userMessages[0] || randomMsg.text);

    const userTag = randomMsg.username
      ? `@${randomMsg.username}`
      : `<a href="tg://user?id=${randomUserId}">${randomUserName}</a>`;

    const targetReplyId = getLatestMessageIdForUser(chatId, randomUserId) || msg?.message_id;

    const loadingMsg = ROAST_LOADING_MSGS[Math.floor(Math.random() * ROAST_LOADING_MSGS.length)];
    const statusMsg = await ctx.reply(loadingMsg, {
      reply_to_message_id: targetReplyId,
    });

    try {
      const chatContext = history.map((m) => ({
        name: m.name || "Unknown",
        text: m.text,
        userId: m.userId,
        username: m.username,
      }));

      // 1. Assemble system prompt (Modes + Memories + Genres)
      const { systemPrompt } = await assembleContext(chatId, randomUserId, ROAST_SYSTEM);

      // 2. Pick a never-repeating food genre combo (persona × format × spice)
      const genre = pickRoastGenre(chatId);
      const randomSeed = Math.floor(Math.random() * 1000000);
      console.log(`[Roast] food_genre=${genre.key}`);

      const contextStr = chatContext.length > 0
        ? `\n\nRecent chat:\n${chatContext.slice(-120).map((m) => {
            const identity = m.username ? `@${m.username}` : (m.userId ? `ID: ${m.userId}` : "");
            const suffix = identity ? ` (${identity})` : "";
            return `${m.name}${suffix}: ${m.text}`;
          }).join("\n")}`
        : "";

      const lang = await getLangForContext(ctx);
      const randomMission = lang === "en"
        ? `MISSION: DESTROY ${randomUserName} with an authentic, direct, and savage roast in clean English. Quote their worst database messages and destroy their ego. Make it feel like an authentic, hilarious, brutal group roast with sharp food metaphors.\nCRITICAL: Speak in clean, direct, natural English. Pure savage comedy in English with zero Hindi words!\n🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, food-themed comedy!`
        : `MISSION: DESTROY ${randomUserName} with an authentic, direct, and savage Hinglish roast. Quote their worst database messages and destroy their ego. Make it feel like an authentic, hilarious, brutal group roast with sharp food metaphors.\nCRITICAL: Speak in clean, direct, natural Hinglish. Seedhi aur sidhe language me solid bezzati!\n🚨 STRICT ZERO-PROFANITY / NO-GAALI: NEVER use vulgar, sexual, or abusive curse words under any circumstances (no lund, chutiya, gaand, bhosadi, bhenchod, etc.). Keep it intellectual, witty, food-themed comedy!`;

      const prompt = `TARGET: ${randomUserName}
THEIR OWN PAST MESSAGES from the group database archive (100+ message history ammo): "${targetMessageContent}"${contextStr}

${describeGenre(genre, lang)}
🎲 Unique Seed: ${randomSeed}

${randomMission}

Write 5-7 SHORT, devastating, direct punchlines. Straight language, pure savage comedy. 🔥`;

      const promptMessages: AiChatMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ];

      // 3. Call generator with Anti-Repeat Guard
      const roast = await generateAntiRepeatResponse(
        chatId,
        "roast",
        promptMessages,
        { temperature: 0.98, maxTokens: 450 },
        qualityProviders
      );

      let cleanedRoast = roast
        .replace(/<\/?b>/g, (m) => m.toLowerCase())
        .replace(/<\/?i>/g, (m) => m.toLowerCase())
        .replace(/<\/?a[^>]*>/g, (m) => m.toLowerCase());
      cleanedRoast = filterProfanityAndToxicity(cleanedRoast);

      const finalMessage = `${userTag} 🍳🔥\n\n${cleanedRoast}`;
      await ctx.reply(finalMessage, {
        reply_to_message_id: targetReplyId,
        parse_mode: "HTML",
      });

      await ctx.api.deleteMessage(chatId, statusMsg.message_id);

      // 4. Trigger background memory extraction check (fire-and-forget)
      runMemoryExtraction(chatId).catch((err: any) => {
        console.error("[Memory] Background extraction trigger failed:", err);
      });
    } catch (err: any) {
      console.error("Roast error:", err);
      try {
        await ctx.api.deleteMessage(chatId, statusMsg.message_id);
      } catch (e) {}
    }
    return;
  }

  // DM without reply
  await ctx.reply("Kisi ke message pe reply karke /roast lagao!\nGroup mein bhi kaam karta hai.", {
    reply_to_message_id: msg?.message_id,
  });
}
