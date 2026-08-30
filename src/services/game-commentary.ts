import { Context } from "grammy";
import { callAIRace, PROVIDERS } from "./ai-client.js";
import { sql, getGroupSettings } from "../db/index.js";

// Cooldown tracker: groupId -> timestamp of last commentary
const lastCommentaryTime = new Map<number, number>();
const COMMENTARY_COOLDOWN_MS = 10_000; // 10s per group

// Anti-repetition ring buffer: groupId -> string[] of recent commentaries (last 20)
const recentCommentariesByGroup = new Map<number, string[]>();

function recordRecentCommentary(chatId: number, commentary: string) {
  const list = recentCommentariesByGroup.get(chatId) || [];
  list.push(commentary.trim());
  if (list.length > 20) list.shift();
  recentCommentariesByGroup.set(chatId, list);
}

function getRecentCommentaries(chatId: number): string[] {
  return recentCommentariesByGroup.get(chatId) || [];
}

const GAME_RESULT_PATTERNS = [
  // UNO patterns
  /\bhas won the game\b/i,
  /\bwins the game\b/i,
  /\bwins with 0 cards\b/i,
  /\bhas no cards left\b/i,
  /\bUNO!/i,
  /\bremaining cards\b/i,
  /\bcards left\b/i,

  // Briscola patterns
  /\bbriscola\b/i,
  /\bpoints:\s*\d+/i,
  /\bhas won with \d+ points\b/i,
  /\bwon the briscola match\b/i,

  // Thirty-One (31) patterns
  /\bthirty-one\b/i,
  /\bthirty one\b/i,
  /\b31 points\b/i,
  /\bblitz!\b/i,
  /\bknocked!\b/i,
  /\blost all lives\b/i,
  /\bswimming!\b/i,

  // Durak patterns
  /\bdurak\b/i,
  /\bis the durak\b/i,
  /\bthe fool is\b/i,

  // Werewolf / Mafia patterns
  /\bthe villagers win\b/i,
  /\bthe werewolves win\b/i,
  /\bthe wolves win\b/i,
  /\bthe cult has won\b/i,
  /\bthe serial killer wins\b/i,
  /\btanner wins\b/i,
  /\bwinners:\s*/i,
  /\blosers:\s*/i,
  /\bsurvived:\s*/i,
  /\bgame over!/i,

  // General game bots & scoreboard patterns
  /\bwinner is\b/i,
  /\bwon against\b/i,
  /\bwins against\b/i,
  /\bcongratulations to\b/i,
  /\bvictory!\b/i,
  /\bmatch ended\b/i,
  /\bfinal score\b/i,
  /\bdefeated by\b/i,
  /\bhas defeated\b/i,
  /\bfinal standings\b/i,
  /🥇.+🥈/s,
];

export interface DetectedGameContext {
  gameName: string;
  gameTheme: string;
  jargonKeywords: string;
}

/**
 * Identifies the specific game type and specialized gaming mechanics/jargon.
 */
export function identifyGameDetails(text: string, username?: string | null): DetectedGameContext {
  const lower = text.toLowerCase();
  const uname = (username || "").toLowerCase();

  // Briscola Card Game
  if (uname.includes("briscola") || lower.includes("briscola")) {
    return {
      gameName: "Briscola 🎴",
      gameTheme: "Italian trick-taking Briscola card battle",
      jargonKeywords: "Briscola Trump Suit, Asso (Ace 11pts), Tre (Three 10pts), 61+ points needed to win (120 total), Carico points, Liscia cards, Trump chala ke game palat diya, Partner betrayal",
    };
  }

  // Thirty-One (31) Card Game
  if (uname.includes("thirtyone") || uname.includes("31") || lower.includes("thirty-one") || lower.includes("thirty one") || lower.includes("31 points") || lower.includes("schwimmen")) {
    return {
      gameName: "Thirty-One (31) 🃏",
      gameTheme: "31 Card Hand & Knocking Game",
      jargonKeywords: "31 Blitz in same suit, Knock / Dastak, 3 lives chali gayi, Swimming / Tair rahe the last life pe, 31 banake sabko kangaal kiya, Low points pe dhar liye gaye",
    };
  }

  // Durak (The Fool)
  if (uname.includes("durak") || lower.includes("durak") || lower.includes("the fool")) {
    return {
      gameName: "Durak 🃏",
      gameTheme: "Durak Card Elimination",
      jargonKeywords: "Durak (Table ka Gadha / Fool), Trump suit defence, Saare cards uthane pade, Attack fail, Akhiri me Durak ban ke baith gaye",
    };
  }

  // UNO
  if (uname.includes("uno") || lower.includes("uno") || lower.includes("cards left") || lower.includes("0 cards")) {
    return {
      gameName: "UNO 🃏",
      gameTheme: "UNO card battle",
      jargonKeywords: "+4 Draw Four, Reverse card, Color Change, Skip, last card bluff, 15-20 cards haath me leke dukaan kholna, UNO bolna bhool gaye",
    };
  }

  // Werewolf / Mafia
  if (uname.includes("werewolf") || uname.includes("mafia") || lower.includes("villager") || lower.includes("werewolf") || lower.includes("lynch") || lower.includes("tanner") || lower.includes("cult")) {
    return {
      gameName: "Werewolf / Mafia 🐺",
      gameTheme: "Social deduction and night kill battle",
      jargonKeywords: "Villagers vs Bhediye (Wolves), Day 1 pe lynch, Night 1 me khana, Seer investigation, Fake role claim, Sus voting, Cult leader, Tanner suicide win",
    };
  }

  // Ludo
  if (uname.includes("ludo") || lower.includes("ludo") || lower.includes("dice") || lower.includes("token")) {
    return {
      gameName: "Ludo 🎲",
      gameTheme: "Ludo board race",
      jargonKeywords: "Home square ke aage goli marna, 6 ke liye tarse rehna, Safe star par camping, Pura chakkar katwa diya, Kismat ka dice roll",
    };
  }

  // Chess
  if (uname.includes("chess") || lower.includes("chess") || lower.includes("checkmate")) {
    return {
      gameName: "Chess ♟️",
      gameTheme: "Chess tactical duel",
      jargonKeywords: "Checkmate, Blunder of the year, Queen sacrifice gone wrong, 4-move scholar mate, Grandmaster swag, Ghoda fas gaya",
    };
  }

  // Quiz / Trivia
  if (uname.includes("quiz") || uname.includes("trivia") || lower.includes("quiz") || lower.includes("trivia") || lower.includes("points")) {
    return {
      gameName: "Quiz / Trivia 🧠",
      gameTheme: "Brain & speed battle",
      jargonKeywords: "Fastest finger first, Tukka master, Negative points, IQ 300 vs IQ 3, Google search fail, GK me zero",
    };
  }

  // Poker / Teen Patti
  if (uname.includes("poker") || uname.includes("card") || lower.includes("poker") || lower.includes("teen patti") || lower.includes("blackjack")) {
    return {
      gameName: "Cards / Poker 🎰",
      gameTheme: "Card betting and bluffing",
      jargonKeywords: "Bluff pakda gaya, All-in karke kangaal, Poker face fail, Bad luck, Big gambler ban rahe the, Chips saaf",
    };
  }

  // Spyfall
  if (uname.includes("spyfall") || lower.includes("spyfall") || lower.includes("secret location")) {
    return {
      gameName: "Spyfall 🕵️",
      gameTheme: "Spy deduction and location guessing",
      jargonKeywords: "Spy pakda gaya, Secret location guess, Masoom ko fasaya, Master bluff, Sus questioning",
    };
  }

  // Skribbl / Drawing
  if (uname.includes("skribbl") || uname.includes("draw") || uname.includes("gartic") || lower.includes("drawing") || lower.includes("sketch")) {
    return {
      gameName: "Skribbl / Drawing 🎨",
      gameTheme: "Pictionary Drawing & Guessing",
      jargonKeywords: "Picasso level drawing, 1st second me guess, Drawing banaya ya kachra, Stick figure master, Drawing dekh ke aakhein kharab ho gayi",
    };
  }

  // Catan
  if (uname.includes("catan") || lower.includes("catan") || lower.includes("settlers")) {
    return {
      gameName: "Catan 🏰",
      gameTheme: "Resource trading and strategy",
      jargonKeywords: "Longest Road, Largest Army, 10 Victory Points, Sheep ke badle Ore, Robber ne loot liya",
    };
  }

  // Gamee Arcade
  if (uname.includes("gamee") || lower.includes("arcade") || lower.includes("high score")) {
    return {
      gameName: "Gamee Arcade 🎮",
      gameTheme: "Arcade reflexes & high scores",
      jargonKeywords: "High score record, Level 1 pe out, Lag ka bahana, Screen todne ki naubat, Pro gamer swag",
    };
  }

  // Generic Game Fallback
  return {
    gameName: `${username ? `@${username}` : "Group Game"} 🏆`,
    gameTheme: "Epic competitive battle",
    jargonKeywords: "Epic win, Total defeat, Comeback, Clutch play, Kismat kharab, Scoreboard domination",
  };
}

/**
 * Checks if a message text or sender indicates a game result or winner declaration.
 */
export function isGameResultMessage(text: string, username?: string | null): boolean {
  if (!text || text.length < 5) return false;

  const uname = (username || "").toLowerCase();
  const isBotSender = uname.endsWith("bot") || uname.includes("game") || uname.includes("play");

  const matchesPattern = GAME_RESULT_PATTERNS.some((regex) => regex.test(text));

  // If from ANY game bot, check if it contains win/game over/score/standings words
  if (isBotSender) {
    const gameWords = /\b(win|won|winner|wins|victory|points|score|game over|ended|defeated|eliminated|congratulations|champion|durak|briscola|thirty-one|31|blitz|knock|standing|round over|survived)\b/i;
    return matchesPattern || gameWords.test(text);
  }

  return matchesPattern;
}

function getGameCommentarySystem(lang: string = "hi"): string {
  if (lang === "en") {
    return `You are Paw Paw Bot 🐱🐾, an energetic, super witty, hilarious AI cat mascot in a Telegram group.
A group game match has just finished!

Your mission:
Write an instant, hilarious, hyper-engaging commentary in pure, natural English (gaming/esports caster style).

🎯 CORE RULES & INSTRUCTIONS:
1. USE SPECIFIC GAME THEME & JARGON:
   - You MUST mention the specific Game Name (e.g. Briscola, Thirty-One 31, UNO, Werewolf, Durak, Ludo, Chess, Quiz, Spyfall, Skribbl, etc.) or the Bot Name in your commentary.
   - Use the specific game's unique mechanics and slangs (e.g. Briscola trump/pts, 31 blitz/knocking, UNO +4/cards, Werewolf lynching/wolves, Durak fool, Ludo token cuts, Chess checkmate/blunders).

2. 🏆 WINNER CONGRATULATIONS:
   - Identify the Winner(s) from the text.
   - Praise their skills, clutch moves, and game dominance with hype, cat swag, and high energy!

3. 💀 LOSER ROAST & TEASING:
   - Identify the Loser(s) / Defeated players from the text.
   - Tease and roast them playfully using the exact game's theme.
   - Roasting must be humorous, creative, friendly banter (NO hateful/abusive cuss words).

4. 🚫 NEVER REPEAT OLD LINES:
   - DO NOT use repetitive, clichéd templates.
   - Every single commentary MUST use fresh analogies, new jokes, creative punchlines, and diverse English vocabulary.
   - LANGUAGE: Pure English only. Do NOT use Hindi or Hinglish words.

5. FORMAT & LENGTH:
   - 2 to 4 crisp, punchy lines.
   - Rich with fitting emojis (🐱, 🏆, 🔥, 💀, 😂, 🃏, 🎴, 🐺, 🎲, 👑).
   - Output ONLY the final commentary text. Do not add quotes or meta-text.`;
  }

  return `You are Paw Paw Bot 🐱🐾, an energetic, super witty, hilarious AI cat mascot in a Telegram group.
A group game match has just finished!

Your mission:
Write an instant, hilarious, hyper-engaging commentary in natural Indian Hinglish (Delhi/Mumbai casual style).

🎯 CORE RULES & INSTRUCTIONS:
1. USE SPECIFIC GAME THEME & JARGON:
   - You MUST mention the specific Game Name (e.g. Briscola, Thirty-One 31, UNO, Werewolf, Durak, Ludo, Chess, Quiz, Spyfall, Skribbl, etc.) or the Bot Name in your commentary.
   - Use the specific game's unique mechanics and slangs (e.g. Briscola 61+ pts/trump, 31 blitz/knocking, UNO +4/cards, Werewolf lynching/wolves, Durak fool, Ludo token cuts/6 roll, Chess checkmate/blunders).

2. 🏆 WINNER CONGRATULATIONS:
   - Identify the Winner(s) from the text.
   - Praise their skills, clutch moves, and game dominance with hype, cat swag, and high energy!

3. 💀 LOSER ROAST & TEASING (CHHIDHANA):
   - Identify the Loser(s) / Defeated players from the text.
   - Tease and roast them playfully using the exact game's theme (e.g., losing all 3 lives in 31, getting 0 points in Briscola, becoming the Durak, holding 20 cards in UNO, getting lynched on Day 1 in Werewolf).
   - Roasting must be humorous, creative, friendly banter (NO hateful/abusive cuss words).

4. 🚫 NEVER REPEAT OLD LINES (ANTI-REPETITION ENFORCEMENT):
   - DO NOT use repetitive, clichéd templates.
   - Every single commentary MUST use fresh analogies, new jokes, creative punchlines, and diverse Hindi/Hinglish vocabulary.

5. FORMAT & LENGTH:
   - 2 to 4 crisp, punchy lines.
   - Rich with fitting emojis (🐱, 🏆, 🔥, 💀, 😂, 🃏, 🎴, 🐺, 🎲, 👑).
   - Output ONLY the final commentary text. Do not add quotes or meta-text.`;
}

/**
 * Generates a unique, non-repeating AI-powered Hinglish/English commentary tailored to the specific game.
 */
export async function generateGameCommentary(
  gameText: string,
  sender: string,
  chatId: number,
  chatTitle?: string
): Promise<string | null> {
  try {
    const settings = await getGroupSettings(chatId);
    const lang = settings?.lang || "hi";
    const gameCtx = identifyGameDetails(gameText, sender);
    const pastCommentaries = getRecentCommentaries(chatId);

    let antiRepeatInstruction = "";
    if (pastCommentaries.length > 0) {
      antiRepeatInstruction = `\n\n🚫 PREVIOUS COMMENTARIES IN THIS GROUP (DO NOT COPY OR REPEAT SIMILAR PHRASES/JOKES):\n` +
        pastCommentaries.slice(-8).map((c, i) => `[${i + 1}] "${c}"`).join("\n") +
        `\nEnsure your response is 100% DISTINCT and FRESH from the above!`;
    }

    const userPrompt = `Game Result Announcement from @${sender} in group "${chatTitle || "Group"}":
Game Identified: ${gameCtx.gameName}
Relevant Game Jargon to Weave In: ${gameCtx.jargonKeywords}

Raw Game Result Text:
"""
${gameText}
"""
${antiRepeatInstruction}

Generate a brand new, hilarious Hinglish Winner Congratulation & Loser Roast commentary tailored specifically to ${gameCtx.gameName}:`;

    const messages = [
      { role: "system", content: getGameCommentarySystem(lang) },
      { role: "user", content: userPrompt },
    ];

    const response = await callAIRace(
      [
        PROVIDERS.groq("llama-3.3-70b-versatile"),
        PROVIDERS.cerebras("llama-3.3-70b"),
        PROVIDERS.gemini("gemini-2.0-flash"),
        PROVIDERS.mistral("mistral-small-latest"),
      ],
      messages,
      { temperature: 0.9, maxTokens: 450 },
      "GameCommentator"
    );

    const clean = response.trim().replace(/^["']|["']$/g, "");
    if (clean) {
      recordRecentCommentary(chatId, clean);
    }
    return clean || null;
  } catch (err: any) {
    console.error("[GameCommentary] AI error:", err?.message || err);
    return null;
  }
}

/**
 * Main handler to check incoming messages for game results and send AI commentary.
 */
export async function handleGameCommentary(ctx: Context): Promise<void> {
  const msg = ctx.message;
  if (!msg) return;

  const chat = ctx.chat;
  if (!chat || chat.type === "private") return;

  const text = msg.text || msg.caption || "";
  const username = msg.from?.username || msg.sender_chat?.username || null;
  const firstName = msg.from?.first_name || msg.sender_chat?.title || "Game Host";

  // Check if message is a game result
  if (!isGameResultMessage(text, username)) {
    return;
  }

  const chatId = chat.id;
  const now = Date.now();
  const lastTime = lastCommentaryTime.get(chatId) || 0;

  // Anti-spam cooldown per group
  if (now - lastTime < COMMENTARY_COOLDOWN_MS) {
    return;
  }
  lastCommentaryTime.set(chatId, now);

  console.log(`[GameCommentary] Detected ${firstName} (@${username}) game result in ${chat.title || chatId}: "${text.slice(0, 60)}..."`);

  const commentary = await generateGameCommentary(text, username || firstName, chatId, chat.title);
  if (!commentary) return;

  try {
    await ctx.reply(commentary, {
      reply_parameters: { message_id: msg.message_id },
    });

    // Save game victory / match event into group memory for long-term intelligence
    sql`
      INSERT INTO group_memory (chat_id, fact_type, fact_text, confidence)
      VALUES (${chatId}, 'game_match', ${text.slice(0, 150)}, 0.8)
    `.catch(() => {});
  } catch (err: any) {
    console.error("[GameCommentary] Failed to send reply in group:", err?.message);
  }
}
