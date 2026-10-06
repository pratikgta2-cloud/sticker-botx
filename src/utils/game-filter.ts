import { Context } from "grammy";
import { BOT_ID } from "../config.js";

/**
 * Known Telegram Game Bot Usernames (case-insensitive)
 */
const KNOWN_GAME_BOTS = new Set([
  // Cricket bots
  "cricketmaniabot",
  "cricketbot",
  "cricbot",
  "handcricketbot",
  "cricgamebot",
  "gamecricketbot",
  "cricket_bot",
  "hand_cricket_bot",
  "cric_bot",
  "dslcricketbot",
  "cricbattlesbot",
  "cricketscorebot",
  "tgcricketbot",
  "cricketgame_bot",
  "cricketmatchbot",
  "cricmatchbot",
  "cricketwarbot",
  "cric_wars_bot",
  "handcricbot",
  "hand_cric_bot",
  "telegramcricketbot",
  "crickgame_bot",
  "cric_game_bot",
  "cricket_game_bot",
  "poisontreatbot",
  "purpletagsbot",
  "purpletags_bot",
  "purpletags",
  // Briscola / Scopa / Card / Uno bots
  "briscolabot",
  "scopa_bot",
  "scopabot",
  "unobot",
  "werewolfbot",
  "gamebot",
  "inlinegamesbot",
  "blackjackbot",
  "triviabot",
  "pokerbot",
  "durakbot",
  "chessbot",
  "mau_mau_bot",
  "gamee",
  "ludokingbot",
  "ludobot",
  "villagebot",
  "secret_hitler_bot",
  "werewolf_bot",
  "catanbot",
  "spyfallbot",
  "aliasbot",
  "hangmanbot",
  "connect4bot",
  "tictactoebot",
  "sudokubot",
  "battleshipbot",
  "minesweeperbot",
  "quizzarium",
  "quizarium",
  "wordlegamebot"
]);

/**
 * Regex patterns matching game commands, moves, cards, cricket terms, and game bot automated texts
 */
const GAME_COMMAND_AND_MOVE_REGEX = new RegExp([
  // Cricket commands
  "^\\/(cricket|cric|cricmania|cricbot|join_solo|join_team|join|leave|toss|bat|bowl|score|runs|target|wicket|overs|innings|match|stats_cric|cric_start|playcric|hc|cricstats|handcricket|cricmatch|cricwars|select_team|pick_team|start_match|end_match)(\\s|$|@)",
  // Cricket terms & score boards
  "\\b(cricket\\s*mania|hand\\s*cricket|cricmania|howzat|howzthat|clean\\s*bowled|caught\\s*out|run\\s*out|stumped\\s*out|hit\\s*wicket|golden\\s*duck|diamond\\s*duck|super\\s*over|sixer|chakka|chauka|toss\\s*won\\s*by|chose\\s*to\\s*(bat|bowl)|needs?\\s*\\d+\\s*runs?|target:\\s*\\d+|score:\\s*\\d+|runs?:\\s*\\d+|overs?:\\s*[\\d.]+|innings?\\b|batsman:\\s*|bowler:\\s*|strike\\s*dedi|strike\\s*pe|ball\\s*bache|runs?\\s*needed)\\b",
  // Briscola patterns
  "\\b(briscola|pesca|accusa|carico|strozzo|liscia|punti:|carta giocata|turno di|mano presa da|seme di briscola|ha vinto la mano|punti totali)\\b",
  // Scopa patterns
  "\\b(scopa|scopone|settebello|primiera|denari|bastoni|spade|coppe|rubamazzetto|ha fatto scopa|presa con|carte a terra)\\b",
  // Uno patterns
  "\\b(uno!|unobot|draw 2|draw 4|wild card|reverse card|skip card|color change|choose color|cards in hand|remaining cards|turn:|player:|current color:)\\b",
  // Card moves / games
  "\\b(deck|discard pile|deal cards|shuffle deck|fold|call|check|raise|all in|all-in|hit me|stand|double down|split hand)\\b",
  // Werewolf / Mafia patterns
  "\\b(werewolf|werewolves|villager|seer|fool|cultist|tanner|lynch|smite|night falls|day time|the wolves feast|lynching vote|lynched by the village)\\b",
  // General game control commands
  "^\\/(briscola|scopa|uno|werewolf|ww|lynch|kill|smite|role|extend|flee|startgame|endgame|play|bet|card|deal|stand|hit|fold|check|raise|allin|dice|roll|chess|ludo|quiz|trivia)(\\s|$|@)",
  // Game scores / UI headers
  "(\\bgame over!|\\bfinal standings\\b|\\bscoreboard\\b|\\bpoints:\\s*\\d+|\\bwinner is\\b|\\bhas won the match\\b|\\bhas won the game\\b)"
].join("|"), "i");

/**
 * Checks if a message text is game-related (Cricket scores/moves, Briscola, Scopa, Uno, Werewolf, pure number spam, etc.).
 */
export function isGameText(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;

  // 1. Pure number spam / Hand cricket numbers (e.g. "6", "4", "3", "64", "46", "6 4 3", "1 2", "0", "1", "2", "3", "4", "5", "6", "10", "100", "6/4", "6.", etc.)
  // Matches any text consisting entirely of digits, spaces, and punctuation/delimiters
  if (/^[\d\s,./+_#!%*()=\\|&~^-]+$/.test(trimmed) && /\d/.test(trimmed)) {
    return true;
  }

  // 2. Number emojis or keycap digits (e.g. 0️⃣, 1️⃣, 2️⃣, 3️⃣, 4️⃣, 5️⃣, 6️⃣, 🔟) or pure emojis + digits
  if (/^[\d\s,./+_#!%*()=\\|&~^0-9️⃣🔟🏏🎲🎯🃏🎴🀄♠️♥️♦️♣️🔴🟢🔵🟡]+$/i.test(trimmed) && /[\d0-9️⃣🔟🏏🎲🎯🃏🎴🀄♠️♥️♦️♣️🔴🟢🔵🟡]/.test(trimmed)) {
    return true;
  }

  // 3. Single card / short game move patterns (e.g. "🃏 7 Denari", "🔴 Red 4", "🟢 Green Skip", "🔵 Blue +2", "🟡 Yellow 9", "🏏 6")
  if (/^(🔴|🟢|🔵|🟡|🃏|🎴|🀄|🎲|♠️|♥️|♦️|♣️|🏏|⚾|🎯)\s*(red|blue|green|yellow|skip|reverse|\+2|\+4|\d+|denari|bastoni|spade|coppe|asso|re|cavallo|fante)/i.test(trimmed)) {
    return true;
  }

  // 4. Standalone cricket calls / short moves
  if (/^(out|out!|bowled|caught|lbw|stumped|runout|run out|sixer|six|chakka|chauka|clean bowled|howzat|howzthat|toss|toss heads|toss tails|heads|tails|bat|bowl|batting|bowling|dot|dot ball|single|double|triple|four|wd|nb|wide|no ball|1w|2w|3w|4w|6w|1nb|2nb|3nb|4nb|6nb|0w|\d+\s*(runs?|run|balls?|overs?))\s*$/i.test(trimmed)) {
    return true;
  }

  // 5. Standalone Hindi/English number counting words used in hand cricket/counting
  if (/^(ek|do|teen|char|chaar|panch|paanch|chhe|che|chhah|chha|sat|saat|aath|ath|nau|das|zero|shunya|one|two|three|four|five|six|seven|eight|nine|ten)\s*$/i.test(trimmed)) {
    return true;
  }

  return GAME_COMMAND_AND_MOVE_REGEX.test(trimmed);
}

/**
 * Checks if a memory fact or insight is cricket or game-related spam that should NOT be saved in AI memory.
 */
export function isCricketFact(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;

  // Pure numbers
  if (/^[\d\s,./+_#!%*()=\\|&~^-]+$/.test(trimmed) && /\d/.test(trimmed)) {
    return true;
  }

  // Cricket terms & bot names in learned facts
  const CRICKET_FACT_REGEX = /\b(cricket|cricketmania|cricmania|cricbot|hand cricket|handcricket|bowler|batsman|bowling|batting|sixer|chakka|chauka|clean bowled|wicket|stumped|runout|howzat|howzthat|rohit sharma|virat kohli|bumrah|dale steyn|warne|cricket-related|spamming sixes|4 vs 6|64)\b/i;
  return CRICKET_FACT_REGEX.test(trimmed);
}

/**
 * Checks if a Telegram context/message represents a game interaction
 * from CricketManiaBot, Briscola, Scopa, Uno, Werewolf, or other game bots/mechanics.
 */
export function isGameMessage(ctx: Context, text?: string | null): boolean {
  const msg = ctx.message;
  if (!msg) return false;

  // 1. Sent by another Telegram bot (other than ourselves)
  if (msg.from?.is_bot && msg.from.id !== BOT_ID) {
    const fromUsername = (msg.from.username || "").toLowerCase();
    if (
      KNOWN_GAME_BOTS.has(fromUsername) ||
      fromUsername.includes("game") ||
      fromUsername.includes("cric") ||
      fromUsername.includes("cricket") ||
      fromUsername.includes("uno") ||
      fromUsername.includes("briscola") ||
      fromUsername.includes("scopa") ||
      fromUsername.includes("werewolf") ||
      fromUsername.includes("mafia") ||
      fromUsername.includes("bot")
    ) {
      return true;
    }
  }

  // 2. Sent via inline game bot (e.g. @BriscolaBot, @unobot, @CricketManiaBot, etc.)
  if (msg.via_bot) {
    const viaUsername = (msg.via_bot.username || "").toLowerCase();
    if (
      KNOWN_GAME_BOTS.has(viaUsername) ||
      viaUsername.includes("game") ||
      viaUsername.includes("cric") ||
      viaUsername.includes("cricket") ||
      viaUsername.includes("uno") ||
      viaUsername.includes("briscola") ||
      viaUsername.includes("scopa")
    ) {
      return true;
    }
  }

  // 3. Forwarded from a game bot
  if ((msg as any).forward_from?.is_bot) {
    const fwdUsername = ((msg as any).forward_from.username || "").toLowerCase();
    if (
      KNOWN_GAME_BOTS.has(fwdUsername) ||
      fwdUsername.includes("game") ||
      fwdUsername.includes("cric") ||
      fwdUsername.includes("cricket") ||
      fwdUsername.includes("uno") ||
      fwdUsername.includes("briscola") ||
      fwdUsername.includes("scopa")
    ) {
      return true;
    }
  }

  // 4. Message contains interactive game keyboards / game query
  if ((msg as any).game) {
    return true;
  }

  // 5. Reply to a message sent by a game bot
  if (msg.reply_to_message?.from?.is_bot && msg.reply_to_message.from.id !== BOT_ID) {
    const replyBotUsername = (msg.reply_to_message.from.username || "").toLowerCase();
    if (
      KNOWN_GAME_BOTS.has(replyBotUsername) ||
      replyBotUsername.includes("game") ||
      replyBotUsername.includes("cric") ||
      replyBotUsername.includes("cricket") ||
      replyBotUsername.includes("uno") ||
      replyBotUsername.includes("briscola") ||
      replyBotUsername.includes("scopa")
    ) {
      return true;
    }
  }

  // 6. Check text & caption patterns
  const effectiveText = text || msg.text || msg.caption || "";
  if (isGameText(effectiveText)) {
    return true;
  }

  // 7. Check if replied message is game text or cricket move
  if (msg.reply_to_message) {
    const replyText = msg.reply_to_message.text || msg.reply_to_message.caption || "";
    if (isGameText(replyText) && isGameText(effectiveText)) {
      return true;
    }
  }

  return false;
}

