import { sql } from "./index.js";

// ═══════════════════════════════════════
//  UNO DATABASE SCHEMA & QUERIES
// ═══════════════════════════════════════

export async function initUnoTables() {
  await sql`
    CREATE TABLE IF NOT EXISTS uno_games (
      chat_id BIGINT PRIMARY KEY,
      status TEXT DEFAULT 'lobby',
      top_card TEXT,
      current_turn_index INT DEFAULT 0,
      direction INT DEFAULT 1,
      last_updated TIMESTAMPTZ DEFAULT now()
    )
  `.catch((e) => console.error("Error creating uno_games:", e));

  await sql`
    CREATE TABLE IF NOT EXISTS uno_players (
      chat_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      username TEXT,
      first_name TEXT,
      hand TEXT[] DEFAULT '{}',
      is_bot BOOLEAN DEFAULT FALSE,
      turn_order INT DEFAULT 0,
      PRIMARY KEY (chat_id, user_id)
    )
  `.catch((e) => console.error("Error creating uno_players:", e));
}

// ─── GAME STATE ──────────────────────────────────────────────────────────

export async function getUnoGame(chatId: number) {
  const [game] = await sql`SELECT * FROM uno_games WHERE chat_id = ${chatId}`;
  return game || null;
}

export async function createUnoGame(chatId: number) {
  const [game] = await sql`
    INSERT INTO uno_games (chat_id, status, last_updated)
    VALUES (${chatId}, 'lobby', now())
    ON CONFLICT (chat_id) DO UPDATE SET 
      status = 'lobby', 
      top_card = NULL, 
      current_turn_index = 0, 
      direction = 1,
      last_updated = now()
    RETURNING *
  `;
  // Clean up any old players
  await sql`DELETE FROM uno_players WHERE chat_id = ${chatId}`;
  return game;
}

export async function deleteUnoGame(chatId: number) {
  await sql`DELETE FROM uno_players WHERE chat_id = ${chatId}`;
  await sql`DELETE FROM uno_games WHERE chat_id = ${chatId}`;
}

export async function updateUnoGameState(
  chatId: number, 
  status: string, 
  topCard: string | null, 
  turnIndex: number, 
  direction: number
) {
  await sql`
    UPDATE uno_games
    SET status = ${status}, top_card = ${topCard}, current_turn_index = ${turnIndex}, direction = ${direction}, last_updated = now()
    WHERE chat_id = ${chatId}
  `;
}

// ─── PLAYERS ──────────────────────────────────────────────────────────────

export async function getUnoPlayers(chatId: number) {
  return await sql`SELECT * FROM uno_players WHERE chat_id = ${chatId} ORDER BY turn_order ASC`;
}

export async function addUnoPlayer(
  chatId: number, 
  userId: number, 
  username: string | null, 
  firstName: string | null,
  isBot: boolean = false
) {
  const players = await getUnoPlayers(chatId);
  const turnOrder = players.length;

  if (turnOrder >= 4) return false; // Max 4 players

  await sql`
    INSERT INTO uno_players (chat_id, user_id, username, first_name, is_bot, turn_order, hand)
    VALUES (${chatId}, ${userId}, ${username}, ${firstName}, ${isBot}, ${turnOrder}, '{}')
    ON CONFLICT (chat_id, user_id) DO NOTHING
  `;
  return true;
}

export async function updateUnoPlayerHand(chatId: number, userId: number, hand: string[]) {
  await sql`
    UPDATE uno_players
    SET hand = ${hand}
    WHERE chat_id = ${chatId} AND user_id = ${userId}
  `;
}

export async function getUnoPlayer(chatId: number, userId: number) {
  const [player] = await sql`SELECT * FROM uno_players WHERE chat_id = ${chatId} AND user_id = ${userId}`;
  return player || null;
}
