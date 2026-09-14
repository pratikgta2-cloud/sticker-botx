import { SANGMATA_SESSION, SANGMATA_API_ID, SANGMATA_API_HASH } from "../config.js";

let client: any = null;
let isConnecting = false;
let importFailed = false;

export function isSangMataBridgeConfigured(): boolean {
  return !!(SANGMATA_SESSION && SANGMATA_SESSION.length > 20 && !importFailed);
}

async function loadTelegramClient() {
  try {
    const { TelegramClient } = await import("telegram");
    const { StringSession } = await import("telegram/sessions/index.js");
    return { TelegramClient, StringSession };
  } catch (err) {
    console.error("[SangMata Bridge] Failed to load telegram library:", err);
    importFailed = true;
    return null;
  }
}

export async function getSangMataClient(): Promise<any | null> {
  if (!isSangMataBridgeConfigured()) return null;

  if (client && client.connected) {
    return client;
  }

  if (isConnecting) {
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (client && client.connected) return client;
    }
    return null;
  }

  try {
    isConnecting = true;
    const tg = await loadTelegramClient();
    if (!tg) {
      isConnecting = false;
      return null;
    }

    const session = new tg.StringSession(SANGMATA_SESSION);
    client = new tg.TelegramClient(session, SANGMATA_API_ID, SANGMATA_API_HASH, {
      connectionRetries: 3,
    });
    await client.connect();
    isConnecting = false;
    return client;
  } catch (err) {
    isConnecting = false;
    console.error("[SangMata Bridge] Failed to connect MTProto client:", err);
    return null;
  }
}

export async function queryOfficialSangMata(targetUserId: number): Promise<string | null> {
  const tgClient = await getSangMataClient();
  if (!tgClient) return null;

  const candidateBots = ["SangMata_beta_bot", "SangMata_BOT"];

  for (const botUsername of candidateBots) {
    try {
      const sent = await tgClient.sendMessage(botUsername, {
        message: `${targetUserId}`,
      });

      const start = Date.now();
      while (Date.now() - start < 8000) {
        await new Promise((r) => setTimeout(r, 800));
        const messages = await tgClient.getMessages(botUsername, { limit: 4 });
        const reply = messages.find(
          (m: any) => m.id > sent.id && !m.out && m.message && m.message.trim().length > 0
        );

        if (reply && reply.message) {
          return reply.message.trim();
        }
      }
    } catch (err: any) {
      console.warn(`[SangMata Bridge] Query failed on @${botUsername}:`, err?.message || err);
    }
  }

  return null;
}
