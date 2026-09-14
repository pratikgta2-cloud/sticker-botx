// Quick sanity test for the AFK mention matching logic (mirrors handleAfkMention)
type Entity = { type: string; offset: number; length: number; user?: { id: number } };

interface Afk {
  telegram_id: number | string;
  username?: string | null;
}

function findMentionedAfk(
  fromId: number,
  text: string,
  entities: Entity[],
  replyToId: number | null,
  allAfk: Afk[]
): Afk | undefined {
  const mentionUsernames = new Set<string>();
  const mentionUserIds = new Set<number>();
  for (const ent of entities) {
    if (ent.type === "mention") {
      mentionUsernames.add(text.slice(ent.offset, ent.offset + ent.length).replace(/^@/, "").toLowerCase());
    } else if (ent.type === "text_mention" && ent.user?.id) {
      mentionUserIds.add(ent.user.id);
    }
  }
  const couldMention = replyToId != null || mentionUserIds.size > 0 || mentionUsernames.size > 0 || text.includes("@");
  if (!couldMention) return undefined;

  for (const afk of allAfk) {
    const afkId = Number(afk.telegram_id);
    if (afkId === fromId) continue;
    if (replyToId != null && replyToId === afkId) return afk;
    if (mentionUserIds.size > 0 && mentionUserIds.has(afkId)) return afk;
    const afkUsername = afk.username?.toLowerCase();
    if (afkUsername) {
      if (mentionUsernames.has(afkUsername)) return afk;
      if (mentionUsernames.size === 0 && text.toLowerCase().includes(`@${afkUsername}`)) return afk;
    }
  }
  return undefined;
}

const afkList: Afk[] = [
  { telegram_id: 111, username: "RaviKing" },
  { telegram_id: 222, username: null }, // no username
  { telegram_id: 333, username: "priya" },
];

// 1. @username mention via entity
const e1 = findMentionedAfk(999, "hey @RaviKing where are you",
  [{ type: "mention", offset: 4, length: 9 }], null, afkList);
console.log("Test1 @username entity:", e1?.telegram_id === 111 ? "PASS" : "FAIL");

// 2. text_mention (user without username)
const e2 = findMentionedAfk(999, "hey you", [{ type: "text_mention", offset: 4, length: 3, user: { id: 222 } }], null, afkList);
console.log("Test2 text_mention id:", e2?.telegram_id === 222 ? "PASS" : "FAIL");

// 3. reply to AFK user
const e3 = findMentionedAfk(999, "lol", [], 111, afkList);
console.log("Test3 reply:", e3?.telegram_id === 111 ? "PASS" : "FAIL");

// 4. plain text @username fallback (no entities)
const e4 = findMentionedAfk(999, "calling @priya now", [], null, afkList);
console.log("Test4 plain-text fallback:", e4?.telegram_id === 333 ? "PASS" : "FAIL");

// 5. normal chat message → no DB hit, no false positive
const e5 = findMentionedAfk(999, "good morning everyone", [], null, afkList);
console.log("Test5 fast-path skip:", e5 === undefined ? "PASS" : "FAIL");

// 6. self-mention ignored (AFK user mentions themselves)
const e6 = findMentionedAfk(111, "i am @RaviKing", [{ type: "mention", offset: 5, length: 9 }], null, afkList);
console.log("Test6 self skip:", e6 === undefined ? "PASS" : "FAIL");
