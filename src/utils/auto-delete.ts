import { Api } from "grammy";

const MIN_DELAY_MS = 3 * 60 * 1000; // 3 minutes
const MAX_DELAY_MS = 5 * 60 * 1000; // 5 minutes

function getRandomDelay(): number {
  return Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1)) + MIN_DELAY_MS;
}

export function scheduleAutoDelete(api: Api, chatId: number, messageId: number): void {
  const delay = getRandomDelay();
  setTimeout(() => {
    api.deleteMessage(chatId, messageId).catch(() => {});
  }, delay);
}
